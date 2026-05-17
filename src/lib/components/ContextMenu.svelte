<script lang="ts">
  import { ctxMenu, gitOpModal, inputModal, branchCompareModal, currentBranch, toast, refreshAll } from '$lib/stores';
  import * as git from '$lib/git';
  import type { Commit, Branch, Tag } from '$lib/stores';

  let running = $state(false);

  function hide() { if (!running) ctxMenu.set(null); }

  function confirmOp(title: string, desc: string, danger: boolean, fn: () => Promise<void>) {
    hide();
    gitOpModal.set({ title, desc, danger, onConfirm: fn });
  }

  async function run(fn: () => Promise<{ success: boolean; error?: string }>, successMsg: string) {
    running = true;
    const r = await fn();
    running = false;
    ctxMenu.set(null);
    if (r.success) { toast(successMsg, 'success'); }
    else { toast(r.error?.split('\n')[0] || 'Operation failed', 'error'); }
    await refreshAll();
  }

  function isCommit(data: any): data is Commit { return 'shortHash' in data; }
  function isBranch(data: any): data is Branch { return 'isCurrent' in data && !('shortHash' in data); }
  function isTag(data: any): data is Tag       { return 'name' in data && !('isCurrent' in data) && !('shortHash' in data); }

  // Cerrar con Escape
  function onKeydown(e: KeyboardEvent) { if (e.key === 'Escape') hide(); }

  // Posicionar el menú para que no se salga de pantalla
  let menuEl: HTMLElement;
  $effect(() => {
    if ($ctxMenu && menuEl) {
      const rect = menuEl.getBoundingClientRect();
      let x = $ctxMenu.x, y = $ctxMenu.y;
      if (x + rect.width > window.innerWidth)  x = window.innerWidth - rect.width - 8;
      if (y + rect.height > window.innerHeight) y = window.innerHeight - rect.height - 8;
      menuEl.style.left = x + 'px';
      menuEl.style.top  = y + 'px';
    }
  });
</script>

<svelte:window onkeydown={onKeydown} />

{#if $ctxMenu}
  <div style="position:fixed;inset:0;z-index:1000" onclick={hide} oncontextmenu={(e) => { e.preventDefault(); hide(); }}></div>
  <div class="ctx-menu" bind:this={menuEl} style="left:{$ctxMenu.x}px;top:{$ctxMenu.y}px">

    {#if running}
      <div class="ctx-item" style="color:var(--text-secondary);cursor:default;justify-content:center">
        <div class="spinner" style="width:12px;height:12px;border-width:2px"></div>
        Running…
      </div>

    {:else if isCommit($ctxMenu.data)}
      {@const c = $ctxMenu.data}
      <div class="ctx-item" onclick={() => run(() => git.cherryPick(c.hash), 'Cherry-pick applied')}>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22V12"/><path d="M8 6a4 4 0 0 1 8 0"/><path d="M5 17a7 7 0 0 1 14 0"/></svg>
        Cherry-pick
      </div>
      <div class="ctx-item" onclick={() => run(() => git.revert(c.hash), 'Commit reverted')}>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>
        Revert commit
      </div>
      <div class="ctx-sep"></div>
      <div class="ctx-item" onclick={() => confirmOp('Reset — Soft', `Reset to ${c.shortHash}? Staged changes kept.`, false, async () => { const r = await git.reset(c.hash, 'soft'); if (r.success) await refreshAll(); })}>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-4.95"/></svg>
        Reset — soft (keep staged)
      </div>
      <div class="ctx-item" onclick={() => confirmOp('Reset — Mixed', `Reset to ${c.shortHash}? Files kept, unstaged.`, false, async () => { const r = await git.reset(c.hash, 'mixed'); if (r.success) await refreshAll(); })}>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-4.95"/></svg>
        Reset — mixed (keep files)
      </div>
      <div class="ctx-item danger" onclick={() => confirmOp('Reset — Hard', `Reset to ${c.shortHash}? ALL changes discarded permanently.`, true, async () => { const r = await git.reset(c.hash, 'hard'); if (r.success) await refreshAll(); })}>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-4.95"/></svg>
        Reset — hard (discard all)
      </div>
      <div class="ctx-sep"></div>
      <div class="ctx-item" onclick={() => { hide(); inputModal.set({ title: 'Create Tag', placeholder: 'Tag name…', onConfirm: async (name) => { const r = await git.createTag(name, c.hash); if (r.success) { toast(`Tag "${name}" created`, 'success'); await refreshAll(); } else toast(r.error || 'Failed', 'error'); } }); }}>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>
        Create tag here
      </div>

    {:else if isBranch($ctxMenu.data)}
      {@const b = $ctxMenu.data}
      <div class="ctx-item" onclick={() => run(() => git.checkout(b.name), `Switched to ${b.name}`)}>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
        Checkout
      </div>
      {#if !b.isCurrent}
        <div class="ctx-item" onclick={() => { hide(); branchCompareModal.set({ base: $currentBranch, compare: b.name }); }}>
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><line x1="6" y1="3" x2="6" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/></svg>
          Compare with current
        </div>
      {/if}
      <div class="ctx-sep"></div>
      <div class="ctx-item" onclick={() => run(() => git.merge(b.name), `Merged ${b.name}`)}>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><line x1="6" y1="3" x2="6" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/></svg>
        Merge into current branch
      </div>
      <div class="ctx-item" onclick={() => run(() => git.mergeFf(b.name), `Fast-forward merged ${b.name}`)}>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polyline points="13 17 18 12 13 7"/><polyline points="6 17 11 12 6 7"/></svg>
        Fast-forward only
      </div>
      <div class="ctx-item" onclick={() => run(() => git.rebase(b.name), `Rebased onto ${b.name}`)}>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>
        Rebase current onto this
      </div>
      <div class="ctx-sep"></div>
      <div class="ctx-item" onclick={() => { hide(); inputModal.set({ title: 'Rename Branch', placeholder: 'New name…', initialValue: b.name, onConfirm: async (newName) => { const r = await git.renameBranch(b.name, newName); if (r.success) { toast(`Renamed to "${newName}"`, 'success'); await refreshAll(); } else toast(r.error || 'Failed', 'error'); } }); }}>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        Rename branch
      </div>
      <div class="ctx-item danger" onclick={() => confirmOp('Delete Branch', `Delete branch "${b.name}"?`, true, async () => { const r = await git.deleteBranch(b.name); if (r.success) await refreshAll(); })}>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
        Delete branch
      </div>

    {:else if isTag($ctxMenu.data)}
      {@const t = $ctxMenu.data as Tag}
      <div class="ctx-item" onclick={() => run(() => git.pushTag(t.name), `Tag "${t.name}" pushed`)}>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 19V5M5 12l7-7 7 7"/></svg>
        Push tag
      </div>
      <div class="ctx-sep"></div>
      <div class="ctx-item danger" onclick={() => confirmOp('Delete Tag', `Delete tag "${t.name}"?`, true, async () => { const r = await git.deleteTag(t.name); if (r.success) await refreshAll(); })}>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
        Delete tag
      </div>
    {/if}
  </div>
{/if}
