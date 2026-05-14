<script lang="ts">
  import { statsModal } from '$lib/stores';
  import * as git from '$lib/git';
  import type { RepoStats } from '$lib/git';

  let stats   = $state<RepoStats | null>(null);
  let loading = $state(false);

  $effect(() => {
    if ($statsModal) {
      loading = true;
      stats = null;
      git.getRepoStats().then(s => { stats = s; loading = false; });
    }
  });

  function close() { statsModal.set(false); }

  function formatDate(ts: number): string {
    if (!ts) return 'N/A';
    return new Date(ts).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  }

  // SVG activity chart: 90 days
  const CHART_W = 460;
  const CHART_H = 54;

  function buildActivityPath(daily: { date: string; count: number }[]): string {
    if (!daily.length) return '';
    const max = Math.max(...daily.map(d => d.count), 1);
    const points = daily.map((d, i) => {
      const x = (i / (daily.length - 1)) * CHART_W;
      const y = CHART_H - (d.count / max) * CHART_H;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return `M ${points.join(' L ')}`;
  }

  function buildAreaPath(daily: { date: string; count: number }[]): string {
    if (!daily.length) return '';
    const max = Math.max(...daily.map(d => d.count), 1);
    const top = daily.map((d, i) => {
      const x = (i / (daily.length - 1)) * CHART_W;
      const y = CHART_H - (d.count / max) * CHART_H;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const firstX = '0';
    const lastX = CHART_W.toFixed(1);
    return `M ${firstX},${CHART_H} L ${top.join(' L ')} L ${lastX},${CHART_H} Z`;
  }
</script>

{#if $statsModal}
  <div class="modal-overlay" onclick={(e) => { if (e.target === e.currentTarget) close(); }}>
    <div class="modal" style="width:90%;max-width:900px;max-height:85vh;overflow-y:auto;padding:0">
      <div style="display:flex;align-items:center;justify-content:space-between;padding:18px 24px;border-bottom:1px solid var(--border);position:sticky;top:0;background:var(--bg-mid);z-index:1">
        <div style="display:flex;align-items:center;gap:10px">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="var(--accent-cyan)" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
          <span style="font-weight:700;font-size:16px">Repository Insights</span>
        </div>
        <button onclick={close} style="background:none;border:none;color:var(--text-dim);cursor:pointer;font-size:20px;padding:0 2px">✕</button>
      </div>

      {#if loading}
        <div class="loading" style="padding:60px"><div class="spinner"></div>Analyzing repository…</div>
      {:else if stats}
        <div class="stats-grid">
          <!-- Commit count card -->
          <div class="stats-card" style="grid-column:span 2">
            <div class="stats-card-title">
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" style="display:inline;margin-right:4px"><circle cx="12" cy="12" r="4"/><line x1="1.05" y1="12" x2="7" y2="12"/><line x1="17.01" y1="12" x2="22.96" y2="12"/></svg>
              Activity — last 90 days
            </div>
            <div style="display:flex;gap:24px;align-items:flex-end">
              <div>
                <div class="stat-number">{stats.totalCommits.toLocaleString()}</div>
                <div class="stat-label">total commits · since {formatDate(stats.firstCommit)}</div>
              </div>
              <div style="flex:1">
                {#if stats.dailyActivity.length > 1}
                  <svg viewBox="0 0 {CHART_W} {CHART_H}" class="activity-chart" preserveAspectRatio="none">
                    <defs>
                      <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="var(--accent-cyan)" stop-opacity="0.25"/>
                        <stop offset="100%" stop-color="var(--accent-cyan)" stop-opacity="0.02"/>
                      </linearGradient>
                    </defs>
                    <path d={buildAreaPath(stats.dailyActivity)} fill="url(#areaGrad)"/>
                    <path d={buildActivityPath(stats.dailyActivity)} fill="none" stroke="var(--accent-cyan)" stroke-width="1.5"/>
                  </svg>
                {/if}
              </div>
            </div>
          </div>

          <!-- Top authors -->
          <div class="stats-card">
            <div class="stats-card-title">
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" style="display:inline;margin-right:4px"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
              Top Contributors
            </div>
            {#each stats.authorStats.slice(0, 8) as a, ai}
              <div class="author-row">
                <div class="author-name" title="{a.name} <{a.email}>">{a.name}</div>
                <div class="author-bar-wrap">
                  <div class="author-bar" style="width:{(a.count / (stats.authorStats[0]?.count || 1) * 100).toFixed(1)}%"></div>
                </div>
                <div class="author-count">{a.count}</div>
              </div>
            {/each}
          </div>

          <!-- Most changed files -->
          <div class="stats-card">
            <div class="stats-card-title">
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" style="display:inline;margin-right:4px"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
              Most Changed Files
            </div>
            {#each stats.topFiles as f}
              <div class="file-row">
                <svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="var(--text-dim)" stroke-width="2" style="flex-shrink:0"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                <span class="file-row-name" title={f.file}>{f.file.split('/').pop()}</span>
                <span class="file-row-count">{f.changes}×</span>
              </div>
            {/each}
          </div>
        </div>
      {/if}
    </div>
  </div>
{/if}
