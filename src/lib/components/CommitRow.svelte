<script lang="ts">
  import { onMount } from 'svelte';
  import { drawCommitRow, LANE_W } from '$lib/graph';
  import type { LaneInfo } from '$lib/graph';

  let { commit, laneInfo, index, total, selected, onSelect, onCtx }: {
    commit: { hash: string; message: string; author: string; timestamp: number; refs: string };
    laneInfo: LaneInfo;
    index: number;
    total: number;
    selected: boolean;
    onSelect: () => void;
    onCtx: (e: MouseEvent) => void;
  } = $props();

  let canvas: HTMLCanvasElement;
  const maxLane = $derived(Math.max(laneInfo.lane, ...laneInfo.mergeFrom, 0));
  const canvasW = $derived(Math.max((maxLane + 1) * LANE_W + 20, 130));

  onMount(() => { drawCommitRow(canvas, laneInfo, index, total); });
  $effect(() => { if (canvas) drawCommitRow(canvas, laneInfo, index, total); });

  function formatDate(ts: number): string {
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function escHtml(s: string): string {
    return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  function renderRefs(refs: string): string {
    if (!refs) return '';
    let html = '<span class="commit-refs">';
    for (const ref of refs.split(',').map(r => r.trim()).filter(Boolean)) {
      if (ref === 'HEAD') html += `<span class="ref-tag ref-head">HEAD</span>`;
      else if (ref.startsWith('tag:')) html += `<span class="ref-tag ref-tag-label">${escHtml(ref.replace('tag: ',''))}</span>`;
      else if (ref.includes('origin/') || ref.includes('remote')) html += `<span class="ref-tag ref-remote">${escHtml(ref)}</span>`;
      else html += `<span class="ref-tag ref-branch">${escHtml(ref.replace('HEAD -> ',''))}</span>`;
    }
    return html + '</span>';
  }
</script>

<div
  class="commit-row"
  class:selected
  onclick={onSelect}
  oncontextmenu={onCtx}
>
  <div class="commit-graph">
    <canvas bind:this={canvas} width={canvasW * 2} height={72} style="width:{canvasW}px;height:36px"></canvas>
  </div>
  <div class="commit-message">
    {@html renderRefs(commit.refs)}{commit.message}
  </div>
  <div class="commit-author">{commit.author}</div>
  <div class="commit-date">{formatDate(commit.timestamp)}</div>
</div>
