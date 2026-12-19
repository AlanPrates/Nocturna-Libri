/* ==========================================================================
   Nocturna Libri - Animação 3D de virada de página (sincronizada via animationend)
   ========================================================================== */
(function () {
  'use strict';

  const NL = window.NL;
  const NLMath = window.NLMath;
  const state = NL.state;
  const dom = NL.dom;

  function waitForFlipEnd(flipper, fallbackMs) {
    return new Promise(function (resolve) {
      let done = false;
      function finish() {
        if (done) return;
        done = true;
        flipper.removeEventListener('animationend', onEnd);
        clearTimeout(timer);
        resolve();
      }
      function onEnd(e) {
        if (e.target === flipper) finish();
      }
      flipper.addEventListener('animationend', onEnd);
      const timer = setTimeout(finish, fallbackMs || 720);
    });
  }

  async function turnPageNext() {
    if (state.isFlipping || !state.pdfDoc) return;

    const targetPage = NLMath.getNextPage(state.currentPage, state.totalPages, state.isDoublePage, state.separateCover);
    if (targetPage === state.currentPage) return;

    if (state.viewMode === 'continuous' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      goToPage(targetPage);
      return;
    }

    state.isFlipping = true;
    const docGen = state.docGeneration;

    const flipper = dom.pageFlipper;
    const frontCanvas = dom.canvasFlipperFront;
    const backCanvas = dom.canvasFlipperBack;
    const frontFooter = dom.footerFlipperFront;
    const backFooter = dom.footerFlipperBack;

    const singleW = dom.pageRight.offsetWidth || 400;
    const singleH = dom.pageRight.offsetHeight || 600;
    flipper.style.width = singleW + 'px';
    flipper.style.height = singleH + 'px';

    try {
      const currentSpread = NLMath.getSpread(state.currentPage, state.totalPages, state.isDoublePage, state.separateCover);
      const nextSpread = NLMath.getSpread(targetPage, state.totalPages, state.isDoublePage, state.separateCover);
      const renderTasks = [];

      if (state.isDoublePage) {
        const frontPage = currentSpread.right || 0;
        const backPage = nextSpread.left || 0;
        const revealRight = nextSpread.right || 0;

        frontFooter.textContent = frontPage ? String(frontPage) : '';
        backFooter.textContent = backPage ? String(backPage) : '';
        renderTasks.push(frontPage ? NL.renderPageToCanvas(frontPage, frontCanvas, { silent: true }) : Promise.resolve(NL.clearCanvas(frontCanvas)));
        renderTasks.push(backPage ? NL.renderPageToCanvas(backPage, backCanvas, { silent: true }) : Promise.resolve(NL.clearCanvas(backCanvas)));

        await Promise.all(renderTasks);
        if (state.docGeneration !== docGen) return;

        // Prepara a nova página direita sob a folha antes de iniciar a rotação
        dom.footerRight.textContent = revealRight ? String(revealRight) : '';
        dom.pageRight.classList.toggle('empty-cover', !revealRight);
        if (revealRight) {
          await NL.renderPageToCanvas(revealRight, dom.canvasRight, { silent: true });
        } else {
          NL.clearCanvas(dom.canvasRight);
        }
      } else {
        frontFooter.textContent = String(state.currentPage);
        backFooter.textContent = String(targetPage);
        await Promise.all([
          NL.renderPageToCanvas(state.currentPage, frontCanvas, { silent: true }),
          NL.renderPageToCanvas(targetPage, backCanvas, { silent: true })
        ]);
        if (state.docGeneration !== docGen) return;
        dom.footerRight.textContent = String(targetPage);
        await NL.renderPageToCanvas(targetPage, dom.canvasRight, { silent: true });
      }

      if (state.docGeneration !== docGen) return;
      flipper.className = 'page-flipper active flipping-next';
      await waitForFlipEnd(flipper, 760);

      flipper.className = 'page-flipper';
      if (state.docGeneration !== docGen) return;
      state.currentPage = targetPage;
      await NL.updateStaticPages();
    } finally {
      flipper.className = 'page-flipper';
      state.isFlipping = false;
    }
  }

  async function turnPagePrev() {
    if (state.isFlipping || !state.pdfDoc) return;

    const targetPage = NLMath.getPrevPage(state.currentPage, state.totalPages, state.isDoublePage, state.separateCover);
    if (targetPage === state.currentPage) return;

    if (state.viewMode === 'continuous' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      goToPage(targetPage);
      return;
    }

    state.isFlipping = true;
    const docGen = state.docGeneration;

    const flipper = dom.pageFlipper;
    const frontCanvas = dom.canvasFlipperFront;
    const backCanvas = dom.canvasFlipperBack;
    const frontFooter = dom.footerFlipperFront;
    const backFooter = dom.footerFlipperBack;

    const singleW = dom.pageLeft.offsetWidth || dom.pageRight.offsetWidth || 400;
    const singleH = dom.pageLeft.offsetHeight || dom.pageRight.offsetHeight || 600;
    flipper.style.width = singleW + 'px';
    flipper.style.height = singleH + 'px';

    try {
      const currentSpread = NLMath.getSpread(state.currentPage, state.totalPages, state.isDoublePage, state.separateCover);
      const prevSpread = NLMath.getSpread(targetPage, state.totalPages, state.isDoublePage, state.separateCover);

      if (state.isDoublePage) {
        const frontPage = currentSpread.left || 0;
        const backPage = prevSpread.right || 0;
        const revealLeft = prevSpread.left || 0;

        frontFooter.textContent = frontPage ? String(frontPage) : '';
        backFooter.textContent = backPage ? String(backPage) : '';
        await Promise.all([
          frontPage ? NL.renderPageToCanvas(frontPage, frontCanvas, { silent: true }) : Promise.resolve(NL.clearCanvas(frontCanvas)),
          backPage ? NL.renderPageToCanvas(backPage, backCanvas, { silent: true }) : Promise.resolve(NL.clearCanvas(backCanvas))
        ]);
        if (state.docGeneration !== docGen) return;

        dom.footerLeft.textContent = revealLeft ? String(revealLeft) : '';
        dom.pageLeft.classList.toggle('empty-cover', !revealLeft);
        if (revealLeft) {
          await NL.renderPageToCanvas(revealLeft, dom.canvasLeft, { silent: true });
        } else {
          NL.clearCanvas(dom.canvasLeft);
        }
      } else {
        frontFooter.textContent = String(state.currentPage);
        backFooter.textContent = String(targetPage);
        await Promise.all([
          NL.renderPageToCanvas(state.currentPage, frontCanvas, { silent: true }),
          NL.renderPageToCanvas(targetPage, backCanvas, { silent: true })
        ]);
        if (state.docGeneration !== docGen) return;
        dom.footerRight.textContent = String(targetPage);
        await NL.renderPageToCanvas(targetPage, dom.canvasRight, { silent: true });
      }

      if (state.docGeneration !== docGen) return;
      flipper.className = 'page-flipper active flipping-prev';
      await waitForFlipEnd(flipper, 760);

      flipper.className = 'page-flipper';
      if (state.docGeneration !== docGen) return;
      state.currentPage = targetPage;
      await NL.updateStaticPages();
    } finally {
      flipper.className = 'page-flipper';
      state.isFlipping = false;
    }
  }

  function goToPage(pageNumber) {
    if (!state.pdfDoc) return;
    const clamped = NLMath.clamp(Math.floor(pageNumber || 1), 1, state.totalPages);
    state.currentPage = clamped;
    if (state.viewMode === 'continuous' && NL.scrollToContinuousPage) {
      NL.scrollToContinuousPage(clamped, false);
      NL.updateControls();
      NL.savePreferences();
      return;
    }
    NL.fitBookToWindow();
    NL.updateStaticPages();
  }

  NL.turnPageNext = turnPageNext;
  NL.turnPagePrev = turnPagePrev;
  NL.goToPage = goToPage;
})();
