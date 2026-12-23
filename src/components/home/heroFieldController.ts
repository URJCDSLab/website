import {
  type DataPoint,
  TOP_EDGE_PAD,
  createInitialPointerState,
  drawSeparabilityField,
  findClosestPoint,
  getPointPosition,
  rescalePointsOnResize,
  stepSeparabilityPhysics,
} from "./heroFieldPhysics";

const MOUSE_HIT_RADIUS = 24;
const TOUCH_HIT_RADIUS = 30;
const MAX_THROW_SPEED = 920;

export interface HeroFieldControllerOptions {
  canvas: HTMLCanvasElement;
  parent: HTMLElement;
  ctx: CanvasRenderingContext2D;
  points: DataPoint[];
  timeRef: { current: number };
  pausedRef: { current: boolean };
  isDarkRef: { current: boolean };
}

export interface HeroFieldController {
  syncLoop: () => void;
  destroy: () => void;
}

export function attachHeroFieldController({
  canvas,
  parent,
  ctx,
  points,
  timeRef,
  pausedRef,
  isDarkRef,
}: HeroFieldControllerOptions): HeroFieldController {
  let animationFrameId = 0;
  let width = parent.clientWidth || window.innerWidth;
  let height = parent.clientHeight || 640;
  let minY = TOP_EDGE_PAD;
  let isVisible = true;
  let reducedMotion = false;
  let lastFrameTime = performance.now();
  const pointer = createInitialPointerState();
  const headerEl = document.querySelector<HTMLElement>("header");

  const updateTopBound = () => {
    const canvasTop = canvas.getBoundingClientRect().top;
    const headerBottom = headerEl ? headerEl.getBoundingClientRect().bottom : 0;
    const overlap = Math.max(0, headerBottom - canvasTop);
    minY = Math.min(Math.max(TOP_EDGE_PAD, overlap + TOP_EDGE_PAD), Math.max(TOP_EDGE_PAD, height - TOP_EDGE_PAD));
  };

  const updateCursor = () => {
    if (pausedRef.current || reducedMotion) {
      canvas.style.cursor = "";
      return;
    }
    if (pointer.mode !== "idle") {
      canvas.style.cursor = "grabbing";
    } else if (pointer.hoveredIndex !== -1) {
      canvas.style.cursor = "grab";
    } else {
      canvas.style.cursor = "";
    }
  };

  const getCanvasCoords = (clientX: number, clientY: number) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  };

  const setupSize = () => {
    const prevWidth = width;
    const prevHeight = height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = parent.clientWidth || window.innerWidth;
    height = parent.clientHeight || 640;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    updateTopBound();
    rescalePointsOnResize(points, prevWidth, prevHeight, width, height, timeRef.current, minY);
  };

  setupSize();

  const draw = (advance: boolean, now: number) => {
    const dt = Math.min(Math.max((now - lastFrameTime) / 1000, 1 / 240), 0.05);
    lastFrameTime = now;
    if (advance) {
      timeRef.current += dt * 0.72;
      stepSeparabilityPhysics(points, width, height, timeRef.current, dt, pointer, now, minY);
    }
    drawSeparabilityField(ctx, width, height, points, timeRef.current, isDarkRef.current, pointer);
  };

  const canRun = () =>
    !pausedRef.current && !reducedMotion && isVisible && !document.hidden;

  const tick = (now: number) => {
    if (!canRun()) {
      animationFrameId = 0;
      return;
    }
    draw(true, now);
    animationFrameId = requestAnimationFrame(tick);
  };

  const syncLoop = () => {
    if (canRun()) {
      if (!animationFrameId) {
        lastFrameTime = performance.now();
        animationFrameId = requestAnimationFrame(tick);
      }
    } else {
      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = 0;
      }
      if (pointer.mode !== "idle") {
        pointer.mode = "idle";
        pointer.draggedIndex = -1;
        pointer.pointerId = null;
      }
      pointer.hoveredIndex = -1;
      updateCursor();
      draw(false, performance.now());
    }
  };

  const releaseDrag = (applyThrow: boolean) => {
    if (pointer.mode === "node" && applyThrow && pointer.draggedIndex >= 0) {
      const pt = points[pointer.draggedIndex];
      if (pt) {
        const speed = Math.hypot(pointer.vx, pointer.vy);
        const scale = speed > MAX_THROW_SPEED ? MAX_THROW_SPEED / speed : 1;
        pt.vx = pointer.vx * scale * 0.72;
        pt.vy = pointer.vy * scale * 0.72;
      }
    }
    pointer.mode = "idle";
    pointer.draggedIndex = -1;
    pointer.pointerId = null;
    pointer.hoveredIndex = pointer.active
      ? findClosestPoint(
          points,
          pointer.x,
          pointer.y,
          width,
          height,
          timeRef.current,
          MOUSE_HIT_RADIUS
        )
      : -1;
    updateCursor();
  };

  const updatePointerVelocity = (nextX: number, nextY: number, now: number) => {
    const elapsed = Math.max(4, now - pointer.lastMoveTime) / 1000;
    const rawVx = (nextX - pointer.x) / elapsed;
    const rawVy = (nextY - pointer.y) / elapsed;
    const rawSpeed = Math.hypot(rawVx, rawVy);
    const clamp = rawSpeed > 1400 ? 1400 / rawSpeed : 1;
    pointer.vx = pointer.vx * 0.42 + rawVx * clamp * 0.58;
    pointer.vy = pointer.vy * 0.42 + rawVy * clamp * 0.58;
    pointer.lastMoveTime = now;
  };

  const handlePointerDown = (e: PointerEvent) => {
    if (pausedRef.current || reducedMotion) return;
    if (e.button !== 0) return;

    updateTopBound();
    const { x, y } = getCanvasCoords(e.clientX, e.clientY);
    const hitRadius = e.pointerType === "touch" ? TOUCH_HIT_RADIUS : MOUSE_HIT_RADIUS;
    const hitIndex = findClosestPoint(points, x, y, width, height, timeRef.current, hitRadius);

    if (hitIndex === -1 && e.pointerType === "touch") {
      // Leave empty-space touch gestures free for natural vertical page scrolling
      return;
    }

    pointer.x = x;
    pointer.y = y;
    pointer.vx = 0;
    pointer.vy = 0;
    pointer.active = true;
    pointer.resetting = false;
    pointer.pointerId = e.pointerId;
    pointer.lastMoveTime = performance.now();

    if (hitIndex !== -1) {
      const pt = points[hitIndex];
      const pos = getPointPosition(pt, width, height, timeRef.current);
      pointer.mode = "node";
      pointer.draggedIndex = hitIndex;
      pointer.hoveredIndex = hitIndex;
      pointer.grabOffsetX = pos.x - x;
      pointer.grabOffsetY = pos.y - y;
    } else {
      pointer.mode = "field";
      pointer.draggedIndex = -1;
      pointer.hoveredIndex = -1;
      pointer.grabOffsetX = 0;
      pointer.grabOffsetY = 0;
    }

    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic or unsupported pointer capture environments fall back gracefully
    }
    updateCursor();
  };

  const handleCanvasPointerMove = (e: PointerEvent) => {
    if (pointer.mode === "idle" || e.pointerId !== pointer.pointerId) return;
    const { x, y } = getCanvasCoords(e.clientX, e.clientY);
    updatePointerVelocity(x, y, performance.now());
    pointer.x = x;
    pointer.y = y;
    pointer.active = true;
  };

  const handlePointerUp = (e: PointerEvent) => {
    if (pointer.mode === "idle" || e.pointerId !== pointer.pointerId) return;
    const pointerId = e.pointerId;
    releaseDrag(true);
    if (canvas.hasPointerCapture(pointerId)) {
      canvas.releasePointerCapture(pointerId);
    }
  };

  const handlePointerCancel = (e: PointerEvent) => {
    if (pointer.mode === "idle" || e.pointerId !== pointer.pointerId) return;
    releaseDrag(false);
  };

  const handleLostPointerCapture = () => {
    if (pointer.mode !== "idle") {
      releaseDrag(false);
    }
  };

  const handleWindowPointerMove = (e: PointerEvent) => {
    if (pausedRef.current || reducedMotion || pointer.mode !== "idle") return;

    const { x, y } = getCanvasCoords(e.clientX, e.clientY);
    pointer.x = x;
    pointer.y = y;
    pointer.active = x >= 0 && x <= width && y >= 0 && y <= height;

    if (pointer.active && e.target === canvas) {
      pointer.hoveredIndex = findClosestPoint(
        points,
        x,
        y,
        width,
        height,
        timeRef.current,
        MOUSE_HIT_RADIUS
      );
    } else {
      pointer.hoveredIndex = -1;
    }
    updateCursor();
  };

  const handleTouchStart = (e: TouchEvent) => {
    if (pausedRef.current || reducedMotion || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const { x, y } = getCanvasCoords(touch.clientX, touch.clientY);
    const hitIndex = findClosestPoint(
      points,
      x,
      y,
      width,
      height,
      timeRef.current,
      TOUCH_HIT_RADIUS
    );
    if (hitIndex !== -1) {
      e.preventDefault();
    }
  };

  const handleDoubleClick = () => {
    if (pausedRef.current || reducedMotion) return;
    pointer.resetting = true;
  };

  const handleMouseLeave = () => {
    if (pointer.mode !== "idle") return;
    pointer.active = false;
    pointer.hoveredIndex = -1;
    updateCursor();
  };

  const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const handleMotionChange = () => {
    reducedMotion = mediaQuery.matches;
    syncLoop();
  };
  handleMotionChange();
  mediaQuery.addEventListener("change", handleMotionChange);

  const resizeObserver = new ResizeObserver(() => {
    setupSize();
    if (!canRun()) draw(false, performance.now());
  });
  resizeObserver.observe(parent);

  const intersectionObserver = new IntersectionObserver(
    ([entry]) => {
      isVisible = entry.isIntersecting;
      syncLoop();
    },
    { threshold: 0.05 }
  );
  intersectionObserver.observe(parent);

  canvas.addEventListener("pointerdown", handlePointerDown);
  canvas.addEventListener("pointermove", handleCanvasPointerMove);
  canvas.addEventListener("pointerup", handlePointerUp);
  canvas.addEventListener("pointercancel", handlePointerCancel);
  canvas.addEventListener("lostpointercapture", handleLostPointerCapture);
  canvas.addEventListener("touchstart", handleTouchStart, { passive: false });
  canvas.addEventListener("dblclick", handleDoubleClick);
  window.addEventListener("pointermove", handleWindowPointerMove, { passive: true });
  window.addEventListener("scroll", updateTopBound, { passive: true });
  document.addEventListener("mouseleave", handleMouseLeave);
  document.addEventListener("visibilitychange", syncLoop);

  syncLoop();

  return {
    syncLoop,
    destroy: () => {
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
      mediaQuery.removeEventListener("change", handleMotionChange);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      canvas.removeEventListener("pointerdown", handlePointerDown);
      canvas.removeEventListener("pointermove", handleCanvasPointerMove);
      canvas.removeEventListener("pointerup", handlePointerUp);
      canvas.removeEventListener("pointercancel", handlePointerCancel);
      canvas.removeEventListener("lostpointercapture", handleLostPointerCapture);
      canvas.removeEventListener("touchstart", handleTouchStart);
      canvas.removeEventListener("dblclick", handleDoubleClick);
      window.removeEventListener("pointermove", handleWindowPointerMove);
      window.removeEventListener("scroll", updateTopBound);
      document.removeEventListener("mouseleave", handleMouseLeave);
      document.removeEventListener("visibilitychange", syncLoop);
      canvas.style.cursor = "";
    },
  };
}
