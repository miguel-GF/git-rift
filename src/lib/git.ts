import { Command } from '@tauri-apps/plugin-shell';
import { open as dialogOpen } from '@tauri-apps/plugin-dialog';
import { openUrl as openerOpenUrl } from '@tauri-apps/plugin-opener';
import { writeTextFile, remove, readTextFile, readDir } from '@tauri-apps/plugin-fs';
import { homeDir } from '@tauri-apps/api/path';
import { invoke } from '@tauri-apps/api/core';
import type { Commit, Branch, FileStatus, StashEntry } from './stores';

let currentRepo: string | null = null;

const NET_ENV: Record<string, string> = {
  GIT_TERMINAL_PROMPT: '0',
  GIT_ASKPASS: 'echo',
  GIT_SSH_COMMAND: 'ssh -o BatchMode=yes -o ConnectTimeout=15 -o StrictHostKeyChecking=accept-new',
};

type RunResult = { stdout: string; stderr: string; code: number | null };

async function run(args: string[], cwd?: string, env?: Record<string, string>): Promise<RunResult> {
  const dir = cwd ?? currentRepo ?? undefined;
  const out = await Command.create('git', args, { cwd: dir, env }).execute();
  return { stdout: out.stdout.trim(), stderr: out.stderr.trim(), code: out.code };
}

async function g(args: string[], cwd?: string): Promise<string> {
  const r = await run(args, cwd);
  if (r.code !== 0) {
    if (r.stdout && !r.stderr) return r.stdout;
    throw new Error(r.stderr || 'git error');
  }
  return r.stdout;
}

async function gNet(args: string[], cwd?: string): Promise<{ success: boolean; output?: string; error?: string }> {
  const r = await run(args, cwd, NET_ENV);
  if (r.code !== 0) {
    const msg = r.stderr || r.stdout || 'git error';
    return { success: false, error: msg };
  }
  return { success: true, output: r.stdout || r.stderr };
}

export function setCurrentRepo(path: string) { currentRepo = path; }
export function getCurrentRepoPath() { return currentRepo; }

export async function isGitRepo(path: string): Promise<boolean> {
  const r = await run(['rev-parse', '--git-dir'], path);
  return r.code === 0;
}

// ── Directory picker ──
export async function pickDirectory(): Promise<string | null> {
  const result = await dialogOpen({ directory: true, multiple: false });
  return typeof result === 'string' ? result : null;
}

// ── Open URL ──
export async function openUrl(url: string) {
  await openerOpenUrl(url);
}

// ── Log ──
export async function getLog(repo: string, count = 200): Promise<Commit[]> {
  const fmt = '%H%n%h%n%P%n%an%n%ae%n%at%n%s%n%D%n---END---';
  let raw: string;
  try { raw = await g(['log', '--all', `--format=${fmt}`, `-n${count}`], repo); } catch { return []; }
  const commits: Commit[] = [];
  const entries = raw.split('---END---').filter(e => e.trim());
  for (const entry of entries) {
    const lines = entry.trim().split('\n');
    if (lines.length < 7) continue;
    commits.push({
      hash: lines[0], shortHash: lines[1],
      parents: lines[2] ? lines[2].split(' ').filter(Boolean) : [],
      author: lines[3], email: lines[4],
      timestamp: parseInt(lines[5]) * 1000,
      message: lines[6], refs: lines[7] || ''
    });
  }
  return commits;
}

export async function getFileLog(file: string, count = 100): Promise<Commit[]> {
  const fmt = '%H%n%h%n%P%n%an%n%ae%n%at%n%s%n%D%n---END---';
  let raw: string;
  try { raw = await g(['log', '--follow', `--format=${fmt}`, `-n${count}`, '--', file]); } catch { return []; }
  const commits: Commit[] = [];
  const entries = raw.split('---END---').filter(e => e.trim());
  for (const entry of entries) {
    const lines = entry.trim().split('\n');
    if (lines.length < 7) continue;
    commits.push({
      hash: lines[0], shortHash: lines[1],
      parents: lines[2] ? lines[2].split(' ').filter(Boolean) : [],
      author: lines[3], email: lines[4],
      timestamp: parseInt(lines[5]) * 1000,
      message: lines[6], refs: lines[7] || ''
    });
  }
  return commits;
}

