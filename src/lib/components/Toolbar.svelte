<script lang="ts">
  import { currentRepo, branchModalOpen, credentialModal, repoOperation, theme, gitignoreModal, statsModal, sshKeyModal, remoteAhead, toast, refreshAll, AUTH_ERROR } from '$lib/stores';
  import * as git from '$lib/git';
  import RepoSwitcher from './RepoSwitcher.svelte';

  let pulling     = $state(false);
  let pushing     = $state(false);
  let fetching    = $state(false);
  let opBusy      = $state(false);
  let pullMenuOpen = $state(false);

  const OP_LABELS: Record<string, string> = {
    'cherry-pick': 'Cherry-pick in progress',
    'revert':      'Revert in progress',
    'merge':       'Merge in progress',
    'rebase':      'Rebase in progress',
  };

  async function doPull(rebase = false) {
    pulling = true;
    pullMenuOpen = false;
    const r = rebase ? await git.pullRebase() : await git.pull();
    pulling = false;
    if (!r.success) {
      if (AUTH_ERROR.test(r.error || '')) { credentialModal.set({ pendingOp: () => doPull(rebase) }); return; }
      toast(r.error?.split('\n')[0] || 'Pull failed', 'error');
    } else {
      remoteAhead.set(0);
      toast(rebase ? 'Pull (rebase) complete' : 'Pull complete', 'success');
      await refreshAll();
    }
  }

  async function doPush() {
    pushing = true;
    const r = await git.push();
    pushing = false;
    if (!r.success) {
      if (AUTH_ERROR.test(r.error || '')) { credentialModal.set({ pendingOp: doPush }); return; }
      toast(r.error?.split('\n')[0] || 'Push failed', 'error');
    } else {
      toast('Push complete', 'success');
      await refreshAll();
    }
  }

  async function doFetch() {
    fetching = true;
    const r = await git.fetch();
    fetching = false;
    if (!r.success) {
      if (AUTH_ERROR.test(r.error || '')) { credentialModal.set({ pendingOp: doFetch }); return; }
      toast(r.error?.split('\n')[0] || 'Fetch failed', 'error');
    } else {
      toast('Fetch complete', 'success');
      await refreshAll();
    }
  }

  async function continueOp() {
    opBusy = true;
    const r = await git.continueOperation($repoOperation);
    opBusy = false;
    if (r.success) { toast('Operation continued successfully', 'success'); }
    else { toast(r.error?.split('\n')[0] || 'Resolve all conflicts first, then try again', 'error'); }
    await refreshAll();
  }

  async function abortOp() {
    opBusy = true;
    const r = await git.abortOperation($repoOperation);
    opBusy = false;
    if (r.success) { toast('Operation aborted', 'success'); }
    else { toast(r.error?.split('\n')[0] || 'Abort failed', 'error'); }
    await refreshAll();
  }
</script>

{#if $repoOperation}
  <div style="background:rgba(210,153,34,.12);border-bottom:1px solid rgba(210,153,34,.4);padding:6px 16px;display:flex;align-items:center;gap:12px;font-size:13px;color:var(--accent-orange)">
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
    <span style="flex:1">{OP_LABELS[$repoOperation] ?? 'Operation in progress'} — resolve conflicts in the files below, then continue or abort.</span>
    <button onclick={continueOp} disabled={opBusy} style="background:var(--accent-green);border:none;border-radius:5px;padding:4px 12px;color:#000;font-size:12px;font-weight:600;cursor:pointer;font-family:'Outfit',sans-serif">
      {opBusy ? 'Working…' : 'Continue'}
    </button>
    <button onclick={abortOp} disabled={opBusy} style="background:var(--accent-red);border:none;border-radius:5px;padding:4px 12px;color:#fff;font-size:12px;font-weight:600;cursor:pointer;font-family:'Outfit',sans-serif">
      {opBusy ? 'Working…' : 'Abort'}
    </button>
  </div>
{/if}

<div class="toolbar">
  <div class="toolbar-group">
    {#if $currentRepo}
      <div class="pull-split" style="position:relative">
        <button class="toolbar-btn pull-split-main" onclick={() => doPull(false)} disabled={pulling}>
          {#if pulling}
            <div class="spinner" style="width:14px;height:14px;border-width:2px;margin:0"></div>
          {:else}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12l7 7 7-7"/></svg>
          {/if}
          Pull
          {#if $remoteAhead > 0}
            <span class="remote-ahead-badge">{$remoteAhead}</span>
          {/if}
        </button>
        <button class="toolbar-btn pull-split-arrow" onclick={() => pullMenuOpen = !pullMenuOpen} disabled={pulling} title="Pull options">
          <svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg>
        </button>
        {#if pullMenuOpen}
          <div style="position:fixed;inset:0;z-index:400" onclick={() => pullMenuOpen = false}></div>
          <div class="pull-menu">
            <div class="pull-menu-item" onclick={() => doPull(false)}>
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12l7 7 7-7"/></svg>
              Pull (merge)
            </div>
            <div class="pull-menu-item" onclick={() => doPull(true)}>
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>
              Pull with rebase
            </div>
          </div>
        {/if}
      </div>
      <button class="toolbar-btn" onclick={doPush} disabled={pushing}>
        {#if pushing}
          <div class="spinner" style="width:14px;height:14px;border-width:2px;margin:0"></div>
        {:else}
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 19V5M5 12l7-7 7 7"/></svg>
        {/if}
        Push
      </button>
      <button class="toolbar-btn" onclick={doFetch} disabled={fetching}>
        {#if fetching}
          <div class="spinner" style="width:14px;height:14px;border-width:2px;margin:0"></div>
        {:else}
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 4v6h6"/><path d="M23 20v-6h-6"/><path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 0 1 3.51 15"/></svg>
        {/if}
        Fetch
      </button>
      <button class="toolbar-btn" onclick={() => credentialModal.set({})}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/></svg>
        Credentials
      </button>
      <div class="toolbar-separator"></div>
      <button class="toolbar-btn" onclick={() => branchModalOpen.set(true)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M6 9v12"/><path d="M6 21h6a3 3 0 0 0 3-3v-3"/></svg>
        Branch
      </button>
      <button class="toolbar-btn" title=".gitignore editor" onclick={() => gitignoreModal.set(true)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
      </button>
      <button class="toolbar-btn" title="Repository insights" onclick={() => statsModal.set(true)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
      </button>
      <button class="toolbar-btn" onclick={refreshAll} title="Refresh">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 4v6h6"/><path d="M23 20v-6h-6"/><path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 0 1 3.51 15"/></svg>
      </button>
    {/if}
  </div>

  <RepoSwitcher />

  <div style="display:flex;gap:6px;align-items:center;margin-left:8px;-webkit-app-region:no-drag">
    <button class="toolbar-btn" title="SSH Keys" onclick={() => sshKeyModal.set(true)} style="padding:6px 8px">
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/></svg>
    </button>
    <button
      class="toolbar-btn"
      title="Toggle {$theme === 'dark' ? 'light' : 'dark'} theme"
      onclick={() => theme.update(t => t === 'dark' ? 'light' : 'dark')}
      style="padding:6px 8px"
    >
      {#if $theme === 'dark'}
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>
      {:else}
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
      {/if}
    </button>
  </div>
</div>
