/* ==========================================================================
   Nocturna Libri - Ajuste de layout & dimensionamento
   ========================================================================== */
(function () {
  'use strict';

  const NL = window.NL;
  const state = NL.state;
  const dom = NL.dom;

  function adjustLayoutMode() {
    const isNarrow = window.innerWidth <= 820;
    state.isDoublePage = !isNarrow;

    if (!state.isDoublePage) {
      dom.pageLeft.style.display = 'none';
    } else {
      dom.pageLeft.style.display = 'flex';
    }

    fitBookToWindow();
  }

  function fitBookToWindow() {
    if (!state.pdfDoc) return;

    const availW = window.innerWidth * 0.94;
    const availH = (window.innerHeight - 90) * 0.90;

    const targetAspect = state.isDoublePage
      ? (state.pageWidth * 2) / state.pageHeight
      : state.pageWidth / state.pageHeight;

    let renderH = availH;
    let renderW = renderH * targetAspect;

    if (renderW > availW) {
      renderW = availW;
      renderH = renderW / targetAspect;
    }

    const singlePageW = state.isDoublePage ? renderW / 2 : renderW;

    dom.pageRight.style.width = singlePageW + 'px';
    dom.pageRight.style.height = renderH + 'px';
    dom.pageLeft.style.width = singlePageW + 'px';
    dom.pageLeft.style.height = renderH + 'px';

    applyZoom();
  }

  function applyZoom() {
    dom.bookViewport.style.transform = 'scale(' + state.zoom + ')';
  }

  NL.adjustLayoutMode = adjustLayoutMode;
  NL.fitBookToWindow = fitBookToWindow;
  NL.applyZoom = applyZoom;
})();
