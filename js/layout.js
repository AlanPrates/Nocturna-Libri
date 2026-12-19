/* ==========================================================================
   Nocturna Libri - Layout, modos de visualização, zoom nítido e pan
   ========================================================================== */
(function () {
  'use strict';

  const NL = window.NL;
  const NLMath = window.NLMath;
  const state = NL.state;
  const dom = NL.dom;

  let zoomRerenderTimer = null;
  let continuousObserver = null;
  let continuousPages = [];

  function syncModeFlags() {
    const isNarrow = window.innerWidth <= 820;
    if (state.viewMode === 'continuous') {
      state.isDoublePage = false;
    } else if (state.viewMode === 'single' || isNarrow) {
      state.isDoublePage = false;
    } else {
      state.isDoublePage = true;
    }

    document.body.classList.toggle('view-continuous', state.viewMode === 'continuous');
    document.body.classList.toggle('view-single', !state.isDoublePage && state.viewMode !== 'continuous');
    document.body.classList.toggle('view-double', state.isDoublePage);
    document.body.classList.toggle('crop-margins', Boolean(state.cropMargins));
    document.body.classList.toggle('reading-ruler-on', Boolean(state.readingRuler));

    if (dom.bookViewport) {
      dom.bookViewport.style.display = state.viewMode === 'continuous' ? 'none' : 'flex';
    }
    if (dom.continuousContainer) {
      dom.continuousContainer.style.display = state.viewMode === 'continuous' ? 'flex' : 'none';
    }
    if (dom.pageLeft) {
      dom.pageLeft.style.display = state.isDoublePage ? 'flex' : 'none';
    }
    if (dom.btnViewMode) {
      const labels = { double: 'Modo: Página dupla', single: 'Modo: Página única', continuous: 'Modo: Rolagem contínua' };
      dom.btnViewMode.title = (labels[state.viewMode] || 'Alternar modo') + ' (M)';
      dom.btnViewMode.setAttribute('aria-label', labels[state.viewMode] || 'Alternar modo');
    }
  }

  function adjustLayoutMode(options) {
    const opts = options || {};
    syncModeFlags();
    if (!state.pdfDoc) return;

    if (state.viewMode === 'continuous') {
      if (opts.rebuildContinuous !== false) {
        buildContinuousView();
      }
      return;
    }

    fitBookToWindow();
    if (opts.rerender) {
      NL.updateStaticPages({ skipSave: true });
    }
  }

  function getActiveSpreadDims() {
    const spread = NLMath.getSpread(state.currentPage, state.totalPages, state.isDoublePage, state.separateCover);
    const leftDims = spread.left ? state.pageDimsCache.get(spread.left + ':' + state.rotation) : null;
    const rightDims = spread.right ? state.pageDimsCache.get(spread.right + ':' + state.rotation) : null;
    if (leftDims && rightDims) {
      return {
        width: Math.max(leftDims.width, rightDims.width),
        height: Math.max(leftDims.height, rightDims.height)
      };
    }
    const one = rightDims || leftDims;
    if (one) return one;
    return NLMath.getRotatedDimensions(state.pageWidth, state.pageHeight, state.rotation);
  }

  function fitBookToWindow() {
    if (!state.pdfDoc || state.viewMode === 'continuous') return;

    const dims = getActiveSpreadDims();
    const availW = window.innerWidth * 0.94;
    const availH = Math.max(240, (window.innerHeight - 96) * 0.90);

    const fit = NLMath.computeFitDimensions(
      dims.width,
      dims.height,
      availW,
      availH,
      state.isDoublePage,
      state.fitMode
    );

    const singleW = fit.singleWidth;
    const renderH = fit.height;

    dom.pageRight.style.width = singleW + 'px';
    dom.pageRight.style.height = renderH + 'px';
    dom.pageLeft.style.width = singleW + 'px';
    dom.pageLeft.style.height = renderH + 'px';

    if (state.fitMode === 'width' && renderH > availH) {
      state.panY = Math.max(state.panY, -renderH * 0.6);
    }

    applyZoomTransform();
  }

  function clampPan() {
    if (state.zoom <= 1.01 && state.fitMode !== 'width') {
      state.panX = 0;
      state.panY = 0;
      return;
    }
    const maxX = Math.max(120, window.innerWidth * 0.65 * Math.max(0.4, state.zoom - 0.5));
    const maxY = Math.max(180, window.innerHeight * 0.85 * Math.max(0.5, state.zoom - 0.4));
    state.panX = NLMath.clamp(state.panX, -maxX, maxX);
    state.panY = NLMath.clamp(state.panY, -maxY, maxY);
  }

  function applyZoomTransform() {
    clampPan();
    dom.bookViewport.style.transform =
      'translate3d(' + Math.round(state.panX) + 'px, ' + Math.round(state.panY) + 'px, 0) scale(' + state.zoom.toFixed(3) + ')';
    dom.bookViewport.classList.toggle('is-zoomed', state.zoom > 1.03);
    if (dom.zoomLabel) {
      dom.zoomLabel.textContent = Math.round(state.zoom * 100) + '%';
    }
  }

  function applyZoom(options) {
    const opts = options || {};
    state.zoom = NLMath.clamp(state.zoom, 0.5, 3.0);

    if (state.viewMode === 'continuous') {
      applyContinuousZoom();
      return;
    }

    // Preview CSS instantâneo
    applyZoomTransform();

    // Re-renderização HiDPI após debounce para texto e fórmulas sempre nítidos
    if (zoomRerenderTimer) clearTimeout(zoomRerenderTimer);
    if (!opts.immediate) {
      zoomRerenderTimer = setTimeout(function () {
        if (state.pdfDoc && state.viewMode !== 'continuous') {
          NL.updateStaticPages({ skipSave: true });
        }
        NL.savePreferences();
      }, 160);
    } else if (state.pdfDoc) {
      NL.updateStaticPages({ skipSave: true });
      NL.savePreferences();
    }
  }

  function resetPan() {
    state.panX = 0;
    state.panY = 0;
    applyZoomTransform();
  }

  // -------------------- Modo Rolagem Vertical Contínua --------------------
  function destroyContinuousView() {
    if (continuousObserver) {
      continuousObserver.disconnect();
      continuousObserver = null;
    }
    continuousPages = [];
    if (dom.continuousContainer) {
      dom.continuousContainer.innerHTML = '';
    }
  }

  function getContinuousPageWidth() {
    const base = Math.min(window.innerWidth * 0.92, 920);
    return Math.round(base * NLMath.clamp(state.zoom, 0.5, 2.5));
  }

  function buildContinuousView() {
    destroyContinuousView();
    if (!state.pdfDoc || !dom.continuousContainer) return;

    const targetW = getContinuousPageWidth();
    const rotDims = NLMath.getRotatedDimensions(state.pageWidth, state.pageHeight, state.rotation);
    const estH = Math.round(targetW * (rotDims.height / rotDims.width));
    const frag = document.createDocumentFragment();
    const docGen = state.docGeneration;

    for (let i = 1; i <= state.totalPages; i++) {
      const sheet = document.createElement('article');
      sheet.className = 'continuous-page-sheet';
      sheet.dataset.page = String(i);
      sheet.style.width = targetW + 'px';
      sheet.style.minHeight = estH + 'px';

      const wrap = document.createElement('div');
      wrap.className = 'page-content-wrap';

      const canvas = document.createElement('canvas');
      canvas.className = 'page-content-canvas';

      const textLayer = document.createElement('div');
      textLayer.className = 'textLayer';
      const linkLayer = document.createElement('div');
      linkLayer.className = 'link-layer';
      const hlLayer = document.createElement('div');
      hlLayer.className = 'highlight-layer';

      wrap.appendChild(canvas);
      wrap.appendChild(textLayer);
      wrap.appendChild(hlLayer);
      wrap.appendChild(linkLayer);

      const footer = document.createElement('footer');
      footer.className = 'page-footer';
      footer.textContent = String(i);

      sheet.appendChild(wrap);
      sheet.appendChild(footer);
      frag.appendChild(sheet);

      continuousPages.push({
        page: i,
        sheet: sheet,
        wrap: wrap,
        canvas: canvas,
        textLayer: textLayer,
        linkLayer: linkLayer,
        hlLayer: hlLayer,
        renderedWidth: 0
      });
    }

    dom.continuousContainer.appendChild(frag);

    continuousObserver = new IntersectionObserver(function (entries) {
      if (!state.pdfDoc || state.docGeneration !== docGen) return;
      entries.forEach(function (entry) {
        const p = parseInt(entry.target.dataset.page, 10);
        const rec = continuousPages[p - 1];
        if (!rec) return;
        if (entry.isIntersecting) {
          renderContinuousPage(rec);
        }
      });
      updateCurrentPageFromScroll();
    }, {
      root: dom.continuousContainer,
      rootMargin: '400px 0px 400px 0px',
      threshold: [0.05, 0.5]
    });

    continuousPages.forEach(function (rec) {
      continuousObserver.observe(rec.sheet);
    });

    dom.continuousContainer.onscroll = function () {
      updateCurrentPageFromScroll();
    };

    scrollToContinuousPage(state.currentPage, true);
  }

  let scrollSyncTimer = null;
  function updateCurrentPageFromScroll() {
    if (state.viewMode !== 'continuous' || !continuousPages.length) return;
    if (scrollSyncTimer) return;
    scrollSyncTimer = setTimeout(function () {
      scrollSyncTimer = null;
      const containerRect = dom.continuousContainer.getBoundingClientRect();
      const targetY = containerRect.top + containerRect.height * 0.35;
      let bestPage = state.currentPage;
      let bestDist = Infinity;
      for (let i = 0; i < continuousPages.length; i++) {
        const rect = continuousPages[i].sheet.getBoundingClientRect();
        const dist = rect.top <= targetY && rect.bottom >= targetY
          ? 0
          : Math.min(Math.abs(rect.top - targetY), Math.abs(rect.bottom - targetY));
        if (dist < bestDist) {
          bestDist = dist;
          bestPage = continuousPages[i].page;
        }
        if (dist === 0) break;
      }
      if (bestPage !== state.currentPage) {
        state.currentPage = bestPage;
        NL.updateControls();
        NL.savePreferences();
      }
    }, 100);
  }

  async function renderContinuousPage(rec) {
    const targetW = getContinuousPageWidth();
    if (rec.renderedWidth === targetW && rec.canvas.width > 0) {
      if (NL.layers) NL.layers.refreshHighlightsForPage(rec.page, rec.hlLayer);
      return;
    }
    rec.renderedWidth = targetW;
    const dims = await NL.getPageBaseDims(rec.page);
    const estH = Math.round(targetW * (dims.height / dims.width));
    rec.sheet.style.width = targetW + 'px';
    rec.sheet.style.minHeight = (estH + 30) + 'px';
    rec.wrap.style.width = targetW + 'px';
    rec.wrap.style.height = estH + 'px';

    const info = await NL.renderPageToCanvas(rec.page, rec.canvas, {
      width: targetW,
      height: estH,
      skipCache: true,
      silent: true
    });
    if (info && NL.layers) {
      NL.layers.renderOverlaysForSlot(rec.page, info, rec.textLayer, rec.linkLayer, rec.hlLayer);
    }
  }

  function applyContinuousZoom() {
    if (!continuousPages.length) return;
    const targetW = getContinuousPageWidth();
    const rotDims = NLMath.getRotatedDimensions(state.pageWidth, state.pageHeight, state.rotation);
    const estH = Math.round(targetW * (rotDims.height / rotDims.width));
    continuousPages.forEach(function (rec) {
      rec.sheet.style.width = targetW + 'px';
      rec.sheet.style.minHeight = (estH + 30) + 'px';
      rec.renderedWidth = 0;
    });
    if (dom.zoomLabel) dom.zoomLabel.textContent = Math.round(state.zoom * 100) + '%';
    if (zoomRerenderTimer) clearTimeout(zoomRerenderTimer);
    zoomRerenderTimer = setTimeout(function () {
      renderContinuousVisible(false);
      NL.savePreferences();
    }, 180);
  }

  function scrollToContinuousPage(pageNum, instant) {
    const rec = continuousPages[pageNum - 1];
    if (!rec || !dom.continuousContainer) return;
    rec.sheet.scrollIntoView({ behavior: instant ? 'auto' : 'smooth', block: 'start' });
  }

  async function renderContinuousVisible(scrollToCurrent) {
    if (state.viewMode !== 'continuous') return;
    if (!continuousPages.length) {
      buildContinuousView();
      return;
    }
    if (scrollToCurrent) {
      scrollToContinuousPage(state.currentPage, true);
    }
    const cRect = dom.continuousContainer.getBoundingClientRect();
    const tasks = [];
    continuousPages.forEach(function (rec) {
      const r = rec.sheet.getBoundingClientRect();
      if (r.bottom >= cRect.top - 500 && r.top <= cRect.bottom + 500) {
        tasks.push(renderContinuousPage(rec));
      }
    });
    await Promise.all(tasks);
  }

  function refreshAllVisibleHighlights() {
    if (state.viewMode === 'continuous') {
      continuousPages.forEach(function (rec) {
        if (rec.renderedWidth > 0 && NL.layers) {
          NL.layers.refreshHighlightsForPage(rec.page, rec.hlLayer);
        }
      });
      return;
    }
    const spread = NLMath.getSpread(state.currentPage, state.totalPages, state.isDoublePage, state.separateCover);
    if (NL.layers) {
      if (spread.left) NL.layers.refreshHighlightsForPage(spread.left, dom.highlightLayerLeft);
      if (spread.right) NL.layers.refreshHighlightsForPage(spread.right, dom.highlightLayerRight);
    }
  }

  NL.adjustLayoutMode = adjustLayoutMode;
  NL.fitBookToWindow = fitBookToWindow;
  NL.applyZoom = applyZoom;
  NL.applyZoomTransform = applyZoomTransform;
  NL.resetPan = resetPan;
  NL.buildContinuousView = buildContinuousView;
  NL.destroyContinuousView = destroyContinuousView;
  NL.renderContinuousVisible = renderContinuousVisible;
  NL.scrollToContinuousPage = scrollToContinuousPage;
  NL.refreshAllVisibleHighlights = refreshAllVisibleHighlights;
})();
