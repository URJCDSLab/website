export interface DataPoint {
  nx: number;
  ny: number;
  cluster: "cerulean" | "neutral" | "support";
  phase: number;
  amp: number;
  radius: number;
  /** Persistent displacement from ambient position (CSS px). */
  ox: number;
  oy: number;
  /** Smooth hover repulsion offset (CSS px). */
  hx: number;
  hy: number;
  /** Dynamic velocity for flick inertia, collisions, and field drag (CSS px/s). */
  vx: number;
  vy: number;
}

export interface PointerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  active: boolean;
  mode: "idle" | "node" | "field";
  pointerId: number | null;
  draggedIndex: number;
  hoveredIndex: number;
  grabOffsetX: number;
  grabOffsetY: number;
  lastMoveTime: number;
  resetting: boolean;
}

interface ResolvedPoint extends DataPoint {
  index: number;
  baseX: number;
  baseY: number;
  x: number;
  y: number;
}

interface BoundaryInfluence {
  xNorm: number;
  deltaYNorm: number;
  weight: number;
}

export const EDGE_PAD = 14;
export const TOP_EDGE_PAD = 18;
const HOVER_RADIUS = 130;
const HOVER_MAX_PUSH = 9.5;
const COLLISION_RADIUS = 50;
const MIN_SEPARATION = 16;

export function createInitialPointerState(): PointerState {
  return {
    x: -1000,
    y: -1000,
    vx: 0,
    vy: 0,
    active: false,
    mode: "idle",
    pointerId: null,
    draggedIndex: -1,
    hoveredIndex: -1,
    grabOffsetX: 0,
    grabOffsetY: 0,
    lastMoveTime: 0,
    resetting: false,
  };
}

export function createStructuredPoints(): DataPoint[] {
  const points: DataPoint[] = [];
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 26; i++) {
    points.push({
      nx: 0.56 + rand() * 0.4,
      ny: 0.12 + rand() * 0.44,
      cluster: "cerulean",
      phase: rand() * Math.PI * 2,
      amp: 2.5 + rand() * 3.5,
      radius: 2 + rand() * 1.4,
      ox: 0,
      oy: 0,
      hx: 0,
      hy: 0,
      vx: 0,
      vy: 0,
    });
  }

  for (let i = 0; i < 24; i++) {
    points.push({
      nx: 0.46 + rand() * 0.5,
      ny: 0.58 + rand() * 0.34,
      cluster: "neutral",
      phase: rand() * Math.PI * 2,
      amp: 2 + rand() * 3,
      radius: 1.8 + rand() * 1.2,
      ox: 0,
      oy: 0,
      hx: 0,
      hy: 0,
      vx: 0,
      vy: 0,
    });
  }

  const supportAnchors: Array<[number, number]> = [
    [0.53, 0.62],
    [0.64, 0.53],
    [0.75, 0.48],
    [0.86, 0.39],
    [0.93, 0.31],
  ];
  supportAnchors.forEach(([nx, ny], idx) => {
    points.push({
      nx,
      ny,
      cluster: "support",
      phase: idx * 1.15,
      amp: 2.2,
      radius: 3.2,
      ox: 0,
      oy: 0,
      hx: 0,
      hy: 0,
      vx: 0,
      vy: 0,
    });
  });

  return points;
}

export function clampToCanvas(
  x: number,
  y: number,
  width: number,
  height: number,
  minY = TOP_EDGE_PAD
): { x: number; y: number } {
  const maxX = Math.max(EDGE_PAD, width - EDGE_PAD);
  const maxY = Math.max(minY, height - EDGE_PAD);
  const effectiveMinY = Math.min(minY, maxY);
  return {
    x: Math.max(EDGE_PAD, Math.min(x, maxX)),
    y: Math.max(effectiveMinY, Math.min(y, maxY)),
  };
}

function baseBoundaryY(xNorm: number, t: number, compact: boolean): number {
  const base = compact ? 0.92 - xNorm * 0.18 : 0.88 - xNorm * 0.62;
  const ampScale = compact ? 0.5 : 1;
  const wave =
    (Math.sin(xNorm * 4.8 + t * 0.35) * 0.045 +
      Math.cos(xNorm * 2.4 - t * 0.22) * 0.025) *
    ampScale;
  return base + wave;
}