// ── Branches ──
export async function getBranches(repo: string): Promise<Branch[]> {
  let raw: string;
  try { raw = await g(['branch', '-a', '--format=%(refname:short)|%(HEAD)|%(objectname:short)'], repo); } catch { return []; }
  return raw.split('\n').filter(Boolean).map(line => {
    const [name, isCurrent, hash] = line.split('|');
    return { name, isCurrent: isCurrent === '*', hash };
  });
}

export async function getCurrentBranch(repo: string): Promise<string> {
  try { return await g(['branch', '--show-current'], repo) || await g(['rev-parse', '--short', 'HEAD'], repo); }
  catch { return 'detached'; }
}

// ── Status ──
export async function getStatus(repo: string): Promise<FileStatus[]> {
  let raw: string;
  try { raw = await g(['status', '--porcelain'], repo); } catch { return []; }
  if (!raw) return [];
  return raw.split('\n').filter(l => l.length >= 2).map(line => {
    const x = line[0], y = line[1];
    let file = line.substring(3);
    if (file.includes(' -> ')) file = file.split(' -> ').pop()!;
    if (file.startsWith('"') && file.endsWith('"')) {
      file = file.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    }
    return { x, y, file };
  });
}

// ── Diff ──
export async function getDiff(file: string, staged: boolean): Promise<string> {
  try {
    if (staged) {
      const d = await g(['diff', '--cached', '--', file]);
      return d || '(no staged diff)';
    }
    // Check if untracked
    const ls = await g(['ls-files', '--others', '--exclude-standard', '--', file]);
    if (ls.trim()) {
      // Show untracked via --no-index (exits 1 but produces output — handle via run())
      const r = await run(['diff', '--no-index', '/dev/null', file]);
      return r.stdout || '(empty file)';
    }
    return await g(['diff', '--', file]);
  } catch (e) {
    return `(error: ${e})`;
  }
}

export async function getCommitDiff(hash: string): Promise<string> {
  try { return await g(['show', '--stat', '--patch', hash]); }
  catch (e) { return `Error: ${e}`; }
}

// ── Stage / Unstage ──
export async function stageFile(file: string): Promise<void>   { await g(['add', '--', file]); }
export async function unstageFile(file: string): Promise<void> {
  try { await g(['reset', 'HEAD', '--', file]); }
  catch { await g(['rm', '--cached', '--', file]); }
}
export async function stageAll(): Promise<void>   { await g(['add', '-A']); }
export async function unstageAll(): Promise<void> { await g(['restore', '--staged', '.']); }

// ── Discard ──
export async function discardFile(file: string): Promise<void> {
  try { await g(['restore', '--', file]); }
  catch { await g(['clean', '-f', '--', file]); }
}
export async function discardAll(): Promise<void> {
  try { await g(['restore', '.']); } catch { /* ignore */ }
  try { await g(['clean', '-fd', '.']); } catch { /* ignore */ }
}

// ── Commit ──
export async function commit(msg: string): Promise<{ success: boolean; error?: string }> {
  try { await g(['commit', '-m', msg]); return { success: true }; }
  catch (e: any) {
    const err = String(e);
    if (err.includes('nothing to commit')) return { success: false, error: 'Nothing to commit — no staged changes' };
    return { success: false, error: err };
  }
}

export async function getLastCommitMsg(): Promise<string> {
  try { return await g(['log', '-1', '--format=%B']); } catch { return ''; }
}

export async function commitAmend(msg: string): Promise<{ success: boolean; error?: string }> {
  try { await g(['commit', '--amend', '-m', msg]); return { success: true }; }
  catch (e) { return { success: false, error: String(e) }; }
}

// ── Tags ──
export async function getTags(repo?: string): Promise<{ name: string; hash: string }[]> {
  try {
    const raw = await g(['tag', '-l', '--sort=-version:refname', '--format=%(refname:short)|%(objectname:short)'], repo);
    if (!raw) return [];
    return raw.split('\n').filter(Boolean).map(line => {
      const [name, hash] = line.split('|');
      return { name: name.trim(), hash: hash.trim() };
    });
  } catch { return []; }
}

