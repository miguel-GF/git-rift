<script lang="ts">
  import { cloneModalOpen, openRepoByPath, readRecent, removeFromRecent } from '$lib/stores';
  import { pickDirectory } from '$lib/git';

  let recentRepos = $state(readRecent());

  async function openRepo() {
    const dir = await pickDirectory();
    if (!dir) return;
    await openRepoByPath(dir);
  }

  async function openRecent(path: string) {
    const ok = await openRepoByPath(path);
    if (!ok) {
      removeFromRecent(path);
      recentRepos = readRecent();
    }
  }

  function formatDate(ts: number): string {
    const diff = Date.now() - ts;
    const m = Math.floor(diff / 60000);
    const h = Math.floor(diff / 3600000);
    const d = Math.floor(diff / 86400000);
    if (m < 1) return 'just now';
    if (m < 60) return `${m}m ago`;
    if (h < 24) return `${h}h ago`;
    if (d < 7) return `${d}d ago`;
    return new Date(ts).toLocaleDateString();
  }
</script>

<div class="welcome">
  <div class="welcome-logo">
    <svg viewBox="0 0 44 44" width="52" height="52" xmlns="http://www.w3.org/2000/svg" style="display:block;margin:0 auto 4px">
      <line x1="22" y1="38" x2="22" y2="24" stroke="#58d4f0" stroke-width="3.5" stroke-linecap="round"/>
      <line x1="22" y1="24" x2="8"  y2="8"  stroke="#58d4f0" stroke-width="3.5" stroke-linecap="round"/>
      <line x1="22" y1="24" x2="36" y2="8"  stroke="#bc8cff" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="22" cy="24" r="3.5" fill="#58d4f0"/>
      <circle cx="8"  cy="8"  r="2.5" fill="#58d4f0" opacity=".7"/>
      <circle cx="36" cy="8"  r="2.5" fill="#bc8cff" opacity=".7"/>
      <circle cx="22" cy="38" r="2.5" fill="#58d4f0" opacity=".5"/>
    </svg>
    GitRift
  </div>
  <div class="welcome-sub">Fast, visual Git client</div>
  <div class="welcome-actions">
    <button class="welcome-btn" onclick={openRepo}>Open Repository</button>
    <button class="welcome-btn-secondary" onclick={() => cloneModalOpen.set(true)}>Clone Repository</button>
  </div>
  <div class="recent-section">
    <div class="recent-header">Recent</div>
    {#if recentRepos.length === 0}
      <div class="recent-empty">No recent repositories</div>
    {:else}
      {#each recentRepos as repo}
        <button class="recent-item" onclick={() => openRecent(repo.path)}>
          <svg class="recent-item-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
          </svg>
          <div class="recent-item-info">
            <div class="recent-item-name">{repo.name}</div>
            <div class="recent-item-path">{repo.path}</div>
          </div>
          <div class="recent-item-time">{formatDate(repo.lastOpened)}</div>
        </button>
      {/each}
    {/if}
  </div>
</div>