function warpedBoundaryY(
  xNorm: number,
  t: number,
  compact: boolean,
  influences: BoundaryInfluence[]
): number {
  const base = baseBoundaryY(xNorm, t, compact);
  if (influences.length === 0) return base;

  const sigma = compact ? 0.3 : 0.26;
  const twoSigmaSq = 2 * sigma * sigma;
  let weightedSum = 0;
  let weightTotal = 0;

  for (const inf of influences) {
    const diff = xNorm - inf.xNorm;
    const k = Math.exp(-(diff * diff) / twoSigmaSq) * inf.weight;
    weightedSum += k * inf.deltaYNorm;
    weightTotal += k;
  }

  if (weightTotal <= 1e-4) return base;
  const rawWarp = weightedSum / Math.max(1.15, weightTotal);
  const maxWarp = compact ? 0.055 : 0.09;
  return base + maxWarp * Math.tanh((rawWarp * 0.72) / maxWarp);
}

function getBasePosition(
  pt: DataPoint,
  width: number,
  height: number,
  t: number,
  isCompact: boolean
): { x: number; y: number } {
  if (pt.cluster === "support") {
    const anchorX = isCompact ? 0.14 + (pt.nx - 0.53) * 1.9 : pt.nx;
    return {
      x: anchorX * width,
      y: baseBoundaryY(anchorX, t, isCompact) * height,
    };
  }

  const shiftX = isCompact ? 0.06 + (pt.nx - 0.45) * 1.75 : pt.nx;
  const shiftY = isCompact ? 0.72 + pt.ny * 0.24 : pt.ny;
  return {
    x: shiftX * width + Math.cos(t * 0.55 + pt.phase) * pt.amp,
    y: shiftY * height + Math.sin(t * 0.48 + pt.phase) * pt.amp,
  };
}

export function getPointPosition(
  pt: DataPoint,
  width: number,
  height: number,
  t: number
): { x: number; y: number } {
  const base = getBasePosition(pt, width, height, t, width < 768);
  return {
    x: base.x + pt.ox + pt.hx,
    y: base.y + pt.oy + pt.hy,
  };
}

export function findClosestPoint(
  points: DataPoint[],
  x: number,
  y: number,
  width: number,
  height: number,
  t: number,
  hitRadius: number
): number {
  const isCompact = width < 768;
  let bestIdx = -1;
  let bestDist = Infinity;

  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    const base = getBasePosition(pt, width, height, t, isCompact);
    const px = base.x + pt.ox + pt.hx;
    const py = base.y + pt.oy + pt.hy;
    const dist = Math.hypot(x - px, y - py);
    const effectiveRadius = pt.cluster === "support" ? hitRadius + 4 : hitRadius;
    if (dist <= effectiveRadius && dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }

  return bestIdx;
}

export function rescalePointsOnResize(
  points: DataPoint[],
  prevWidth: number,
  prevHeight: number,
  width: number,
  height: number,
  t: number,
  minY = TOP_EDGE_PAD
): void {
  if (prevWidth <= 0 || prevHeight <= 0) return;
  const sx = width / prevWidth;
  const sy = height / prevHeight;
  const isCompact = width < 768;

  for (const pt of points) {
    pt.ox *= sx;
    pt.oy *= sy;
    const base = getBasePosition(pt, width, height, t, isCompact);
    const clamped = clampToCanvas(base.x + pt.ox, base.y + pt.oy, width, height, minY);
    pt.ox = clamped.x - base.x;
    pt.oy = clamped.y - base.y;
  }
}

