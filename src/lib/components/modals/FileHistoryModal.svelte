<script lang="ts">
  import { fileHistoryModal, selectedCommitHash, activeTab } from '$lib/stores';
  import * as git from '$lib/git';
  import type { Commit } from '$lib/stores';

  let commits = $state<Commit[]>([]);
  let loading = $state(false);

  $effect(() => {
    const m = $fileHistoryModal;
    if (!m) { commits = []; return; }
    loading = true;
    commits = [];
    git.getFileLog(m.file).then(c => { commits = c; loading = false; });
  });

  function close() { fileHistoryModal.set(null); }

  function openCommit(c: Commit) {
    selectedCommitHash.set(c.hash);
    activeTab.set('details');
    close();
  }

  function fmt(ts: number) {
    return new Date(ts).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function onKeydown(e: KeyboardEvent) { if (e.key === 'Escape') close(); }
</script>

<svelte:window onkeydown={onKeydown} />

{#if $fileHistoryModal}
  <div class="modal-overlay" onclick={(e) => { if (e.target === e.currentTarget) close(); }}>
    <div class="modal" style="width:620px;max-height:70vh;display:flex;flex-direction:column;padding:0;overflow:hidden">

      <div style="padding:18px 20px 14px;border-bottom:1px solid var(--border);flex-shrink:0">
        <div style="font-size:15px;font-weight:700;margin-bottom:4px">File History</div>
        <div style="font-size:12px;color:var(--text-dim);font-family:'JetBrains Mono',monospace;word-break:break-all">{$fileHistoryModal.file}</div>
      </div>

      <div style="flex:1;overflow-y:auto">
        {#if loading}
          <div class="loading" style="padding:32px"><div class="spinner"></div> Loading history…</div>
        {:else if commits.length === 0}
          <div class="loading" style="padding:32px">No commits found for this file</div>
        {:else}
          {#each commits as c}
            <div
              class="fh-row"
              onclick={() => openCommit(c)}
              title="Open commit details"
            >
              <div class="fh-hash">{c.shortHash}</div>
              <div class="fh-msg">{c.message}</div>
              <div class="fh-meta">
                <span class="fh-author">{c.author}</span>
                <span class="fh-date">{fmt(c.timestamp)}</span>
              </div>
            </div>
          {/each}
        {/if}
      </div>

      <div style="padding:12px 20px;border-top:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;flex-shrink:0">
        <span style="font-size:12px;color:var(--text-dim)">{commits.length} commit{commits.length !== 1 ? 's' : ''}</span>
        <button onclick={close}>Close</button>
      </div>

    </div>
  </div>
{/if}

<style>
  .fh-row {
    display: grid;
    grid-template-columns: 64px 1fr auto;
    align-items: center;
    gap: 12px;
    padding: 10px 20px;
    cursor: pointer;
    border-bottom: 1px solid var(--border);
    transition: background .1s;
  }
  .fh-row:hover { background: var(--bg-hover); }
  .fh-hash { font-family: 'JetBrains Mono', monospace; font-size: 11px; color: var(--accent-cyan); flex-shrink: 0; }
  .fh-msg  { font-size: 13px; color: var(--text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .fh-meta { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; flex-shrink: 0; }
  .fh-author { font-size: 11px; color: var(--text-secondary); }
  .fh-date   { font-size: 11px; color: var(--text-dim); }
</style>
