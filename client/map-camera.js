/* 地图视图与格子坐标分开；缩放和平移不会改变单位实际位置。 */
const MapCamera = (() => {
  const canvas = byId("map");
  const rangeFilter = byId("mapRangeFilter");
  rangeFilter.onchange = () => drawMap(performance.now());
  function rangeVisible(kind) {
    // Action previews stay visible even when hidden by the inspection filter.
    if (kind === "move" && mode === "move") return true;
    if (kind === "attack" && ["attack-target", "attack-weapons", "target"].includes(mode)) return true;
    return rangeFilter.value === "all" || rangeFilter.value === kind;
  }
  const cellScale = ART.presentation.mapCellScale || 1;
  const gridScale = Rules.mapCellPixels / 64;
  const zoomStep = 1.25;
  // baseTile already fits the viewport before presentation scaling is applied.
  const fitZoom = 1 / (cellScale * gridScale);
  const minimumZoom = fitZoom / zoomStep;
  const zoomEpsilon = 0.000001;
  let zoom = 1 / cellScale,
    centerX = Rules.mapWidth(game) / 2,
    centerY = Rules.mapHeight(game) / 2,
    drag = null,
    suppressClick = false;
  const touches = new Map();
  let pinch = null,
    pinchConsumed = false;
  let viewportSize = null, pointerBounds = null;
  function invalidateBounds() {
    pointerBounds = null;
  }
  function inputBounds() {
    return pointerBounds ||= canvas.getBoundingClientRect();
  }
  function rememberSize(box) {
    if (viewportSize?.width !== box.width || viewportSize?.height !== box.height) invalidateBounds();
    viewportSize = { width: box.width, height: box.height };
    return viewportSize;
  }
  function renderSize() {
    // Rendering needs dimensions, not a fresh DOM position. Input handlers still
    // measure the live rectangle before mapping pointer coordinates.
    return window.ResizeObserver && viewportSize?.width > 0 && viewportSize?.height > 0
      ? viewportSize : rememberSize(inputBounds());
  }
  function baseTile(width, height) {
    return (
      Math.min(
        (Math.max(37, width) - 36) / Rules.mapWidth(game),
        (Math.max(37, height) - 36) / Rules.mapHeight(game),
      ) *
      cellScale *
      gridScale
    );
  }
  function zoomLimit(width, height) {
    // Keep square cells and allow a close view of four columns / two rows.
    return Math.max(fitZoom, Math.max(width / 4, height / 2) / baseTile(width, height));
  }
  function maximumZoom(width, height) {
    if (!(width > 0 && height > 0)) {
      const box = renderSize();
      width = box.width || 800;
      height = box.height || 600;
    }
    return zoomLimit(width, height);
  }
  function zoomPercent(width, height) {
    if (zoom < fitZoom - zoomEpsilon) return 0;
    const span = maximumZoom(width, height) - fitZoom;
    return span > zoomEpsilon ? 1 + 99 * Math.max(0, Math.min(1, (zoom - fitZoom) / span)) : 100;
  }
  function geometry(width, height) {
    const tile = baseTile(width, height) * zoom;
    // Allow space around the edges so panning also works at full-map zoom.
    // The camera center stays on the map to prevent losing it off screen.
    centerX = Math.max(0, Math.min(Rules.mapWidth(game), centerX));
    centerY = Math.max(0, Math.min(Rules.mapHeight(game), centerY));
    return { tile, ox: width / 2 - centerX * tile, oy: height / 2 - centerY * tile };
  }
  function refresh(box = null) {
    if (!box || typeof box.width !== "number") box = inputBounds();
    rememberSize(box);
    const maximum = maximumZoom(box.width || 800, box.height || 600);
    if (box.width > 0 && box.height > 0) {
      zoom = Math.min(zoom, maximum);
      mapGeo = geometry(box.width, box.height);
    }
    const label = Math.round(zoomPercent(box.width || 800, box.height || 600)) + "%";
    if (byId("mapZoomLabel").textContent !== label) byId("mapZoomLabel").textContent = label;
    const out = byId("mapZoomOut"), inside = byId("mapZoomIn");
    if (out.disabled !== (zoom <= minimumZoom)) out.disabled = zoom <= minimumZoom;
    if (inside.disabled !== (zoom >= maximum)) inside.disabled = zoom >= maximum;
    const cursor = drag?.moved ? "grabbing" : "grab";
    if (canvas.style.cursor !== cursor) canvas.style.cursor = cursor;
  }
  function setZoom(value, x, y, box = inputBounds()) {
    const old = geometry(box.width, box.height);
    x ??= box.width / 2;
    y ??= box.height / 2;
    const cellX = (x - old.ox) / old.tile,
      cellY = (y - old.oy) / old.tile;
    let nextZoom = Math.max(
      minimumZoom,
      Math.min(maximumZoom(box.width || 800, box.height || 600), value),
    );
    // Keep a distinct full-map stop before entering the one-step thumbnail view.
    // The same stops apply to buttons, wheel input and programmatic zoom changes.
    if (zoom < fitZoom - zoomEpsilon && nextZoom > zoom) nextZoom = Math.max(fitZoom, nextZoom);
    else if (nextZoom < fitZoom) {
      nextZoom = zoom > fitZoom + zoomEpsilon ? fitZoom : minimumZoom;
    }
    zoom = nextZoom;
    const tile = baseTile(box.width, box.height) * zoom;
    centerX = cellX - (x - box.width / 2) / tile;
    centerY = cellY - (y - box.height / 2) / tile;
    refresh(box);
  }
  function focus(x, y, { preserveZoom = false } = {}) {
    if (!preserveZoom) zoom = Math.max(zoom, 1.75);
    centerX = x + 0.5;
    centerY = y + 0.5;
    drag = null;
    suppressClick = false;
    hover = null;
    refresh();
  }
  function frame(a, b) {
    focus((a.x + b.x) / 2, (a.y + b.y) / 2, { preserveZoom: true });
  }
  function reset(fullMap = false) {
    invalidateBounds();
    zoom = fullMap ? fitZoom : 1 / cellScale;
    centerX = Rules.mapWidth(game) / 2;
    centerY = Rules.mapHeight(game) / 2;
    drag = null;
    pinch = null;
    touches.clear();
    pinchConsumed = false;
    suppressClick = false;
    refresh();
  }
  function fit() {
    reset(true);
  }
  canvas.addEventListener(
    "wheel",
    (event) => {
      if (window.GamePreview?.active || pageView !== "game") return;
      event.preventDefault();
      const box = inputBounds();
      setZoom(
        zoom * Math.exp(-event.deltaY * 0.0015),
        event.clientX - box.left,
        event.clientY - box.top,
        box,
      );
    },
    { passive: false },
  );
  function touchPair() {
    const [a, b] = [...touches.values()];
    const box = inputBounds();
    return {
      distance: Math.hypot(a.x - b.x, a.y - b.y),
      x: (a.x + b.x) / 2 - box.left,
      y: (a.y + b.y) / 2 - box.top,
    };
  }
  canvas.addEventListener("pointerdown", (event) => {
    if (pageView !== "game" || window.GamePreview?.active || event.button !== 0) return;
    if (event.pointerType === "touch") {
      if (!touches.size) {
        suppressClick = false;
        pinchConsumed = false;
      }
      touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
      canvas.setPointerCapture(event.pointerId);
      if (touches.size >= 2) {
        event.preventDefault();
        const pair = touchPair(),
          box = inputBounds(),
          old = geometry(box.width, box.height);
        pinch = {
          distance: Math.max(1, pair.distance),
          zoom,
          cellX: (pair.x - old.ox) / old.tile,
          cellY: (pair.y - old.oy) / old.tile,
        };
        Deployment.cancelDrag();
        drag = null;
        pinchConsumed = suppressClick = true;
        hover = null;
        return;
      }
    }
    suppressClick = false;
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      centerX,
      centerY,
      tile: mapGeo.tile,
      moved: false,
      unit: phase === "deployment" && Deployment.beginDrag(event),
    };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (touches.has(event.pointerId)) {
      touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pinch && touches.size >= 2) {
        event.preventDefault();
        const pair = touchPair(),
          box = inputBounds();
        setZoom((pinch.zoom * pair.distance) / pinch.distance, pair.x, pair.y, box);
        const tile = baseTile(box.width, box.height) * zoom;
        centerX = pinch.cellX - (pair.x - box.width / 2) / tile;
        centerY = pinch.cellY - (pair.y - box.height / 2) / tile;
        refresh(box);
        return;
      }
      if (pinchConsumed) return;
    }
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x,
      dy = event.clientY - drag.y;
    if (Math.hypot(dx, dy) > 5) drag.moved = true;
    if (!drag.moved) return;
    if (drag.unit) {
      Deployment.moveDrag(event);
      canvas.style.cursor = "grabbing";
      hover = null;
      return;
    }
    centerX = drag.centerX - dx / drag.tile;
    centerY = drag.centerY - dy / drag.tile;
    refresh();
    canvas.style.cursor = "grabbing";
    hover = null;
  });
  function release(event) {
    const touch = touches.delete(event.pointerId);
    if (touch && pinchConsumed) {
      event.preventDefault();
      suppressClick = true;
      if (touches.size < 2) pinch = null;
      Deployment.cancelDrag();
      drag = null;
    } else if (drag?.id === event.pointerId) {
      suppressClick = drag.moved;
      if (drag.unit) {
        if (event.type === "pointercancel" || !drag.moved) Deployment.cancelDrag();
        else Deployment.drop(event);
      }
      drag = null;
    } else if (!touch) return;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    refresh();
  }
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener(
    "click",
    (event) => {
      if (!suppressClick) return;
      suppressClick = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    true,
  );
  window.addEventListener("resize", () => { invalidateBounds(); refresh(); });
  window.addEventListener("scroll", invalidateBounds, true);
  window.visualViewport?.addEventListener("scroll", invalidateBounds);
  if (window.ResizeObserver) new ResizeObserver(entries => {
    const box = entries[0]?.contentRect;
    if (box && (box.width !== viewportSize?.width || box.height !== viewportSize?.height)) {
      invalidateBounds();
      refresh(box);
    }
  }).observe(canvas);
  byId("mapZoomIn").onclick = () => setZoom(zoom * zoomStep);
  byId("mapZoomOut").onclick = () => setZoom(zoom / zoomStep);
  byId("mapZoomReset").onclick = fit;
  return {
    beginFrame: invalidateBounds,
    refresh: () => { invalidateBounds(); refresh(); },
    inputBounds,
    get isInteracting() { return !!(drag?.moved || pinch); },
    renderSize,
    geometry,
    frame,
    focus,
    reset,
    fit,
    setZoom,
    get pilotLabels() {
      return zoomPercent() >= 50 - zoomEpsilon;
    },
    get unitThumbnails() {
      return zoomPercent() <= 5 + zoomEpsilon;
    },
    get zoomPercent() {
      return zoomPercent();
    },
    setPercent(value) {
      const box = inputBounds();
      if (value <= 0) {
        setZoom(minimumZoom, undefined, undefined, box);
        setZoom(minimumZoom, undefined, undefined, box);
      } else
        setZoom(
          fitZoom +
            ((maximumZoom(box.width || 800, box.height || 600) - fitZoom) *
              Math.max(0, Math.min(99, value - 1))) /
              99,
          undefined,
          undefined,
          box,
        );
    },
    rangeVisible,
    pilotLabelsAt: (width, height) => zoomPercent(width, height) >= 50 - zoomEpsilon,
    get maxZoom() {
      return maximumZoom();
    },
    get zoom() {
      return zoom;
    },
  };
})();