export async function createTag(name: string, hash?: string): Promise<{ success: boolean; error?: string }> {
  try { await g(hash ? ['tag', name, hash] : ['tag', name]); return { success: true }; }
  catch (e) { return { success: false, error: String(e) }; }
}

export async function deleteTag(name: string): Promise<{ success: boolean; error?: string }> {
  try { await g(['tag', '-d', name]); return { success: true }; }
  catch (e) { return { success: false, error: String(e) }; }
}

export async function pushTag(name: string): Promise<{ success: boolean; error?: string }> {
  return gNet(['push', 'origin', `refs/tags/${name}`]);
}

// ── Branch ops ──
export async function checkout(branch: string): Promise<{ success: boolean; error?: string }> {
  try { await g(['checkout', branch]); return { success: true }; }
  catch (e) { return { success: false, error: String(e) }; }
}

export async function createBranch(name: string): Promise<{ success: boolean; error?: string }> {
  try { await g(['checkout', '-b', name]); return { success: true }; }
  catch (e) { return { success: false, error: String(e) }; }
}

export async function renameBranch(oldName: string, newName: string): Promise<{ success: boolean; error?: string }> {
  try { await g(['branch', '-m', oldName, newName]); return { success: true }; }
  catch (e) { return { success: false, error: String(e) }; }
}

export async function deleteBranch(name: string, force = false): Promise<{ success: boolean; error?: string }> {
  try { await g(['branch', force ? '-D' : '-d', name]); return { success: true }; }
  catch (e) { return { success: false, error: String(e) }; }
}

// ── Remote ops ──
export async function pull()        { return gNet(['pull']); }
export async function pullRebase()  { return gNet(['pull', '--rebase']); }
export async function push()  {
  const r = await gNet(['push']);
  if (!r.success && r.error?.includes('no upstream')) {
    try {
      const branch = await g(['branch', '--show-current']);
      return gNet(['push', '-u', 'origin', branch]);
    } catch { /* fall through */ }
  }
  return r;
}
export async function fetch() { return gNet(['fetch', '--all']); }

// ── Remote URL / Credentials ──
export async function getRemoteUrl(): Promise<string | null> {
  try { return await g(['remote', 'get-url', 'origin']); } catch { return null; }
}

export async function storeCredential({ protocol, host, username, password }: {
  protocol: string; host: string; username: string; password: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    try { await g(['config', '--global', 'credential.helper', 'store']); } catch { /* ignore */ }
    const credStr = `protocol=${protocol}\nhost=${host}\nusername=${username}\npassword=${password}\n\n`;
    const cmd = Command.create('git', ['credential', 'approve']);
    const closePromise = new Promise<void>(resolve => cmd.on('close', () => resolve()));
    const child = await cmd.spawn();
    await child.write(credStr);
    await Promise.race([closePromise, new Promise(r => setTimeout(r, 3000))]);
    return { success: true };
  } catch (e) { return { success: false, error: String(e) }; }
}

export async function testCredential({ remoteUrl, username, password }: {
  remoteUrl: string; username: string; password: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const u = new URL(remoteUrl);
    u.username = encodeURIComponent(username);
    u.password = encodeURIComponent(password);
    return gNet(['ls-remote', '--exit-code', u.href]);
  } catch (e) { return { success: false, error: String(e) }; }
}

// ── Estado de operación en curso ──
export type RepoOperation = 'cherry-pick' | 'revert' | 'merge' | 'rebase' | null;

export async function getRepoOperation(): Promise<RepoOperation> {
  const cp = await run(['rev-parse', '--verify', 'CHERRY_PICK_HEAD']);
  if (cp.code === 0) return 'cherry-pick';
  const rv = await run(['rev-parse', '--verify', 'REVERT_HEAD']);
  if (rv.code === 0) return 'revert';
  const mg = await run(['rev-parse', '--verify', 'MERGE_HEAD']);
  if (mg.code === 0) return 'merge';
  const rb = await run(['rev-parse', '--verify', 'REBASE_HEAD']);
  if (rb.code === 0) return 'rebase';
  return null;
}

