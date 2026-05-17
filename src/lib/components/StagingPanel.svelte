<script lang="ts">
  import { status, commits, selectedCommitHash, activeTab, gitOpModal, fileHistoryModal, blameModal, conflictEditorModal, toast, refreshAll, currentRepo } from '$lib/stores';
  import * as git from '$lib/git';
  import type { FileStatus, Commit } from '$lib/stores';
  import { langFromFilename, hlight, escHtml } from '$lib/diffHighlight';
  import { convertFileSrc } from '@tauri-apps/api/core';
  import { get } from 'svelte/store';

  // ── Staging state ──
  let commitMsg       = $state('');
  let amendChecked    = $state(false);
  let selectedFile    = $state<{ file: string; staged: boolean } | null>(null);
  let loadingDiff     = $state(false);
  let resizing        = $state(false);
  let panelEl: HTMLElement;

  // ── Diff state: raw text + parsed hunks ──
  let rawDiff         = $state('');
  let diffPreambleHtml = $state('');
  let diffHunks       = $state<{ header: string; lineHtml: string }[]>([]);

  // ── Image diff state ──
  let isImgDiff  = $state(false);
  let imgBefore  = $state<string | null>(null);
  let imgAfter   = $state<string | null>(null);

  // ── Commit detail state ──
  let detailCommit    = $state<Commit | null>(null);
  let detailDiffHtml  = $state('');
  let loadingDetail   = $state(false);
  let loadDetailSeq   = 0; // monotonic counter to cancel stale loads

  // Conflicted files detected from status
  let conflictedFiles = $derived($status.filter(f => f.x === 'U' || f.y === 'U' || (f.x === 'A' && f.y === 'A') || (f.x === 'D' && f.y === 'D')).map(f => f.file));

  let staged   = $derived($status.filter(f => f.x !== ' ' && f.x !== '?' && !conflictedFiles.includes(f.file)));
  let unstaged = $derived($status.filter(f => ((f.y !== ' ' && f.y !== '?') || (f.x === '?' && f.y === '?')) && !conflictedFiles.includes(f.file)));

  // Whether the currently selected file is untracked (hunk staging not supported)
  let isUntracked = $derived.by(() => {
    if (!selectedFile || selectedFile.staged) return false;
    const sf = $status.find(f => f.file === selectedFile!.file);
    return sf?.x === '?' && sf?.y === '?';
  });

  // When selectedCommitHash changes → load commit detail (with stale-check)
  $effect(() => {
    const hash = $selectedCommitHash;
    if (!hash || $activeTab !== 'details') return;
    const c = $commits.find(c => c.hash === hash);
    if (!c) return;
    detailCommit = c;
    loadDetail(hash);
  });

  async function loadDetail(hash: string) {
    const seq = ++loadDetailSeq;
    loadingDetail = true;
    detailDiffHtml = '';
    const diff = await git.getCommitDiff(hash);
    if (seq !== loadDetailSeq) return; // stale — a newer call has started
    detailDiffHtml = renderDiffHtml(diff);
    loadingDetail = false;
  }

  async function pickFile(file: string, iStaged: boolean) {
    selectedFile = { file, staged: iStaged };
    loadingDiff = true;
    rawDiff = '';
    diffPreambleHtml = '';
    diffHunks = [];
    isImgDiff = false;
    imgBefore = null;
    imgAfter = null;

    if (git.isImageFile(file)) {
      isImgDiff = true;
      const repo = get(currentRepo) ?? '';
      const [before] = await Promise.all([
        git.getGitImageDataUrl(`HEAD:${file}`),
      ]);
      imgBefore = before;
      imgAfter = convertFileSrc(`${repo}/${file}`);
      loadingDiff = false;
      return;
    }

    const LIMIT = 2 * 1024 * 1024; // 2 MB

    // Pre-check: skip diff fetch for files we know are too large
    const blobSize = await git.getFileBlobSize(file, iStaged);
    if (blobSize > LIMIT) {
      diffPreambleHtml = diffNoticeHtml('too-large', blobSize);
      loadingDiff = false;
      return;
    }

    const d = await git.getDiff(file, iStaged);

    // Binary file
    if (/^Binary files /m.test(d)) {
      diffPreambleHtml = diffNoticeHtml('binary', blobSize);
      loadingDiff = false;
      return;
    }

    // LFS pointer
    if (d.includes('version https://git-lfs.github.com/spec/v1')) {
      diffPreambleHtml = diffNoticeHtml('lfs', blobSize);
      loadingDiff = false;
      return;
    }

    // Diff text itself is too large (e.g. minified/generated files)
    if (d.length > LIMIT) {
      diffPreambleHtml = diffNoticeHtml('too-large', d.length);
      loadingDiff = false;
      return;
    }

    rawDiff = d;
    const { preambleHtml, hunks } = buildHunkView(d, file);
    diffPreambleHtml = preambleHtml;
    diffHunks = hunks;
    loadingDiff = false;
  }

  function diffNoticeHtml(kind: 'binary' | 'too-large' | 'lfs', size: number): string {
    const sizeStr = size > 0 ? ` · ${size < 1024 ? size + ' B' : (size / 1024).toFixed(0) + ' KB'}` : '';
    const info: Record<string, [string, string]> = {
      binary:     ['⬡', `Binary file — cannot display content${sizeStr}`],
      'too-large':['⚠', `File too large to display${sizeStr} · limit 2 MB`],
      lfs:        ['⇗', `LFS file — content stored on external server${sizeStr}`],
    };
    const [icon, label] = info[kind];
    return `<div class="diff-notice diff-notice-${kind}">${icon}&ensp;${label}</div>`;
  }

  // ── Hunk staging ──
  async function applyHunk(hunkIndex: number) {
    if (!selectedFile || !rawDiff) return;
    const { preamble, hunks } = parseDiff(rawDiff);
    if (hunkIndex >= hunks.length) return;
    const patch = buildPatch(preamble, hunks[hunkIndex]);
    const reverse = selectedFile.staged;
    const r = await git.applyPatch(patch, reverse);
    if (r.success) {
      toast(reverse ? 'Hunk unstaged' : 'Hunk staged', 'success');
      await refreshAll();
      await pickFile(selectedFile.file, selectedFile.staged);
    } else {
      toast(r.error?.split('\n')[0] || 'Failed to apply hunk', 'error');
    }
  }

  // ── Diff parsing ──
  function parseDiff(diff: string): { preamble: string[]; hunks: { header: string; lines: string[] }[] } {
    const lines = diff.split('\n');
    const preamble: string[] = [];
    const hunks: { header: string; lines: string[] }[] = [];
    let cur: { header: string; lines: string[] } | null = null;
    for (const line of lines) {
      if (line.startsWith('@@')) {
        if (cur) hunks.push(cur);
        cur = { header: line, lines: [] };
      } else if (cur) {
        cur.lines.push(line);
      } else {
        preamble.push(line);
      }
    }
    if (cur) {
      // Trim trailing blank lines from last hunk
      while (cur.lines.length > 0 && cur.lines[cur.lines.length - 1].trim() === '') cur.lines.pop();
      hunks.push(cur);
    }
    return { preamble, hunks };
  }

  function buildPatch(preamble: string[], hunk: { header: string; lines: string[] }): string {
    return [...preamble, hunk.header, ...hunk.lines, ''].join('\n');
  }

  function buildHunkView(diff: string, filename: string): { preambleHtml: string; hunks: { header: string; lineHtml: string }[] } {
    if (!diff) return { preambleHtml: '<div class="loading">No changes</div>', hunks: [] };
    const lang = langFromFilename(filename);
    const { preamble, hunks } = parseDiff(diff);
    const preambleHtml = preamble
      .filter(l => l.trim())
      .map(l => `<div class="diff-line ${classifyLine(l)}">${renderDiffLine(l, lang)}</div>`)
      .join('');
    const hunkViews = hunks.map(h => ({
      header: h.header,
      lineHtml: h.lines.map(l => `<div class="diff-line ${classifyLine(l)}">${renderDiffLine(l, lang)}</div>`).join(''),
    }));
    return { preambleHtml, hunks: hunkViews };
  }

  function renderDiffLine(line: string, lang: string | null): string {
    if (!line) return ' ';
    const cls = classifyLine(line);
    if (cls === 'add' || cls === 'del') {
      const prefix = line[0];
      const content = line.slice(1);
      return `<span class="diff-prefix">${prefix}</span>${hlight(content, lang)}`;
    }
    if (cls === 'context' && line.startsWith(' ')) {
      return `<span class="diff-prefix"> </span>${hlight(line.slice(1), lang)}`;
    }
    return escHtml(line);
  }

  function classifyLine(line: string): string {
    if (line.startsWith('<<<<<<<')) return 'conflict-ours-marker';
    if (line.startsWith('=======')) return 'conflict-sep';
    if (line.startsWith('>>>>>>>')) return 'conflict-theirs-marker';
    if (line.startsWith('+') && !line.startsWith('+++')) return 'add';
    if (line.startsWith('-') && !line.startsWith('---')) return 'del';
    if (line.startsWith('@@')) return 'hunk';
    return 'context';
  }

  // ── Plain HTML diff (for Details tab) ──
  function renderDiffHtml(diffText: string): string {
    if (!diffText) return '<div class="loading">No changes</div>';
    let html = '';
    let lang: string | null = null;
    let conflictState: 'none' | 'ours' | 'theirs' = 'none';
    for (const line of diffText.split('\n')) {
      // detect file from diff --git a/path b/path
      if (line.startsWith('diff --git ')) {
        const m = line.match(/diff --git a\/(.+) b\/.+/);
        lang = m ? langFromFilename(m[1]) : null;
      }
      const raw = (line.startsWith('+') || line.startsWith('-') || line.startsWith(' ')) ? line.slice(1) : line;
      let cls = 'context';
      if (raw.startsWith('<<<<<<<')) { cls = 'conflict-ours-marker'; conflictState = 'ours'; }
      else if (raw.startsWith('=======') && conflictState !== 'none') { cls = 'conflict-sep'; conflictState = 'theirs'; }
      else if (raw.startsWith('>>>>>>>') && conflictState !== 'none') { cls = 'conflict-theirs-marker'; conflictState = 'none'; }
      else if (conflictState === 'ours')   { cls = 'conflict-ours'; }
      else if (conflictState === 'theirs') { cls = 'conflict-theirs'; }
      else if (line.startsWith('@@')) { cls = 'hunk'; }
      else if (line.startsWith('+') && !line.startsWith('+++')) { cls = 'add'; }
      else if (line.startsWith('-') && !line.startsWith('---')) { cls = 'del'; }
      html += `<div class="diff-line ${cls}">${renderDiffLine(line, lang)}</div>`;
    }
    return html;
  }

  async function stage(file: string)   { await git.stageFile(file);   await refreshAll(); }
  async function unstage(file: string) { await git.unstageFile(file); await refreshAll(); }
  async function stageAll()   { await git.stageAll();   await refreshAll(); }
  async function unstageAll() { await git.unstageAll(); await refreshAll(); }

  function discardFile(file: string) {
    gitOpModal.set({
      title: 'Discard Changes',
      desc: `Discard all changes in "${file}"? This cannot be undone.`,
      danger: true,
      onConfirm: async () => { await git.discardFile(file); await refreshAll(); }
    });
  }

  function discardAll() {
    gitOpModal.set({
      title: 'Discard All Changes',
      desc: 'Discard ALL unstaged changes in the working tree? This cannot be undone.',
      danger: true,
      onConfirm: async () => { await git.discardAll(); await refreshAll(); }
    });
  }

  async function doCommit() {
    if (!commitMsg.trim()) return;
    let r: { success: boolean; error?: string };
    if (amendChecked) {
      r = await git.commitAmend(commitMsg);
    } else {
      r = await git.commit(commitMsg);
    }
    if (r.success) {
      commitMsg = '';
      amendChecked = false;
      toast('Commit successful', 'success');
      await refreshAll();
    } else {
      toast(r.error || 'Commit failed', 'error');
    }
  }

  $effect(() => {
    if (amendChecked) {
      git.getLastCommitMsg().then(msg => { if (msg) commitMsg = msg; });
    }
  });

  function statusLabel(f: FileStatus, staged: boolean): string {
    if (!staged && f.x === '?' && f.y === '?') return 'U';
    const code = staged ? f.x : f.y;
    return code;
  }

  function statusClass(code: string): string {
    if (code === 'M') return 'M';
    if (code === 'A') return 'A';
    if (code === 'D') return 'D';
    if (code === 'U') return 'question';
    return '';
  }

  function copyHash(hash: string) {
    navigator.clipboard.writeText(hash);
    toast('Hash copied to clipboard', 'success');
  }

  function startResize(e: PointerEvent) {
    resizing = true;
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    const startX = e.clientX;
    const startW = panelEl.offsetWidth;
    function onMove(ev: PointerEvent) {
      const w = Math.min(700, Math.max(240, startW - (ev.clientX - startX)));
      panelEl.style.width = w + 'px';
    }
    function onUp() {
      resizing = false;
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
    }
    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', onUp);
  }