export function stepSeparabilityPhysics(
  points: DataPoint[],
  width: number,
  height: number,
  t: number,
  dt: number,
  pointer: PointerState,
  now: number,
  minY = TOP_EDGE_PAD
): void {
  const isCompact = width < 768;
  const fieldRadius = isCompact ? 130 : 165;
  const maxX = Math.max(EDGE_PAD, width - EDGE_PAD);
  const maxY = Math.max(minY, height - EDGE_PAD);
  const effectiveMinY = Math.min(minY, maxY);

  // Decay stale pointer velocity when the user pauses mid-drag
  if (now - pointer.lastMoveTime > 40) {
    const decay = Math.exp(-18 * dt);
    pointer.vx *= decay;
    pointer.vy *= decay;
    if (Math.hypot(pointer.vx, pointer.vy) < 4) {
      pointer.vx = 0;
      pointer.vy = 0;
    }
  }

  if (pointer.resetting) {
    const springDecay = Math.exp(-7.5 * dt);
    let maxResidual = 0;
    for (const pt of points) {
      pt.ox *= springDecay;
      pt.oy *= springDecay;
      pt.vx *= springDecay;
      pt.vy *= springDecay;
      maxResidual = Math.max(
        maxResidual,
        Math.abs(pt.ox) + Math.abs(pt.oy) + Math.abs(pt.vx) * 0.05 + Math.abs(pt.vy) * 0.05
      );
    }
    if (maxResidual < 0.35) {
      for (const pt of points) {
        pt.ox = 0;
        pt.oy = 0;
        pt.vx = 0;
        pt.vy = 0;
      }
      pointer.resetting = false;
    }
  }

  let dragX = 0;
  let dragY = 0;
  const hasDraggedNode =
    pointer.mode === "node" &&
    pointer.draggedIndex >= 0 &&
    pointer.draggedIndex < points.length;

  if (hasDraggedNode) {
    const draggedPt = points[pointer.draggedIndex];
    const base = getBasePosition(draggedPt, width, height, t, isCompact);
    const target = clampToCanvas(
      pointer.x + pointer.grabOffsetX,
      pointer.y + pointer.grabOffsetY,
      width,
      height,
      effectiveMinY
    );
    draggedPt.ox = target.x - base.x;
    draggedPt.oy = target.y - base.y;
    draggedPt.hx = 0;
    draggedPt.hy = 0;
    draggedPt.vx = 0;
    draggedPt.vy = 0;
    dragX = target.x;
    dragY = target.y;
  }

  const hoverLerp = 1 - Math.exp(-14 * dt);
  const damping = Math.exp(-3.6 * dt);

  for (let i = 0; i < points.length; i++) {
    if (hasDraggedNode && i === pointer.draggedIndex) continue;

    const pt = points[i];
    const base = getBasePosition(pt, width, height, t, isCompact);
    const curX = base.x + pt.ox;
    const curY = base.y + pt.oy;

    // 1. Dynamic field drag while holding the button on empty space
    if (pointer.mode === "field") {
      const dx = pointer.x - curX;
      const dy = pointer.y - curY;
      const dist = Math.hypot(dx, dy);
      if (dist < fieldRadius) {
        const w = Math.pow(1 - dist / fieldRadius, 1.35);
        const dragBlend = 1 - Math.exp(-15 * w * dt);
        pt.vx += (pointer.vx * (0.45 + 0.55 * w) - pt.vx) * dragBlend;
        pt.vy += (pointer.vy * (0.45 + 0.55 * w) - pt.vy) * dragBlend;

        if (dist > 38) {
          const pull = w * 240 * dt;
          pt.vx += (dx / dist) * pull;
          pt.vy += (dy / dist) * pull;
        } else if (dist > 0.001 && dist < 26) {
          const repel = ((26 - dist) / 26) * 290 * dt;
          pt.vx -= (dx / dist) * repel;
          pt.vy -= (dy / dist) * repel;
        }
      }
    }

    // 2. Gentle physical bump from the actively dragged node
    if (hasDraggedNode) {
      const dx = curX - dragX;
      const dy = curY - dragY;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.001 && dist < COLLISION_RADIUS) {
        const overlap = (COLLISION_RADIUS - dist) / COLLISION_RADIUS;
        pt.vx += ((dx / dist) * 340 + pointer.vx * 0.14) * overlap * dt;
        pt.vy += ((dy / dist) * 340 + pointer.vy * 0.14) * overlap * dt;
      }
    }

    // 3. Integrate momentum & bounce softly off viewport bounds (respecting navbar top limit)
    if (pt.vx !== 0 || pt.vy !== 0) {
      pt.ox += pt.vx * dt;
      pt.oy += pt.vy * dt;
      pt.vx *= damping;
      pt.vy *= damping;

      if (Math.hypot(pt.vx, pt.vy) < 1.5) {
        pt.vx = 0;
        pt.vy = 0;
      }
    }

    // Always enforce top navbar clearance and canvas bounds for displaced points
    if (pt.ox !== 0 || pt.oy !== 0 || pt.vx !== 0 || pt.vy !== 0) {
      const nextX = base.x + pt.ox;
      const nextY = base.y + pt.oy;

      if (nextX < EDGE_PAD) {
        pt.ox = EDGE_PAD - base.x;
        pt.vx = Math.abs(pt.vx) * 0.55;
      } else if (nextX > maxX) {
        pt.ox = maxX - base.x;
        pt.vx = -Math.abs(pt.vx) * 0.55;
      }

      if (nextY < effectiveMinY) {
        pt.oy = effectiveMinY - base.y;
        pt.vy = Math.abs(pt.vy) * 0.55;
      } else if (nextY > maxY) {
        pt.oy = maxY - base.y;
        pt.vy = -Math.abs(pt.vy) * 0.55;
      }
    }

    // 4. Passive hover repulsion (existing reaction without clicking)
    // Skip pushing the directly targeted ball so it never flees when aiming to grab it
    let targetHx = 0;
    let targetHy = 0;
    if (pointer.active && pointer.mode === "idle" && pointer.hoveredIndex !== i) {
      const dx = base.x + pt.ox - pointer.x;
      const dy = base.y + pt.oy - pointer.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0 && dist < HOVER_RADIUS) {
        const push = ((HOVER_RADIUS - dist) / HOVER_RADIUS) * HOVER_MAX_PUSH;
        targetHx = (dx / dist) * push;
        targetHy = (dy / dist) * push;
        // Never push a ball up behind the navbar
        if (base.y + pt.oy + targetHy < effectiveMinY) {
          targetHy = Math.max(0, effectiveMinY - (base.y + pt.oy));
        }
      }
    }
    pt.hx += (targetHx - pt.hx) * hoverLerp;
    pt.hy += (targetHy - pt.hy) * hoverLerp;
    if (Math.abs(pt.hx) < 0.02) pt.hx = 0;
    if (Math.abs(pt.hy) < 0.02) pt.hy = 0;
  }

  // 5. Soft separation between moving or displaced balls so clusters never collapse
  for (let i = 0; i < points.length; i++) {
    if (hasDraggedNode && i === pointer.draggedIndex) continue;
    const a = points[i];
    const aActive = Math.abs(a.ox) > 0.5 || Math.abs(a.oy) > 0.5 || a.vx !== 0 || a.vy !== 0;
    if (!aActive) continue;

    const baseA = getBasePosition(a, width, height, t, isCompact);
    const ax = baseA.x + a.ox;
    const ay = baseA.y + a.oy;

    for (let j = i + 1; j < points.length; j++) {
      if (hasDraggedNode && j === pointer.draggedIndex) continue;
      const b = points[j];
      const baseB = getBasePosition(b, width, height, t, isCompact);
      const dx = baseB.x + b.ox - ax;
      const dy = baseB.y + b.oy - ay;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.001 && dist < MIN_SEPARATION) {
        const force = ((MIN_SEPARATION - dist) / MIN_SEPARATION) * 140 * dt;
        const nx = dx / dist;
        const ny = dy / dist;
        a.vx -= nx * force;
        a.vy -= ny * force;
        b.vx += nx * force;
        b.vy += ny * force;
      }
    }
  }
}