export async function abortOperation(op: RepoOperation): Promise<{ success: boolean; error?: string }> {
  if (!op) return { success: true };
  const cmds: Record<string, string[]> = {
    'cherry-pick': ['cherry-pick', '--abort'],
    'revert':      ['revert', '--abort'],
    'merge':       ['merge', '--abort'],
    'rebase':      ['rebase', '--abort'],
  };
  const r = await run(cmds[op]);
  return r.code === 0 ? { success: true } : { success: false, error: r.stderr };
}

export async function continueOperation(op: RepoOperation): Promise<{ success: boolean; error?: string }> {
  if (!op) return { success: true };
  const cmds: Record<string, string[]> = {
    'cherry-pick': ['cherry-pick', '--continue', '--no-edit'],
    'revert':      ['revert', '--continue', '--no-edit'],
    'merge':       ['commit', '--no-edit'],
    // Use -c to set editor to a no-op, avoiding the Tauri env-stripping issue
    'rebase':      ['-c', 'core.editor=true', '-c', 'sequence.editor=true', 'rebase', '--continue'],
  };
  const r = await run(cmds[op]);
  return r.code === 0 ? { success: true } : { success: false, error: r.stderr || r.stdout };
}

// ── Advanced git ops ──
export async function merge(branch: string)      { return gNet(['merge', branch]); }
export async function mergeFf(branch: string)    { return gNet(['merge', '--ff-only', branch]); }
export async function rebase(branch: string)     { return gNet(['rebase', branch]); }
export async function cherryPick(hash: string)   { return gNet(['cherry-pick', hash]); }
export async function revert(hash: string)       { return gNet(['revert', '--no-edit', hash]); }

export async function reset(hash: string, mode: 'soft' | 'mixed' | 'hard'): Promise<{ success: boolean; error?: string }> {
  try { await g(['reset', `--${mode}`, hash]); return { success: true }; }
  catch (e) { return { success: false, error: String(e) }; }
}

// ── Stash ──
export async function stashPush(name?: string): Promise<{ success: boolean; error?: string }> {
  try {
    const st = await g(['status', '--porcelain']);
    if (!st.trim()) return { success: false, error: 'Nothing to stash — working tree is clean' };
    const args = name ? ['stash', 'push', '-u', '-m', name] : ['stash', 'push', '-u'];
    await g(args);
    return { success: true };
  } catch (e) { return { success: false, error: String(e) }; }
}

export async function stashList(repo: string): Promise<StashEntry[]> {
  try {
    const raw = await g(['stash', 'list', '--format=%gd|%s'], repo);
    if (!raw) return [];
    return raw.split('\n').filter(Boolean).map(line => {
      const [ref, ...msgParts] = line.split('|');
      return { ref: ref.trim(), message: msgParts.join('|').trim() };
    });
  } catch { return []; }
}

export async function stashApply(ref: string): Promise<{ success: boolean; error?: string }> {
  try { await g(['stash', 'apply', ref]); return { success: true }; }
  catch (e) { return { success: false, error: String(e) }; }
}

export async function stashDrop(ref: string): Promise<{ success: boolean; error?: string }> {
  try { await g(['stash', 'drop', ref]); return { success: true }; }
  catch (e) { return { success: false, error: String(e) }; }
}

// ── Hunk / patch apply ──
export async function applyPatch(patch: string, reverse = false): Promise<{ success: boolean; error?: string }> {
  if (!currentRepo) return { success: false, error: 'No repository open' };
  const tempPath = `${currentRepo}/.git/GITRIFT_PATCH.patch`;
  try {
    await writeTextFile(tempPath, patch);
    const args = ['apply', '--cached', '--whitespace=nowarn'];
    if (reverse) args.push('--reverse');
    args.push(tempPath);
    const r = await run(args);
    try { await remove(tempPath); } catch { /* ignore cleanup error */ }
    if (r.code !== 0) return { success: false, error: r.stderr || r.stdout || 'Patch failed' };
    return { success: true };
  } catch (e) {
    try { await remove(tempPath); } catch { /* ignore */ }
    return { success: false, error: String(e) };
  }
}

// ── Clone ──
export async function cloneRepo(url: string, parentDir: string): Promise<{ success: boolean; path?: string; name?: string; error?: string }> {
  const name = url.split('/').pop()?.replace(/\.git$/, '') || 'repo';
  const targetPath = `${parentDir}/${name}`;
  const r = await gNet(['clone', url, targetPath], parentDir);
  if (!r.success) return r;
  return { success: true, path: targetPath, name };
}

