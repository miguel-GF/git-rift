import { writable, get } from 'svelte/store';
import * as git from './git';
import type { WorktreeEntry } from './git';

export interface Commit {
  hash: string;
  shortHash: string;
  parents: string[];
  author: string;
  email: string;
  timestamp: number;
  message: string;
  refs: string;
}

export interface Branch {
  name: string;
  isCurrent: boolean;
  hash: string;
}

export interface FileStatus {
  x: string;
  y: string;
  file: string;
}

export interface StashEntry {
  ref: string;
  message: string;
}

export interface RecentRepo {
  path: string;
  name: string;
  lastOpened: number;
  branch?: string;
}

export interface ToastMsg {
  msg: string;
  type: string;
}

export interface Tag {
  name: string;
  hash: string;
}

export interface CtxMenu {
  x: number;
  y: number;
  type: 'commit' | 'branch' | 'tag';
  data: Commit | Branch | Tag;
}

export interface GitOpModal {
  title: string;
  desc: string;
  warning?: string;
  danger?: boolean;
  onConfirm: () => Promise<void>;
}

// ── Core state ──
export const currentRepo    = writable<string | null>(null);
export const commits        = writable<Commit[]>([]);
export const branches       = writable<Branch[]>([]);
export const currentBranch  = writable<string>('');
export const status         = writable<FileStatus[]>([]);
export const stashes        = writable<StashEntry[]>([]);
export const tags           = writable<Tag[]>([]);
export const worktrees      = writable<WorktreeEntry[]>([]);
export const repoOperation  = writable<import('./git').RepoOperation>(null);

// ── Theme ──
function initTheme(): 'dark' | 'light' {
  try { return (localStorage.getItem('theme') as 'dark' | 'light') || 'dark'; } catch { return 'dark'; }
}
export const theme = writable<'dark' | 'light'>(initTheme());
theme.subscribe(v => { try { localStorage.setItem('theme', v); } catch { /* ignore */ } });

// ── Input modal (rename branch, crear tag, etc.) ──
export const inputModal = writable<{
  title: string;
  placeholder: string;
  initialValue?: string;
  onConfirm: (value: string) => Promise<void>;
} | null>(null);

// ── UI state ──
export const selectedCommitHash = writable<string | null>(null);
export const selectedFile       = writable<{ file: string; staged: boolean } | null>(null);
export const activeTab          = writable<'staging' | 'details'>('staging');
export const ctxMenu            = writable<CtxMenu | null>(null);
export const gitOpModal         = writable<GitOpModal | null>(null);
export const credentialModal    = writable<{ pendingOp?: () => Promise<{ success: boolean; error?: string } | void> } | null>(null);
export const cloneModalOpen     = writable(false);
export const branchModalOpen    = writable(false);
export const fileHistoryModal   = writable<{ file: string } | null>(null);
export const toastMsg           = writable<ToastMsg | null>(null);

// ── Feature modals ──
export const gitignoreModal     = writable(false);
export const blameModal         = writable<{ file: string; ref?: string } | null>(null);
export const branchCompareModal = writable<{ base: string; compare: string } | null>(null);
export const statsModal         = writable(false);
export const sshKeyModal        = writable(false);
export const conflictEditorModal = writable<{ file: string } | null>(null);

// ── Recent repos (localStorage) ──
export function readRecent(): RecentRepo[] {
  try { return JSON.parse(localStorage.getItem('recent-repos') || '[]'); } catch { return []; }
}
export function addToRecent(path: string, name: string, branch?: string) {
  const list = readRecent().filter(r => r.path !== path);
  list.unshift({ path, name, lastOpened: Date.now(), branch });
  localStorage.setItem('recent-repos', JSON.stringify(list.slice(0, 10)));
}
export function removeFromRecent(path: string) {
  const list = readRecent().filter(r => r.path !== path);
  localStorage.setItem('recent-repos', JSON.stringify(list));
}

// ── Toast helper ──
let toastTimer: ReturnType<typeof setTimeout>;
export function toast(msg: string, type = '') {
  clearTimeout(toastTimer);
  toastMsg.set({ msg, type });
  toastTimer = setTimeout(() => toastMsg.set(null), 3000);
}

// ── Refresh all data ──
export async function refreshAll() {
  const repo = get(currentRepo);
  if (!repo) return;
  try {
    const [log, brs, cur, st, stsh, tgs, op, wts] = await Promise.all([
      git.getLog(repo).catch((err) => { console.error('getLog failed', err); return []; }),
      git.getBranches(repo).catch((err) => { console.error('getBranches failed', err); return []; }),
      git.getCurrentBranch(repo).catch((err) => { console.error('getCurrentBranch failed', err); return 'detached'; }),
      git.getStatus(repo).catch((err) => { console.error('getStatus failed', err); return []; }),
      git.stashList(repo).catch((err) => { console.error('stashList failed', err); return []; }),
      git.getTags(repo).catch((err) => { console.error('getTags failed', err); return []; }),
      git.getRepoOperation().catch((err) => { console.error('getRepoOperation failed', err); return null; }),
      git.getWorktrees().catch((err) => { console.error('getWorktrees failed', err); return []; }),
    ]);
    commits.set(Array.isArray(log) ? log : []);
    branches.set(Array.isArray(brs) ? brs : []);
    currentBranch.set(typeof cur === 'string' ? cur : 'detached');
    status.set(Array.isArray(st) ? st : []);
    stashes.set(Array.isArray(stsh) ? stsh : []);
    tags.set(Array.isArray(tgs) ? tgs : []);
    repoOperation.set(op ?? null);
    worktrees.set(Array.isArray(wts) ? wts : []);
  } catch (err) {
    console.error('Fatal error in refreshAll:', err);
  }
}

// ── Open a repo by path ──
export async function openRepoByPath(repoPath: string): Promise<boolean> {
  const ok = await git.isGitRepo(repoPath);
  if (!ok) { toast('Not a git repository', 'error'); return false; }
  currentRepo.set(repoPath);
  git.setCurrentRepo(repoPath);
  await refreshAll();
  const name = repoPath.split('/').pop() || repoPath;
  addToRecent(repoPath, name, get(currentBranch) || undefined);
  return true;
}

// ── Auth error detection ──
export const AUTH_ERROR = /Invalid username|Authentication failed|Permission denied|could not read Username|not supported for Git operations|invalid credentials|bad credentials/i;

// ── Background fetch ──
export const remoteAhead = writable(0);

let _bgFetchTimer: ReturnType<typeof setInterval> | null = null;

async function _bgFetch() {
  if (!get(currentRepo)) return;
  try {
    const r = await git.fetch();
    if (!r.success) return;
    const count = await git.getRemoteAheadCount();
    const prev = get(remoteAhead);
    remoteAhead.set(count);
    if (count > 0 && count !== prev) {
      toast(`↓ ${count} new commit${count !== 1 ? 's' : ''} available on remote`, 'info');
    }
  } catch { /* silent */ }
}

currentRepo.subscribe(repo => {
  if (_bgFetchTimer) { clearInterval(_bgFetchTimer); _bgFetchTimer = null; }
  remoteAhead.set(0);
  if (repo) {
    setTimeout(_bgFetch, 4000);
    _bgFetchTimer = setInterval(_bgFetch, 5 * 60 * 1000);
  }
});