export function drawSeparabilityField(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  points: DataPoint[],
  t: number,
  isDark: boolean,
  pointer: PointerState
): void {
  const isCompact = width < 768;

  const gridColor = isDark ? "rgba(238, 240, 245, 0.045)" : "rgba(17, 24, 39, 0.045)";
  const axisTickColor = isDark ? "rgba(238, 240, 245, 0.14)" : "rgba(17, 24, 39, 0.14)";
  const cerulean = isDark ? "#38bdf8" : "#0086BA";
  const ceruleanSoft = isDark ? "rgba(56, 189, 248, 0.24)" : "rgba(0, 134, 186, 0.2)";
  const ceruleanMargin = isDark ? "rgba(56, 189, 248, 0.11)" : "rgba(0, 134, 186, 0.11)";
  const ceruleanRing = isDark ? "rgba(56, 189, 248, 0.45)" : "rgba(0, 134, 186, 0.42)";
  const neutralDot = isDark ? "rgba(163, 169, 184, 0.45)" : "rgba(75, 85, 101, 0.36)";
  const neutralEdge = isDark ? "rgba(163, 169, 184, 0.1)" : "rgba(75, 85, 101, 0.09)";
  const neutralRing = isDark ? "rgba(163, 169, 184, 0.48)" : "rgba(75, 85, 101, 0.38)";
  const redAccent = "#E30613";
  const redRing = isDark ? "rgba(227, 6, 19, 0.34)" : "rgba(227, 6, 19, 0.28)";
  const redActiveRing = isDark ? "rgba(227, 6, 19, 0.62)" : "rgba(227, 6, 19, 0.55)";

  ctx.clearRect(0, 0, width, height);

  // 1. Orthographic coordinate grid
  const step = isCompact ? 56 : 72;
  ctx.beginPath();
  for (let x = step; x < width; x += step) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, height);
  }
  for (let y = step; y < height; y += step) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(width, y + 0.5);
  }
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 1;
  ctx.stroke();

  // Crosshair ticks on the right hemisphere
  ctx.beginPath();
  const startCol = Math.floor((width * (isCompact ? 0.35 : 0.52)) / step) * step;
  for (let x = startCol; x < width; x += step * 2) {
    for (let y = step; y < height; y += step * 2) {
      ctx.moveTo(x - 3.5, y + 0.5);
      ctx.lineTo(x + 4.5, y + 0.5);
      ctx.moveTo(x + 0.5, y - 3.5);
      ctx.lineTo(x + 0.5, y + 4.5);
    }
  }
  ctx.strokeStyle = axisTickColor;
  ctx.lineWidth = 1;
  ctx.stroke();

  // 2. Resolve point coordinates and compute smooth, wide-bandwidth boundary influences
  const resolved: ResolvedPoint[] = points.map((pt, index) => {
    const base = getBasePosition(pt, width, height, t, isCompact);
    return {
      ...pt,
      index,
      baseX: base.x,
      baseY: base.y,
      x: base.x + pt.ox + pt.hx,
      y: base.y + pt.oy + pt.hy,
    };
  });

  const boundaryInfluences: BoundaryInfluence[] = [];
  if (width > 0 && height > 0) {
    for (const pt of resolved) {
      if (Math.abs(pt.ox) < 0.5 && Math.abs(pt.oy) < 0.5) continue;
      boundaryInfluences.push({
        xNorm: pt.x / width,
        deltaYNorm: pt.oy / height,
        weight: pt.cluster === "support" ? 1.0 : 0.22,
      });
    }
  }

  // 3. Kernel decision boundary & parallel SVM margin contours (smooth minimum-curvature reaction)
  const startX = isCompact ? 0.04 : 0.36;
  const samples = 64;
  const drawContour = (offset: number, stroke: string, lineWidth: number, dashed: boolean) => {
    ctx.save();
    ctx.beginPath();
    if (dashed) ctx.setLineDash([4, 6]);
    for (let i = 0; i <= samples; i++) {
      const xNorm = startX + (1 - startX) * (i / samples);
      const px = xNorm * width;
      const py = (warpedBoundaryY(xNorm, t, isCompact, boundaryInfluences) + offset) * height;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
    ctx.restore();
  };

  const marginOffset = isCompact ? 0.045 : 0.085;
  drawContour(-marginOffset, ceruleanMargin, 1, true);
  drawContour(marginOffset, ceruleanMargin, 1, true);
  drawContour(0, ceruleanSoft, 1.5, false);

  // 4. Local k-NN edges
  const maxEdgeDist = isCompact ? 86 : 118;
  for (let i = 0; i < resolved.length; i++) {
    const a = resolved[i];
    if (a.x < 0 || a.x > width || a.y < 0 || a.y > height) continue;
    for (let j = i + 1; j < resolved.length; j++) {
      const b = resolved[j];
      if (a.cluster !== b.cluster && a.cluster !== "support" && b.cluster !== "support") {
        continue;
      }
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (dist < maxEdgeDist) {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle =
          a.cluster === "cerulean" && b.cluster === "cerulean"
            ? ceruleanMargin
            : neutralEdge;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  }

  // 5. Render nodes, support vector rings, and subtle grab/drag affordances
  for (const pt of resolved) {
    if (pt.x < -12 || pt.x > width + 12 || pt.y < -12 || pt.y > height + 12) continue;

    const isDragged = pointer.mode === "node" && pointer.draggedIndex === pt.index;
    const isHovered = pointer.mode === "idle" && pointer.hoveredIndex === pt.index;
    const drawRadius = isDragged ? pt.radius + 1.2 : isHovered ? pt.radius + 0.6 : pt.radius;

    if (pt.cluster === "support") {
      ctx.beginPath();
      ctx.arc(
        pt.x,
        pt.y,
        isDragged ? drawRadius + 7.5 : isHovered ? drawRadius + 6.5 : pt.radius + 5.5,
        0,
        Math.PI * 2
      );
      ctx.strokeStyle = isDragged || isHovered ? redActiveRing : redRing;
      ctx.lineWidth = isDragged ? 1.6 : 1.25;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, drawRadius, 0, Math.PI * 2);
      ctx.fillStyle = redAccent;
      ctx.fill();
    } else {
      if (isDragged || isHovered) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, drawRadius + (isDragged ? 6.5 : 5), 0, Math.PI * 2);
        ctx.strokeStyle = pt.cluster === "cerulean" ? ceruleanRing : neutralRing;
        ctx.lineWidth = isDragged ? 1.5 : 1.1;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, drawRadius, 0, Math.PI * 2);
      ctx.fillStyle = pt.cluster === "cerulean" ? cerulean : neutralDot;
      ctx.fill();
    }
  }
}
