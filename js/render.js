/* ==========================================================================
   Nocturna Libri - Renderização de páginas (HiDPI, LRU cache, sem corridas)
   ========================================================================== */
(function () {
  'use strict';

  const NL = window.NL;
  const NLMath = window.NLMath;
  const state = NL.state;
  const dom = NL.dom;
  const activeRenderTasks = NL.activeRenderTasks;

  const canvasTokens = new WeakMap();
  const pageCache = new Map();
  const MAX_CACHE_ENTRIES = 10;

  function clearPageCache() {
    pageCache.clear();
  }

  function makeCacheKey(pageNum, widthPx, heightPx, rotation, dpr) {
    return state.docGeneration + ':' + pageNum + ':' + Math.round(widthPx) + 'x' + Math.round(heightPx) + ':' + rotation + ':' + dpr.toFixed(2);
  }

  function touchCache(key, entry) {
    if (pageCache.has(key)) pageCache.delete(key);
    pageCache.set(key, entry);
    while (pageCache.size > MAX_CACHE_ENTRIES) {
      const oldestKey = pageCache.keys().next().value;
      pageCache.delete(oldestKey);
    }
  }

  function getRenderDpr() {
    const base = window.devicePixelRatio || 1;
    // Em zoom alto, elevamos levemente o teto para manter fórmulas e fontes nítidas
    const target = state.zoom > 1.2 ? base * Math.min(state.zoom, 2.2) : base;
    return NLMath.clamp(target, 1, 3);
  }

  function cancelCanvasTask(canvas) {
    const prevTask = activeRenderTasks.get(canvas);
    if (prevTask) {
      try { prevTask.cancel(); } catch (e) {}
      activeRenderTasks.delete(canvas);
    }
  }

  function clearCanvas(canvas) {
    cancelCanvasTask(canvas);
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  async function getPageBaseDims(pageNumber) {
    if (!state.pdfDoc || pageNumber < 1 || pageNumber > state.totalPages) {
      return { width: state.pageWidth, height: state.pageHeight };
    }
    const cacheKey = pageNumber + ':' + state.rotation;
    if (state.pageDimsCache.has(cacheKey)) {
      return state.pageDimsCache.get(cacheKey);
    }
    try {
      const page = await state.pdfDoc.getPage(pageNumber);
      const vp = page.getViewport({ scale: 1.0, rotation: (page.rotate || 0) + state.rotation });
      const dims = { width: vp.width, height: vp.height };
      state.pageDimsCache.set(cacheKey, dims);
      return dims;
    } catch (e) {
      return { width: state.pageWidth, height: state.pageHeight };
    }
  }

  async function renderPageToCanvas(pageNumber, canvas, options) {
    const opts = options || {};
    if (!state.pdfDoc || pageNumber < 1 || pageNumber > state.totalPages) {
      clearCanvas(canvas);
      return null;
    }

    const token = (canvasTokens.get(canvas) || 0) + 1;
    canvasTokens.set(canvas, token);
    const docGen = state.docGeneration;

    cancelCanvasTask(canvas);

    const dpr = opts.dpr || getRenderDpr();
    const wrap = canvas.parentElement;
    const clientW = opts.width || (wrap && wrap.clientWidth) || canvas.clientWidth || parseFloat(dom.pageRight.style.width) || 400;
    const clientH = opts.height || (wrap && wrap.clientHeight) || canvas.clientHeight || (parseFloat(dom.pageRight.style.height) - 30) || 600;
    const rotExtra = state.rotation;

    const cacheKey = makeCacheKey(pageNumber, clientW, clientH, rotExtra, dpr);
    if (!opts.skipCache && pageCache.has(cacheKey)) {
      const cached = pageCache.get(cacheKey);
      touchCache(cacheKey, cached);
      if (canvasTokens.get(canvas) !== token || state.docGeneration !== docGen) return null;
      canvas.width = cached.canvas.width;
      canvas.height = cached.canvas.height;
      canvas.style.width = cached.cssWidth + 'px';
      canvas.style.height = cached.cssHeight + 'px';
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(cached.canvas, 0, 0);
      return { page: cached.page, viewport: cached.viewport, cssViewport: cached.cssViewport, cssWidth: cached.cssWidth, cssHeight: cached.cssHeight };
    }

    try {
      const page = await state.pdfDoc.getPage(pageNumber);
      if (canvasTokens.get(canvas) !== token || state.docGeneration !== docGen) {
        return null;
      }

      const finalRotation = NLMath.normalizeRotation((page.rotate || 0) + rotExtra);
      const baseVp = page.getViewport({ scale: 1.0, rotation: finalRotation });
      const scaleW = clientW / baseVp.width;
      const scaleH = clientH / baseVp.height;
      const cssScale = Math.max(0.15, Math.min(scaleW, scaleH));
      const cssViewport = page.getViewport({ scale: cssScale, rotation: finalRotation });
      const viewport = page.getViewport({ scale: cssScale * dpr, rotation: finalRotation });

      // Renderiza em canvas temporário quando usando cache para evitar flicker
      const offscreen = document.createElement('canvas');
      offscreen.width = Math.max(1, Math.round(viewport.width));
      offscreen.height = Math.max(1, Math.round(viewport.height));
      const offCtx = offscreen.getContext('2d');
      offCtx.clearRect(0, 0, offscreen.width, offscreen.height);

      const renderTask = page.render({
        canvasContext: offCtx,
        viewport: viewport
      });
      activeRenderTasks.set(canvas, renderTask);
      await renderTask.promise;

      if (activeRenderTasks.get(canvas) === renderTask) {
        activeRenderTasks.delete(canvas);
      }

      if (canvasTokens.get(canvas) !== token || state.docGeneration !== docGen) {
        return null;
      }

      const cssW = Math.round(cssViewport.width);
      const cssH = Math.round(cssViewport.height);
      canvas.width = offscreen.width;
      canvas.height = offscreen.height;
      canvas.style.width = cssW + 'px';
      canvas.style.height = cssH + 'px';
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(offscreen, 0, 0);

      if (!opts.skipCache && offscreen.width * offscreen.height <= 4200 * 4200) {
        touchCache(cacheKey, {
          canvas: offscreen,
          page: page,
          viewport: viewport,
          cssViewport: cssViewport,
          cssWidth: cssW,
          cssHeight: cssH
        });
      }

      return { page: page, viewport: viewport, cssViewport: cssViewport, cssWidth: cssW, cssHeight: cssH };
    } catch (err) {
      if (err && err.name === 'RenderingCancelledException') {
        return null;
      }
      console.error('[Nocturna] Erro ao renderizar página ' + pageNumber + ':', err);
      if (!opts.silent) {
        NL.showToast('Erro ao renderizar a página ' + pageNumber + '.', 'error');
      }
      return null;
    }
  }

  let prerenderTimer = null;
  function schedulePrerenderNeighbors(centerSpread) {
    if (prerenderTimer) clearTimeout(prerenderTimer);
    if (!state.pdfDoc || state.viewMode === 'continuous' || state.isDemoBook) return;
    const docGen = state.docGeneration;

    prerenderTimer = setTimeout(async function () {
      if (!state.pdfDoc || state.docGeneration !== docGen || state.isFlipping) return;
      const base = centerSpread.right || centerSpread.left || state.currentPage;
      const candidates = [
        (centerSpread.left || base) - 1,
        (centerSpread.left || base) - 2,
        base + 1,
        base + 2
      ].filter(function (p, i, arr) {
        return p >= 1 && p <= state.totalPages && p !== centerSpread.left && p !== centerSpread.right && arr.indexOf(p) === i;
      });

      const wrap = dom.pageRight.querySelector('.page-content-wrap');
      const w = (wrap && wrap.clientWidth) || parseFloat(dom.pageRight.style.width) || 400;
      const h = (wrap && wrap.clientHeight) || (parseFloat(dom.pageRight.style.height) - 30) || 600;
      const dpr = getRenderDpr();

      for (let i = 0; i < candidates.length; i++) {
        if (!state.pdfDoc || state.docGeneration !== docGen || state.isFlipping) return;
        const p = candidates[i];
        const key = makeCacheKey(p, w, h, state.rotation, dpr);
        if (pageCache.has(key)) continue;
        try {
          const page = await state.pdfDoc.getPage(p);
          if (state.docGeneration !== docGen) return;
          const finalRot = NLMath.normalizeRotation((page.rotate || 0) + state.rotation);
          const baseVp = page.getViewport({ scale: 1.0, rotation: finalRot });
          const cssScale = Math.max(0.15, Math.min(w / baseVp.width, h / baseVp.height));
          const cssViewport = page.getViewport({ scale: cssScale, rotation: finalRot });
          const viewport = page.getViewport({ scale: cssScale * dpr, rotation: finalRot });
          const off = document.createElement('canvas');
          off.width = Math.max(1, Math.round(viewport.width));
          off.height = Math.max(1, Math.round(viewport.height));
          if (off.width * off.height > 4200 * 4200) continue;
          const task = page.render({ canvasContext: off.getContext('2d'), viewport: viewport });
          await task.promise;
          if (state.docGeneration !== docGen) return;
          touchCache(key, {
            canvas: off,
            page: page,
            viewport: viewport,
            cssViewport: cssViewport,
            cssWidth: Math.round(cssViewport.width),
            cssHeight: Math.round(cssViewport.height)
          });
        } catch (e) {}
      }
    }, 280);
  }

  function clearPageOverlays(side) {
    const textLayer = side === 'left' ? dom.textLayerLeft : dom.textLayerRight;
    const linkLayer = side === 'left' ? dom.linkLayerLeft : dom.linkLayerRight;
    const hlLayer = side === 'left' ? dom.highlightLayerLeft : dom.highlightLayerRight;
    if (textLayer) textLayer.innerHTML = '';
    if (linkLayer) linkLayer.innerHTML = '';
    if (hlLayer) hlLayer.innerHTML = '';
  }

  async function updateStaticPages(options) {
    if (!state.pdfDoc) return;
    const opts = options || {};

    if (state.viewMode === 'continuous') {
      if (NL.renderContinuousVisible) {
        await NL.renderContinuousVisible(opts.scrollToCurrent);
      }
      updateControls();
      if (!opts.skipSave) NL.savePreferences();
      return;
    }

    const spread = NLMath.getSpread(state.currentPage, state.totalPages, state.isDoublePage, state.separateCover);

    if (state.isDoublePage) {
      const renderTasks = [];

      if (spread.left >= 1) {
        dom.pageLeft.classList.remove('empty-cover');
        dom.pageLeft.dataset.page = String(spread.left);
        dom.footerLeft.textContent = spread.left;
        renderTasks.push(
          renderPageToCanvas(spread.left, dom.canvasLeft).then(function (info) {
            if (info && NL.layers) {
              NL.layers.renderOverlaysForSlot(spread.left, info, dom.textLayerLeft, dom.linkLayerLeft, dom.highlightLayerLeft);
            } else {
              clearPageOverlays('left');
            }
          })
        );
      } else {
        dom.pageLeft.classList.add('empty-cover');
        dom.pageLeft.dataset.page = '';
        dom.footerLeft.textContent = '';
        clearCanvas(dom.canvasLeft);
        clearPageOverlays('left');
      }

      if (spread.right >= 1 && spread.right <= state.totalPages) {
        dom.pageRight.classList.remove('empty-cover');
        dom.pageRight.dataset.page = String(spread.right);
        dom.footerRight.textContent = spread.right;
        renderTasks.push(
          renderPageToCanvas(spread.right, dom.canvasRight).then(function (info) {
            if (info && NL.layers) {
              NL.layers.renderOverlaysForSlot(spread.right, info, dom.textLayerRight, dom.linkLayerRight, dom.highlightLayerRight);
            } else {
              clearPageOverlays('right');
            }
          })
        );
      } else {
        dom.pageRight.classList.add('empty-cover');
        dom.pageRight.dataset.page = '';
        dom.footerRight.textContent = '';
        clearCanvas(dom.canvasRight);
        clearPageOverlays('right');
      }

      await Promise.all(renderTasks);
      schedulePrerenderNeighbors(spread);
    } else {
      dom.pageRight.classList.remove('empty-cover');
      dom.pageRight.dataset.page = String(spread.right);
      dom.footerRight.textContent = spread.right;
      const info = await renderPageToCanvas(spread.right, dom.canvasRight);
      if (info && NL.layers) {
        NL.layers.renderOverlaysForSlot(spread.right, info, dom.textLayerRight, dom.linkLayerRight, dom.highlightLayerRight);
      } else {
        clearPageOverlays('right');
      }
      schedulePrerenderNeighbors(spread);
    }

    updateControls();
    if (!opts.skipSave) NL.savePreferences();
    NL.emit('page:changed', { page: state.currentPage, spread: spread });
  }

  function updateControls() {
    const current = state.currentPage;
    const total = state.totalPages;
    if (!total) return;

    const spread = NLMath.getSpread(current, total, state.isDoublePage, state.separateCover);
    dom.labelPageCounter.textContent = NLMath.formatPageCounter(current, total, state.isDoublePage, state.separateCover);
    if (dom.labelPageCounterShort) {
      dom.labelPageCounterShort.textContent = (state.isDoublePage && spread.left >= 1 && spread.right >= 1)
        ? spread.left + '–' + spread.right + '/' + total
        : current + '/' + total;
    }
    dom.inputJumpPage.value = current;
    dom.inputJumpPage.max = total;

    const prevTarget = NLMath.getPrevPage(current, total, state.isDoublePage, state.separateCover);
    const nextTarget = NLMath.getNextPage(current, total, state.isDoublePage, state.separateCover);
    dom.btnPrev.disabled = current <= 1 || prevTarget === current;
    dom.btnNext.disabled = current >= total || nextTarget === current;

    const highestShown = Math.max(spread.left || 0, spread.right || 0, current);
    const percent = Math.min(100, Math.round((highestShown / total) * 100));
    dom.progressFill.style.width = percent + '%';

    if (dom.zoomLabel) {
      dom.zoomLabel.textContent = Math.round(state.zoom * 100) + '%';
    }

    if (dom.btnBookmarkToggle && NL.study) {
      const hasBm = NL.study.hasBookmarkOnPage(current) || (spread.right && NL.study.hasBookmarkOnPage(spread.right));
      dom.btnBookmarkToggle.classList.toggle('is-active', Boolean(hasBm));
      dom.btnBookmarkToggle.setAttribute('aria-pressed', hasBm ? 'true' : 'false');
    }

    const activeCards = dom.thumbnailsGrid.querySelectorAll('.thumbnail-card.active');
    activeCards.forEach(function (c) { c.classList.remove('active'); });
    const targetNums = state.isDoublePage
      ? [spread.left, spread.right].filter(function (n) { return n >= 1; })
      : [current];
    targetNums.forEach(function (n, idx) {
      const card = dom.thumbnailsGrid.querySelector('[data-page="' + n + '"]');
      if (card) {
        card.classList.add('active');
        if (idx === 0 && dom.thumbnailsDrawer.classList.contains('open')) {
          card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
      }
    });
  }

  NL.renderPageToCanvas = renderPageToCanvas;
  NL.updateStaticPages = updateStaticPages;
  NL.updateControls = updateControls;
  NL.clearPageCache = clearPageCache;
  NL.clearCanvas = clearCanvas;
  NL.getPageBaseDims = getPageBaseDims;
  NL.getRenderDpr = getRenderDpr;
})();
