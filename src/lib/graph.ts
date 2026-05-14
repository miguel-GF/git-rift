export interface LaneInfo {
  lane: number;
  mergeFrom: number[];
  totalLanes: number;
}

export const GRAPH_COLORS = ['#58d4f0','#3fb950','#bc8cff','#f778ba','#d29922','#58a6ff','#f85149'];
export const LANE_W = 16;
export const ROW_H = 36;
export const DOT_R = 4;

export function buildGraph(commits: { hash: string; parents: string[] }[]): LaneInfo[] {
  const activeLanes: (string | null)[] = [];
  const hashToLane = new Map<string, number>();
  const freeLanes: number[] = [];
  const assignments: LaneInfo[] = [];

  for (const c of commits) {
    let myLane = hashToLane.has(c.hash) ? hashToLane.get(c.hash)! : -1;
    if (myLane === -1) {
      myLane = freeLanes.length > 0 ? freeLanes.pop()! : activeLanes.length;
      if (myLane === activeLanes.length) activeLanes.push(null);
    }
    hashToLane.delete(c.hash);

    const mergeFrom: number[] = [];
    if (c.parents.length > 0) {
      activeLanes[myLane] = c.parents[0];
      hashToLane.set(c.parents[0], myLane);
      for (let p = 1; p < c.parents.length; p++) {
        const parentHash = c.parents[p];
        let parentLane = hashToLane.has(parentHash) ? hashToLane.get(parentHash)! : -1;
        if (parentLane === -1) {
          parentLane = freeLanes.length > 0 ? freeLanes.pop()! : activeLanes.length;
          if (parentLane === activeLanes.length) activeLanes.push(null);
          activeLanes[parentLane] = parentHash;
          hashToLane.set(parentHash, parentLane);
        }
        mergeFrom.push(parentLane);
      }
    } else {
      activeLanes[myLane] = null;
      freeLanes.push(myLane);
    }
    assignments.push({
      lane: myLane,
      mergeFrom,
      totalLanes: activeLanes.filter(x => x !== null).length,
    });
  }
  return assignments;
}

export function drawCommitRow(
  canvas: HTMLCanvasElement,
  laneInfo: LaneInfo,
  rowIndex: number,
  totalRows: number,
) {
  const { lane, mergeFrom } = laneInfo;
  const maxLane = Math.max(lane, ...mergeFrom, 0);
  const canvasW = Math.max((maxLane + 1) * LANE_W + 20, 130);

  canvas.width = canvasW * 2;
  canvas.height = ROW_H * 2;
  canvas.style.width = `${canvasW}px`;
  canvas.style.height = `${ROW_H}px`;

  const ctx = canvas.getContext('2d')!;
  ctx.scale(2, 2);

  const cx = lane * LANE_W + 10;
  const cy = ROW_H / 2;
  const color = GRAPH_COLORS[lane % GRAPH_COLORS.length];

  if (rowIndex < totalRows - 1) {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx, ROW_H);
    ctx.stroke();
  }
  if (rowIndex > 0) {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, cy);
    ctx.stroke();
  }

  for (const ml of mergeFrom) {
    const mx = ml * LANE_W + 10;
    ctx.beginPath();
    ctx.strokeStyle = GRAPH_COLORS[ml % GRAPH_COLORS.length];
    ctx.lineWidth = 2;
    ctx.moveTo(cx, cy);
    ctx.bezierCurveTo(cx, cy + 10, mx, cy - 10, mx, ROW_H);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.fillStyle = color + '30';
  ctx.arc(cx, cy, DOT_R + 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.fillStyle = color;
  ctx.arc(cx, cy, DOT_R, 0, Math.PI * 2);
  ctx.fill();
}