// ── Gitignore ──
export async function readGitignore(): Promise<string> {
  if (!currentRepo) return '';
  try { return await readTextFile(`${currentRepo}/.gitignore`); } catch { return ''; }
}

export async function saveGitignore(content: string): Promise<{ success: boolean; error?: string }> {
  if (!currentRepo) return { success: false, error: 'No repository open' };
  try {
    await writeTextFile(`${currentRepo}/.gitignore`, content);
    return { success: true };
  } catch (e) { return { success: false, error: String(e) }; }
}

// ── Worktrees ──
export interface WorktreeEntry { path: string; head: string; branch: string; isMain: boolean; locked: boolean; }

export async function getWorktrees(): Promise<WorktreeEntry[]> {
  try {
    const raw = await g(['worktree', 'list', '--porcelain']);
    const trees: WorktreeEntry[] = [];
    let cur: Partial<WorktreeEntry & { _first: boolean }> = {};
    let isFirst = true;
    for (const line of raw.split('\n')) {
      if (line.startsWith('worktree ')) {
        if (cur.path) trees.push({ path: cur.path, head: cur.head || '', branch: cur.branch || '(detached)', isMain: cur.isMain || false, locked: cur.locked || false });
        cur = { path: line.slice(9), head: '', branch: '', isMain: isFirst, locked: false };
        isFirst = false;
      } else if (line.startsWith('HEAD ')) { cur.head = line.slice(5, 13); }
      else if (line.startsWith('branch ')) { cur.branch = line.slice(7).replace('refs/heads/', ''); }
      else if (line === 'locked') { cur.locked = true; }
      else if (line === 'bare') { cur.branch = '(bare)'; }
    }
    if (cur.path) trees.push({ path: cur.path, head: cur.head || '', branch: cur.branch || '(detached)', isMain: cur.isMain || false, locked: cur.locked || false });
    return trees;
  } catch { return []; }
}

export async function addWorktree(worktreePath: string, branch: string, createNew = false): Promise<{ success: boolean; error?: string }> {
  try {
    const args = createNew
      ? ['worktree', 'add', '-b', branch, worktreePath]
      : ['worktree', 'add', worktreePath, branch];
    await g(args);
    return { success: true };
  } catch (e) { return { success: false, error: String(e) }; }
}

export async function removeWorktree(worktreePath: string): Promise<{ success: boolean; error?: string }> {
  try { await g(['worktree', 'remove', worktreePath]); return { success: true }; }
  catch (e) { return { success: false, error: String(e) }; }
}

// ── Content search (git log -S) ──
function parseLogRaw(raw: string): Commit[] {
  const commits: Commit[] = [];
  const entries = raw.split('---END---').filter(e => e.trim());
  for (const entry of entries) {
    const lines = entry.trim().split('\n');
    if (lines.length < 7) continue;
    commits.push({
      hash: lines[0], shortHash: lines[1],
      parents: lines[2] ? lines[2].split(' ').filter(Boolean) : [],
      author: lines[3], email: lines[4],
      timestamp: parseInt(lines[5]) * 1000,
      message: lines[6], refs: lines[7] || ''
    });
  }
  return commits;
}

export async function searchInCode(query: string, limit = 50): Promise<Commit[]> {
  if (!query.trim()) return [];
  try {
    const fmt = '%H%n%h%n%P%n%an%n%ae%n%at%n%s%n%D%n---END---';
    const raw = await g(['log', '--all', `-S${query}`, `--format=${fmt}`, `-n${limit}`]);
    return parseLogRaw(raw);
  } catch { return []; }
}

// ── Git blame ──
export interface BlameLine { hash: string; shortHash: string; author: string; timestamp: number; lineNum: number; content: string; }

