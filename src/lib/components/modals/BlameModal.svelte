<script lang="ts">
  import { blameModal, commits } from '$lib/stores';
  import * as git from '$lib/git';
  import type { BlameLine } from '$lib/git';

  let lines    = $state<BlameLine[]>([]);
  let loading  = $state(false);
  let hoveredHash = $state('');

  // Map hash → hue for color coding authors
  const hashColors = new Map<string, string>();
  function colorForHash(hash: string): string {
    if (!hashColors.has(hash)) {
      let h = 0;
      for (let i = 0; i < 8; i++) h = (h * 31 + hash.charCodeAt(i)) & 0xffff;
      hashColors.set(hash, `hsl(${h % 360},55%,55%)`);
    }
    return hashColors.get(hash)!;
  }

  $effect(() => {
    const info = $blameModal;
    if (!info) { lines = []; hashColors.clear(); return; }
    loading = true;
    lines = [];
    hashColors.clear();
    git.getBlame(info.file, info.ref).then(bl => { lines = bl; loading = false; });
  });

  function close() { blameModal.set(null); }

  function formatDate(ts: number): string {
    if (!ts) return '';
    const d = new Date(ts);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }
</script>

{#if $blameModal}
  <div class="modal-overlay" onclick={(e) => { if (e.target === e.currentTarget) close(); }}>
    <div class="modal" style="width:90%;max-width:1000px;height:80vh;display:flex;flex-direction:column;padding:0;overflow:hidden">
      <div style="display:flex;align-items:center;justify-content:space-between;padding:16px 20px;border-bottom:1px solid var(--border);flex-shrink:0">
        <div style="display:flex;align-items:center;gap:10px">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="var(--accent-purple)" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
          <span style="font-weight:600;font-size:14px">Git Blame</span>
          <span style="font-family:'JetBrains Mono',monospace;font-size:12px;color:var(--accent-cyan);background:var(--bg-hover);padding:2px 8px;border-radius:4px">{$blameModal?.file}</span>
        </div>
        <button onclick={close} style="background:none;border:none;color:var(--text-dim);cursor:pointer;font-size:20px;padding:0 2px">✕</button>
      </div>

      {#if loading}
        <div class="loading" style="flex:1"><div class="spinner"></div>Loading blame…</div>
      {:else if lines.length === 0}
        <div class="loading" style="flex:1">No blame data</div>
      {:else}
        <div class="blame-view">
          {#each lines as line}
            {@const isHovered = hoveredHash === line.hash}
            <div
              class="blame-line"
              style={isHovered ? 'background:var(--bg-hover)' : ''}
              onmouseenter={() => hoveredHash = line.hash}
              onmouseleave={() => hoveredHash = ''}
            >
              <div class="blame-meta" style="border-left:2px solid {colorForHash(line.hash)}">
                <span class="blame-hash" style="color:{colorForHash(line.hash)}">{line.shortHash}</span>
                <span class="blame-author">{line.author}</span>
                <span class="blame-date">{formatDate(line.timestamp)}</span>
              </div>
              <span class="blame-lineno">{line.lineNum}</span>
              <span class="blame-content">{line.content}</span>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  </div>
{/if}
