<script lang="ts">
  import { commits, selectedCommitHash, activeTab, ctxMenu } from '$lib/stores';
  import { buildGraph } from '$lib/graph';
  import CommitRow from './CommitRow.svelte';
  import * as git from '$lib/git';
  import type { Commit } from '$lib/stores';

  let search = $state('');
  let debouncedSearch = $state('');
  let searchMode = $state<'message' | 'code'>('message');
  let codeResults = $state<Commit[]>([]);
  let codeSearching = $state(false);
  let debounceTimer: ReturnType<typeof setTimeout>;

  $effect(() => {
    const val = search;
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => { debouncedSearch = val; }, 180);
    return () => clearTimeout(debounceTimer);
  });

  $effect(() => {
    if (searchMode === 'code' && debouncedSearch.trim()) {
      codeSearching = true;
      git.searchInCode(debouncedSearch).then(r => { codeResults = r; codeSearching = false; });
    } else {
      codeResults = [];
      codeSearching = false;
    }
  });

  let filtered = $derived.by(() => {
    if (searchMode === 'code') return codeResults;
    if (!debouncedSearch.trim()) return $commits;
    const q = debouncedSearch.toLowerCase();
    return $commits.filter(c =>
      c.message.toLowerCase().includes(q) ||
      c.author.toLowerCase().includes(q) ||
      c.shortHash.startsWith(q)
    );
  });

  function commitCtx(e: MouseEvent, c: Commit) {
    e.preventDefault();
    ctxMenu.set({ x: e.clientX, y: e.clientY, type: 'commit', data: c });
  }

  function selectCommit(c: Commit) {
    selectedCommitHash.set(c.hash);
    activeTab.set('details');
  }
</script>

<div class="center-panel">
  <div style="display:flex;align-items:center;gap:6px;padding:6px 12px;border-bottom:1px solid var(--border);background:var(--bg-mid)">
    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="var(--text-dim)" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
    <input
      type="search"
      bind:value={search}
      placeholder={searchMode === 'message' ? 'Search by message, author or hash…' : 'Search in code (git log -S)…'}
      style="flex:1;height:22px;font-size:12px;padding:0 6px;background:transparent;border:none;color:var(--text-primary);font-family:'Outfit',sans-serif;outline:none"
    >
    {#if codeSearching}
      <div class="spinner" style="width:12px;height:12px;border-width:2px;flex-shrink:0"></div>
    {:else if debouncedSearch}
      <span style="font-size:11px;color:var(--text-dim);background:var(--bg-hover);border:1px solid var(--border);border-radius:10px;padding:1px 8px;white-space:nowrap">
        {filtered.length} result{filtered.length !== 1 ? 's' : ''}
      </span>
    {/if}
    <div style="display:flex;gap:2px;flex-shrink:0;background:var(--bg-hover);border:1px solid var(--border);border-radius:6px;padding:2px">
      <button
        onclick={() => { searchMode = 'message'; search = ''; }}
        title="Search by message/author"
        style="background:{searchMode==='message' ? 'var(--bg-active)' : 'none'};border:none;color:{searchMode==='message' ? 'var(--text-primary)' : 'var(--text-dim)'};padding:3px 7px;border-radius:4px;cursor:pointer;font-size:10px;font-weight:600;font-family:'Outfit',sans-serif;transition:all .1s"
      >MSG</button>
      <button
        onclick={() => { searchMode = 'code'; search = ''; }}
        title="Search in code changes (git log -S)"
        style="background:{searchMode==='code' ? 'var(--bg-active)' : 'none'};border:none;color:{searchMode==='code' ? 'var(--accent-cyan)' : 'var(--text-dim)'};padding:3px 7px;border-radius:4px;cursor:pointer;font-size:10px;font-weight:600;font-family:'Outfit',sans-serif;transition:all .1s"
      >CODE</button>
    </div>
  </div>
  <div class="commit-list-header">
    <span>Graph</span><span>Description</span><span>Author</span><span>Date</span>
  </div>
  <div class="commit-list">
    {#if codeSearching}
      <div class="loading"><div class="spinner"></div>Searching in code…</div>
    {:else if filtered.length === 0}
      <div class="loading">{search ? 'No commits match your search' : 'No commits found'}</div>
    {:else}
      {@const graph = buildGraph(filtered)}
      {#each filtered as c, i (c.hash)}
        <CommitRow
          commit={c}
          laneInfo={graph[i]}
          index={i}
          total={filtered.length}
          selected={$selectedCommitHash === c.hash}
          onSelect={() => selectCommit(c)}
          onCtx={(e) => commitCtx(e, c)}
        />
      {/each}
    {/if}
  </div>
</div>