export async function getBlame(file: string, ref?: string): Promise<BlameLine[]> {
  try {
    const args = ref ? ['blame', '--porcelain', ref, '--', file] : ['blame', '--porcelain', '--', file];
    const raw = await g(args);
    const lines: BlameLine[] = [];
    const rawLines = raw.split('\n');
    let i = 0;
    const authors = new Map<string, string>();
    const timestamps = new Map<string, number>();
    while (i < rawLines.length) {
      const header = rawLines[i];
      if (!header || header.length < 40) { i++; continue; }
      const hash = header.slice(0, 40);
      const parts = header.slice(41).split(' ');
      const lineNum = parseInt(parts[1]) || 0;
      i++;
      while (i < rawLines.length && !rawLines[i].startsWith('\t')) {
        const l = rawLines[i];
        if (l.startsWith('author ')) authors.set(hash, l.slice(7));
        else if (l.startsWith('author-time ')) timestamps.set(hash, parseInt(l.slice(12)) * 1000);
        i++;
      }
      const content = rawLines[i]?.startsWith('\t') ? rawLines[i].slice(1) : '';
      lines.push({ hash, shortHash: hash.slice(0, 8), author: authors.get(hash) || 'Unknown', timestamp: timestamps.get(hash) || 0, lineNum, content });
      i++;
    }
    return lines;
  } catch { return []; }
}

// ── Branch comparison ──
export interface BranchCompare { ahead: Commit[]; behind: Commit[]; diffStat: string; }

export async function compareBranches(base: string, compare: string): Promise<BranchCompare> {
  const fmt = '%H%n%h%n%P%n%an%n%ae%n%at%n%s%n%D%n---END---';
  try {
    const [aheadRaw, behindRaw, diffStat] = await Promise.all([
      g(['log', `${base}..${compare}`, `--format=${fmt}`]).catch(() => ''),
      g(['log', `${compare}..${base}`, `--format=${fmt}`]).catch(() => ''),
      g(['diff', '--stat', `${base}...${compare}`]).catch(() => ''),
    ]);
    return { ahead: parseLogRaw(aheadRaw), behind: parseLogRaw(behindRaw), diffStat };
  } catch { return { ahead: [], behind: [], diffStat: '' }; }
}

// ── Repo statistics ──
export interface RepoStats {
  authorStats: { name: string; email: string; count: number }[];
  dailyActivity: { date: string; count: number }[];
  topFiles: { file: string; changes: number }[];
  totalCommits: number;
  firstCommit: number;
}

export async function getRepoStats(): Promise<RepoStats> {
  try {
    const [shortlogRaw, datesRaw, filesRaw, totalRaw, firstRaw] = await Promise.all([
      g(['shortlog', '-sne', '--all']).catch(() => ''),
      g(['log', '--all', '--format=%cd', '--date=short']).catch(() => ''),
      g(['log', '--all', '--name-only', '--format=', '-n500']).catch(() => ''),
      g(['rev-list', '--all', '--count']).catch(() => '0'),
      g(['log', '--all', '--format=%at', '--reverse', '-n1']).catch(() => '0'),
    ]);
    const authorStats = shortlogRaw.split('\n').filter(Boolean).slice(0, 10).map(line => {
      const m = line.match(/^\s*(\d+)\s+(.+)\s+<([^>]+)>/);
      return { name: m?.[2]?.trim() || line.trim(), email: m?.[3] || '', count: parseInt(m?.[1] || '0') };
    });
    const dateCounts = new Map<string, number>();
    datesRaw.split('\n').filter(Boolean).forEach(d => dateCounts.set(d, (dateCounts.get(d) || 0) + 1));
    const dailyActivity = [...dateCounts.entries()].map(([date, count]) => ({ date, count })).sort((a, b) => a.date.localeCompare(b.date)).slice(-90);
    const fileCounts = new Map<string, number>();
    filesRaw.split('\n').filter(Boolean).forEach(f => fileCounts.set(f, (fileCounts.get(f) || 0) + 1));
    const topFiles = [...fileCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([file, changes]) => ({ file, changes }));
    return { authorStats, dailyActivity, topFiles, totalCommits: parseInt(totalRaw) || 0, firstCommit: (parseInt(firstRaw) || 0) * 1000 };
  } catch { return { authorStats: [], dailyActivity: [], topFiles: [], totalCommits: 0, firstCommit: 0 }; }
}

// ── SSH keys ──
export interface SshKey { name: string; type: string; publicKey: string; path: string; }