</script>

<div class="right-panel" bind:this={panelEl}>
  <div class="resize-handle" class:active={resizing} onpointerdown={startResize}></div>

  <div class="right-tabs">
    <div class="right-tab" class:active={$activeTab === 'staging'} onclick={() => activeTab.set('staging')}>Staging</div>
    <div class="right-tab" class:active={$activeTab === 'details'} onclick={() => activeTab.set('details')}>Details</div>
  </div>

  <!-- STAGING TAB -->
  <div class="right-content" class:active={$activeTab === 'staging'}>
    <div class="staging-lists-container">
      {#if conflictedFiles.length > 0}
        <div class="staging-section" style="border-bottom: 2px solid rgba(210,153,34,0.3); background: rgba(210,153,34,0.05);">
          <div class="staging-header" style="color: var(--accent-orange)">
            <span>Conflicted <span class="count" style="background: var(--accent-orange); color: #000;">{conflictedFiles.length}</span></span>
          </div>
          {#each $status.filter(f => conflictedFiles.includes(f.file)) as f}
            <div
              class="file-item"
              class:selected={selectedFile?.file === f.file && !selectedFile?.staged}
              onclick={() => pickFile(f.file, false)}
            >
              <span class="file-status" style="color:var(--accent-orange);font-weight:700">!</span>
              <span class="file-name" style="color:var(--accent-orange);font-weight:500">{f.file}</span>
              <div class="file-actions">
                <button class="file-action" title="Resolve conflict" style="color:var(--accent-orange);opacity:1;font-size:11px;font-weight:700;border:1px solid var(--accent-orange);border-radius:4px;padding:2px 6px" onclick={(e) => { e.stopPropagation(); conflictEditorModal.set({ file: f.file }); }}>FIX CONFLICT</button>
              </div>
            </div>
          {/each}
        </div>
      {/if}

      <div class="staging-section">
        <div class="staging-header">
          <span>Staged <span class="count">{staged.length}</span></span>
          <button onclick={unstageAll}>Unstage All</button>
        </div>
        {#each staged as f}
          {@const lbl = statusLabel(f, true)}
          <div
            class="file-item"
            class:selected={selectedFile?.file === f.file && selectedFile?.staged}
            onclick={() => pickFile(f.file, true)}
            oncontextmenu={(e) => { e.preventDefault(); fileHistoryModal.set({ file: f.file }); }}
          >
            <span class="file-status {statusClass(lbl)}">{lbl}</span>
            <span class="file-name">{f.file}</span>
            <div class="file-actions">
              <button class="file-action" title="Blame" onclick={(e) => { e.stopPropagation(); blameModal.set({ file: f.file }); }}>⊙</button>
              <button class="file-action" title="Unstage" onclick={(e) => { e.stopPropagation(); unstage(f.file); }}>↓</button>
            </div>
          </div>
        {/each}
      </div>

      <div class="staging-section" style="border-bottom: none">
        <div class="staging-header">
          <span>Unstaged <span class="count">{unstaged.length}</span></span>
          <div style="display:flex;gap:6px">
            <button onclick={discardAll} style="color:var(--accent-red)">Discard All</button>
            <button onclick={stageAll}>Stage All</button>
          </div>
        </div>
        {#each unstaged as f}
          {@const lbl = statusLabel(f, false)}
          <div
            class="file-item"
            class:selected={selectedFile?.file === f.file && !selectedFile?.staged}
            oncontextmenu={(e) => { e.preventDefault(); fileHistoryModal.set({ file: f.file }); }}
            onclick={() => pickFile(f.file, false)}
          >
            <span class="file-status {statusClass(lbl)}">{lbl}</span>
            <span class="file-name">{f.file}</span>
            <div class="file-actions">
              <button class="file-action" title="Blame" onclick={(e) => { e.stopPropagation(); blameModal.set({ file: f.file }); }}>⊙</button>
              <button class="file-action" title="Stage" onclick={(e) => { e.stopPropagation(); stage(f.file); }}>+</button>
              <button class="file-discard" title="Discard" onclick={(e) => { e.stopPropagation(); discardFile(f.file); }}>✕</button>
            </div>
          </div>
        {/each}
      </div>
    </div>

    {#if selectedFile}
      <div class="diff-view" style="max-height:260px;border-top:1px solid var(--border)">
        {#if loadingDiff}
          <div class="loading"><div class="spinner"></div>Loading...</div>
        {:else if isImgDiff}
          <div class="img-diff-view">
            <div class="img-diff-side">
              <div class="img-diff-label del">Before</div>
              {#if imgBefore}
                <img src={imgBefore} alt="Previous version" class="img-diff-img" />
              {:else}
                <div class="img-diff-empty">New file</div>
              {/if}
            </div>
            <div class="img-diff-divider"></div>
            <div class="img-diff-side">
              <div class="img-diff-label add">After</div>
              {#if imgAfter}
                <img src={imgAfter} alt="Current version" class="img-diff-img" />
              {:else}
                <div class="img-diff-empty">File deleted</div>
              {/if}
            </div>
          </div>
        {:else if diffHunks.length > 0}
          {@html diffPreambleHtml}
          {#each diffHunks as hunk, i}
            <div class="hunk-block">
              <div class="hunk-header-row">
                <div class="diff-line hunk" style="flex:1;margin:0">{escHtml(hunk.header)}</div>
                {#if !isUntracked}
                  <button
                    class="hunk-btn"
                    onclick={(e) => { e.stopPropagation(); applyHunk(i); }}
                    title={selectedFile.staged ? 'Unstage this hunk' : 'Stage this hunk'}
                  >{selectedFile.staged ? '↓ Unstage' : '↑ Stage'}</button>
                {/if}
              </div>
              {@html hunk.lineHtml}
            </div>
          {/each}
        {:else}
          {@html diffPreambleHtml}
        {/if}
      </div>
    {/if}

    <div class="commit-form">
      <textarea class="commit-input" rows={2} placeholder="Commit message..." bind:value={commitMsg}></textarea>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:6px">
        <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:var(--text-secondary);cursor:pointer;user-select:none">
          <input type="checkbox" bind:checked={amendChecked} style="accent-color:var(--accent-cyan);cursor:pointer">
          Amend last commit
        </label>
        <button class="commit-btn" disabled={!commitMsg.trim()} onclick={doCommit}>
          {amendChecked ? 'Amend' : 'Commit'}
        </button>
      </div>
    </div>
  </div>

  <!-- DETAILS TAB -->
  <div class="right-content" class:active={$activeTab === 'details'}>
    {#if detailCommit}
      <div class="commit-detail">
        <div class="commit-detail-hash" onclick={() => copyHash(detailCommit!.hash)} title="Click to copy">
          {detailCommit.hash}
        </div>
        <div class="commit-detail-msg">{detailCommit.message}</div>
        <div class="commit-detail-meta">Author: {detailCommit.author} &lt;{detailCommit.email}&gt;</div>
        <div class="commit-detail-meta">Date: {new Date(detailCommit.timestamp).toLocaleString()}</div>
        <div class="commit-detail-meta">Parents: {detailCommit.parents.map(p => p.substring(0,8)).join(', ') || 'none'}</div>
      </div>
      <div class="diff-view">
        {#if loadingDetail}
          <div class="loading"><div class="spinner"></div>Loading diff...</div>
        {:else}
          {@html detailDiffHtml}
        {/if}
      </div>
    {:else}
      <div class="loading">Select a commit to view details</div>
    {/if}
  </div>
</div>
