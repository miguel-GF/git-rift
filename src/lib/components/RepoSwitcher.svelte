<script lang="ts">
  import { currentRepo, currentBranch, cloneModalOpen, openRepoByPath, readRecent } from '$lib/stores';
  import type { RecentRepo } from '$lib/stores';
  import { open as openDialog } from '@tauri-apps/plugin-dialog';

  let show      = $state(false);
  let search    = $state('');
  let recents   = $state<RecentRepo[]>([]);
  let inputEl   = $state<HTMLInputElement | undefined>(undefined);

  $effect(() => {
    if (show) {
      recents = readRecent();
      search  = '';
      setTimeout(() => inputEl?.focus(), 40);
    }
  });

  let filtered = $derived(
    search.trim()
      ? recents.filter(r =>
          r.name.toLowerCase().includes(search.toLowerCase()) ||
          r.path.toLowerCase().includes(search.toLowerCase())
        )
      : recents
  );

  function toggle() { show = !show; }
  function close()  { show = false; }

  async function switchTo(path: string) {
    close();
    if (path === $currentRepo) return;
    await openRepoByPath(path);
  }

  async function pickFolder() {
    close();
    const dir = await openDialog({ directory: true, title: 'Select repository' });
    if (dir && typeof dir === 'string') await openRepoByPath(dir);
  }

  function closeRepo() {
    close();
    currentRepo.set(null);
  }

  function onKeydown(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') { e.preventDefault(); toggle(); }
    if (e.key === 'Escape' && show) close();
  }
</script>

<svelte:window onkeydown={onKeydown} />

<div class="repo-switcher">
  <button class="repo-switcher-btn" class:open={show} onclick={toggle} title="Switch repository (Ctrl+K)">
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2">
      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
    </svg>
    <span>{$currentRepo ? $currentRepo.split('/').pop() : 'Open repository…'}</span>
    <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" style="opacity:.5;transition:transform .15s" style:transform={show ? 'rotate(180deg)' : 'rotate(0deg)'}>
      <polyline points="6 9 12 15 18 9"/>
    </svg>
  </button>

  {#if $currentBranch}
    <div class="branch-badge" style="-webkit-app-region:no-drag">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="6" y1="3" x2="6" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/></svg>
      {$currentBranch}
    </div>
  {/if}

  {#if show}
    <div class="switcher-backdrop" onclick={close}></div>
    <div class="switcher-dropdown">
      <div class="switcher-search">
        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="var(--text-dim)" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <input
          bind:this={inputEl}
          bind:value={search}
          type="text"
          class="switcher-input"
          placeholder="Search repositories… (Ctrl+K)"
        />
      </div>

      <div class="switcher-list">
        {#if filtered.length === 0}
          <div class="switcher-empty">No repositories found</div>
        {:else}
          {#each filtered as r}
            <div
              class="switcher-item"
              class:active={r.path === $currentRepo}
              onclick={() => switchTo(r.path)}
              title={r.path}
            >
              <div class="switcher-item-left">
                <span class="switcher-item-name">{r.name}</span>
                <span class="switcher-item-path">{r.path}</span>
              </div>
              {#if r.branch}
                <span class="switcher-item-branch">
                  <svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2"><line x1="6" y1="3" x2="6" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/></svg>
                  {r.branch}
                </span>
              {/if}
            </div>
          {/each}
        {/if}
      </div>

      <div class="switcher-sep"></div>

      <div class="switcher-action" onclick={pickFolder}>
        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
        Open folder…
      </div>
      <div class="switcher-action" onclick={() => { close(); cloneModalOpen.set(true); }}>
        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
        Clone repository…
      </div>
      {#if $currentRepo}
        <div class="switcher-action danger" onclick={closeRepo}>
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          Close repository
        </div>
      {/if}
    </div>
  {/if}
</div>