export async function listSshKeys(): Promise<SshKey[]> {
  try {
    const home = await homeDir();
    const sshDir = `${home}/.ssh`;
    const entries = await readDir(sshDir);
    const keys: SshKey[] = [];
    for (const e of entries) {
      if (e.name?.endsWith('.pub')) {
        const path = `${sshDir}/${e.name}`;
        const content = (await readTextFile(path)).trim();
        const parts = content.split(' ');
        keys.push({ name: e.name.replace('.pub', ''), type: parts[0] || 'ssh', publicKey: content, path });
      }
    }
    return keys;
  } catch { return []; }
}

export async function generateSshKey(type: 'ed25519' | 'rsa', comment: string, name: string): Promise<{ success: boolean; publicKey?: string; error?: string }> {
  try {
    const home = await homeDir();
    const keyPath = `${home}/.ssh/${name}`;
    const args = type === 'rsa'
      ? ['-t', 'rsa', '-b', '4096', '-C', comment, '-f', keyPath, '-N', '']
      : ['-t', 'ed25519', '-C', comment, '-f', keyPath, '-N', ''];
    const out = await Command.create('ssh-keygen', args).execute();
    if (out.code !== 0) return { success: false, error: out.stderr || 'Key generation failed' };
    const publicKey = (await readTextFile(`${keyPath}.pub`)).trim();
    return { success: true, publicKey };
  } catch (e) { return { success: false, error: String(e) }; }
}

// ── Merge conflict helpers ──
export interface ConflictBlock { ours: string; theirs: string; base?: string; }
export interface ConflictFile { file: string; blocks: ConflictBlock[]; rawContent: string; }

export async function readConflictFile(file: string): Promise<string> {
  if (!currentRepo) return '';
  try { return await readTextFile(`${currentRepo}/${file}`); } catch { return ''; }
}

export async function resolveConflict(file: string, resolvedContent: string): Promise<{ success: boolean; error?: string }> {
  if (!currentRepo) return { success: false, error: 'No repository open' };
  try {
    await writeTextFile(`${currentRepo}/${file}`, resolvedContent);
    await g(['add', '--', file]);
    return { success: true };
  } catch (e) { return { success: false, error: String(e) }; }
}

export async function getConflictedFiles(): Promise<string[]> {
  if (!currentRepo) return [];
  const st = await getStatus(currentRepo);
  return st
    .filter(f => f.x === 'U' || f.y === 'U' || (f.x === 'A' && f.y === 'A') || (f.x === 'D' && f.y === 'D'))
    .map(f => f.file);
}

export async function getFileBlobSize(file: string, staged: boolean): Promise<number> {
  try {
    const ref = staged ? `:${file}` : `HEAD:${file}`;
    const out = await g(['cat-file', '-s', ref]);
    return parseInt(out.trim()) || 0;
  } catch { return 0; }
}

export async function getRemoteAheadCount(): Promise<number> {
  if (!currentRepo) return 0;
  try {
    const out = await g(['rev-list', '--count', 'HEAD..@{u}']);
    return parseInt(out.trim()) || 0;
  } catch { return 0; }
}

// ── Image diff ──
const IMAGE_EXTS = new Set(['png','jpg','jpeg','gif','webp','svg','ico','bmp','tiff','avif']);
const MIME_MAP: Record<string, string> = {
  png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', gif:'image/gif',
  webp:'image/webp', svg:'image/svg+xml', ico:'image/x-icon',
  bmp:'image/bmp', tiff:'image/tiff', avif:'image/avif',
};

export function isImageFile(filename: string): boolean {
  return IMAGE_EXTS.has(filename.split('.').pop()?.toLowerCase() ?? '');
}

function hexToDataUrl(hex: string, mime: string): string {
  const len = hex.length >> 1;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  let b64 = '';
  const chunk = 8192;
  for (let i = 0; i < bytes.length; i += chunk)
    b64 += btoa(String.fromCharCode(...Array.from(bytes.subarray(i, i + chunk))));
  return `data:${mime};base64,${b64}`;
}

export async function getGitImageDataUrl(revPath: string): Promise<string | null> {
  if (!currentRepo) return null;
  try {
    const hex = await invoke<string>('git_show_hex', { repo: currentRepo, revPath });
    const ext = revPath.split('.').pop()?.toLowerCase() ?? '';
    return hexToDataUrl(hex, MIME_MAP[ext] ?? 'image/png');
  } catch { return null; }
}
