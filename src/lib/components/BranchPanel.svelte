<script lang="ts">
  import { branches, stashes, tags, worktrees, currentBranch, ctxMenu, inputModal, branchCompareModal, toast, refreshAll, gitOpModal } from '$lib/stores';
  import * as git from '$lib/git';
  import type { Branch, Tag } from '$lib/stores';

  let localBranches  = $derived($branches.filter(b => !b.name.startsWith('origin/')));
  let remoteBranches = $derived($branches.filter(b => b.name.startsWith('origin/')));

  let resizing = $state(false);
  let panelEl: HTMLElement;

  function startResize(e: PointerEvent) {
    resizing = true;
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    const startX = e.clientX;
    const startW = panelEl.offsetWidth;
    function onMove(ev: PointerEvent) {
      const w = Math.min(400, Math.max(140, startW + ev.clientX - startX));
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

  async function switchBranch(b: Branch) {
    if (b.isCurrent) return;
    const r = await git.checkout(b.name);
    if (r.success) { await refreshAll(); }
    else toast(r.error || 'Checkout failed', 'error');
  }

  function branchCtx(e: MouseEvent, b: Branch) {
    e.preventDefault();
    ctxMenu.set({ x: e.clientX, y: e.clientY, type: 'branch', data: b });
  }

  function compareToCurrent(b: Branch) {
    branchCompareModal.set({ base: $currentBranch, compare: b.name });
  }

  function tagCtx(e: MouseEvent, t: Tag) {
    e.preventDefault();
    ctxMenu.set({ x: e.clientX, y: e.clientY, type: 'tag', data: t });
  }

  function createTagAtHead() {
    inputModal.set({
      title: 'Create Tag at HEAD',
      placeholder: 'Tag name…',
      onConfirm: async (name) => {
        const r = await git.createTag(name);
        if (r.success) { toast(`Tag "${name}" created`, 'success'); await refreshAll(); }
        else toast(r.error || 'Failed', 'error');
      }
    });
  }

  async function doStashPush() {
    const r = await git.stashPush();
    if (r.success) { toast('Changes stashed', 'success'); await refreshAll(); }
    else toast(r.error || 'Stash failed', 'error');
  }

  async function applyStash(ref: string) {
    const r = await git.stashApply(ref);
    if (r.success) { toast('Stash applied', 'success'); await refreshAll(); }
    else toast(r.error || 'Apply failed', 'error');
  }

  async function dropStash(ref: string) {
    gitOpModal.set({
      title: 'Drop Stash',
      desc: `Drop stash ${ref}? This cannot be undone.`,
      danger: true,
      onConfirm: async () => {
        const r = await git.stashDrop(ref);
        if (r.success) { toast('Stash dropped', 'success'); await refreshAll(); }
        else toast(r.error || 'Drop failed', 'error');
      }
    });
  }

  function addWorktreePrompt() {
    inputModal.set({
      title: 'Add Worktree',
      placeholder: 'Branch name for new worktree…',
      onConfirm: async (branch) => {
        const parentDir = $worktrees[0]?.path ? $worktrees[0].path.split('/').slice(0, -1).join('/') : '';
        const worktreePath = `${parentDir}/${branch}`;
        const r = await git.addWorktree(worktreePath, branch, true);
        if (r.success) { toast(`Worktree added: ${branch}`, 'success'); await refreshAll(); }
        else toast(r.error || 'Failed to add worktree', 'error');
      }
    });
  }

  async function removeWorktreeConfirm(path: string) {
    gitOpModal.set({
      title: 'Remove Worktree',
      desc: `Remove worktree at "${path}"?`,
      danger: false,
      onConfirm: async () => {
        const r = await git.removeWorktree(path);
        if (r.success) { toast('Worktree removed', 'success'); await refreshAll(); }
        else toast(r.error || 'Remove failed', 'error');
      }
    });
  }
</script>

<div class="left-panel" bind:this={panelEl}>
  <div class="resize-handle-left" class:active={resizing} onpointerdown={startResize}></div>

  <div class="panel-header">Local Branches</div>
  <div class="branch-list">
    {#each localBranches as b}
      <div class="branch-item" class:active={b.isCurrent} onclick={() => switchBranch(b)} oncontextmenu={(e) => branchCtx(e, b)}>
        <span class="dot"></span>
        <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{b.name}</span>
        {#if !b.isCurrent}
          <button onclick={(e) => { e.stopPropagation(); compareToCurrent(b); }} title="Compare with current branch" style="background:none;border:none;color:var(--text-dim);cursor:pointer;opacity:0;font-size:10px;padding:0 3px;transition:opacity .1s;font-family:'Outfit',sans-serif" class="branch-compare-btn">
            ⇄
          </button>
        {/if}
      </div>
    {/each}
  </div>

  <div class="panel-header">Remote</div>
  <div class="branch-list">
    {#each remoteBranches as b}
      <div class="branch-item remote" oncontextmenu={(e) => branchCtx(e, b)}>
        <span class="dot"></span>{b.name}
      </div>
    {/each}
  </div>

  <div class="panel-header" style="display:flex;align-items:center;justify-content:space-between;padding-right:8px">
    <span>Tags <span style="opacity:.6;font-size:11px">{$tags.length > 0 ? $tags.length : ''}</span></span>
    <button onclick={createTagAtHead} style="background:none;border:none;color:var(--accent-cyan);cursor:pointer;font-size:12px;font-family:'Outfit',sans-serif;padding:2px 4px;border-radius:4px">+ Tag</button>
  </div>
  <div class="branch-list">
    {#each $tags as t}
      <div class="branch-item" oncontextmenu={(e) => tagCtx(e, t)}>
        <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="var(--accent-orange)" stroke-width="2" style="flex-shrink:0;margin-right:4px"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>
        {t.name}
      </div>
    {/each}
  </div>

  <div class="panel-header" style="display:flex;align-items:center;justify-content:space-between;padding-right:8px">
    <span>Stashes <span style="opacity:.6;font-size:11px">{$stashes.length > 0 ? $stashes.length : ''}</span></span>
    <button onclick={doStashPush} style="background:none;border:none;color:var(--accent-cyan);cursor:pointer;font-size:12px;font-family:'Outfit',sans-serif;padding:2px 4px;border-radius:4px">+ Stash</button>
  </div>
  <div class="branch-list">
    {#each $stashes as s}
      <div class="stash-item">
        <span class="stash-item-label" title={s.message}>{s.message}</span>
        <div class="stash-actions">
          <button class="stash-btn" onclick={() => applyStash(s.ref)}>Apply</button>
          <button class="stash-btn drop" onclick={() => dropStash(s.ref)}>Drop</button>
        </div>
      </div>
    {/each}
  </div>

  {#if $worktrees.length > 1}
    <div class="panel-header" style="display:flex;align-items:center;justify-content:space-between;padding-right:8px">
      <span>Worktrees <span style="opacity:.6;font-size:11px">{$worktrees.length}</span></span>
      <button onclick={addWorktreePrompt} style="background:none;border:none;color:var(--accent-cyan);cursor:pointer;font-size:12px;font-family:'Outfit',sans-serif;padding:2px 4px;border-radius:4px">+ Add</button>
    </div>
    <div class="branch-list">
      {#each $worktrees as wt}
        <div class="worktree-item" title={wt.path}>
          <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="{wt.isMain ? 'var(--accent-green)' : 'var(--accent-cyan)'}" stroke-width="2" style="flex-shrink:0"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>
          <div class="worktree-item-info">
            <div class="worktree-item-branch">{wt.branch}</div>
            <div class="worktree-item-path">{wt.path.split('/').slice(-2).join('/')}</div>
          </div>
          {#if !wt.isMain}
            <div class="worktree-actions">
              <button class="stash-btn drop" onclick={() => removeWorktreeConfirm(wt.path)} title="Remove worktree">✕</button>
            </div>
          {/if}
        </div>
      {/each}
    </div>
  {/if}
</div>
