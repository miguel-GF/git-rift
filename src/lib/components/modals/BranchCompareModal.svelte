<script lang="ts">
  import { branchCompareModal, branches } from '$lib/stores';
  import * as git from '$lib/git';
  import type { BranchCompare } from '$lib/git';
  import type { Commit } from '$lib/stores';

  let result   = $state<BranchCompare | null>(null);
  let loading  = $state(false);
  let tab      = $state<'ahead' | 'behind' | 'diff'>('ahead');

  $effect(() => {
    const info = $branchCompareModal;
    if (!info) { result = null; return; }
    loading = true;
    result = null;
    tab = 'ahead';
    git.compareBranches(info.base, info.compare).then(r => { result = r; loading = false; });
  });

  function close() { branchCompareModal.set(null); }

  function formatDate(ts: number) {
    return new Date(ts).toLocaleDateString();
  }
</script>

{#if $branchCompareModal}
  {@const info = $branchCompareModal}
  <div class="modal-overlay" onclick={(e) => { if (e.target === e.currentTarget) close(); }}>
    <div class="modal" style="width:90%;max-width:860px;height:78vh;display:flex;flex-direction:column;padding:0;overflow:hidden">
      <div style="display:flex;align-items:center;justify-content:space-between;padding:16px 20px;border-bottom:1px solid var(--border);flex-shrink:0">
        <div style="display:flex;align-items:center;gap:8px">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="var(--accent-cyan)" stroke-width="2"><line x1="6" y1="3" x2="6" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/></svg>
          <span style="font-weight:600;font-size:14px">Compare Branches</span>
          <span style="font-size:13px;color:var(--accent-green);font-weight:600">{info.base}</span>
          <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="var(--text-dim)" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>
          <span style="font-size:13px;color:var(--accent-cyan);font-weight:600">{info.compare}</span>
        </div>
        <button onclick={close} style="background:none;border:none;color:var(--text-dim);cursor:pointer;font-size:20px;padding:0 2px">✕</button>
      </div>

      <div style="display:flex;border-bottom:1px solid var(--border);flex-shrink:0">
        {#each (['ahead','behind','diff'] as const) as t}
          <button
            onclick={() => tab = t}
            style="flex:1;padding:10px;border:none;background:none;font-family:'Outfit',sans-serif;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.8px;cursor:pointer;border-bottom:2px solid {tab===t ? 'var(--accent-cyan)' : 'transparent'};color:{tab===t ? 'var(--accent-cyan)' : 'var(--text-dim)'};transition:all .15s"
          >
            {t === 'ahead' ? `Ahead (${result?.ahead.length ?? '…'})` : t === 'behind' ? `Behind (${result?.behind.length ?? '…'})` : 'Diff stat'}
          </button>
        {/each}
      </div>

      <div style="flex:1;overflow-y:auto;padding:16px">
        {#if loading}
          <div class="loading"><div class="spinner"></div>Comparing…</div>
        {:else if result}
          {#if tab === 'ahead' || tab === 'behind'}
            {@const list = tab === 'ahead' ? result.ahead : result.behind}
            {#if list.length === 0}
              <div class="loading">No commits</div>
            {:else}
              {#each list as c}
                <div class="compare-commit-item">
                  <span class="compare-commit-hash">{c.shortHash}</span>
                  <span class="compare-commit-msg">{c.message}</span>
                  <span style="font-size:11px;color:var(--text-dim);flex-shrink:0">{c.author}</span>
                  <span style="font-size:11px;color:var(--text-dim);flex-shrink:0">{formatDate(c.timestamp)}</span>
                </div>
              {/each}
            {/if}
          {:else}
            <pre class="compare-stat-text">{result.diffStat || 'No differences'}</pre>
          {/if}
        {/if}
      </div>
    </div>
  </div>
{/if}
