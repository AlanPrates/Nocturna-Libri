/* ==========================================================================
   Nocturna Libri - Animação 3D de virada de página
   ========================================================================== */
(function () {
  'use strict';

  const NL = window.NL;
  const state = NL.state;
  const dom = NL.dom;

  async function turnPageNext() {
    if (state.isFlipping || !state.pdfDoc) return;
    if (state.currentPage >= state.totalPages) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      NL.goToPage(state.isDoublePage ? (state.currentPage === 1 ? 2 : state.currentPage + 2) : state.currentPage + 1);
      return;
    }

    state.isFlipping = true;

    const flipper = dom.pageFlipper;
    const frontCanvas = dom.canvasFlipperFront;
    const backCanvas = dom.canvasFlipperBack;
    const frontFooter = dom.footerFlipperFront;
    const backFooter = dom.footerFlipperBack;

    const singleW = dom.pageRight.offsetWidth;
    const singleH = dom.pageRight.offsetHeight;

    flipper.style.width = singleW + 'px';
    flipper.style.height = singleH + 'px';

    let targetPage = state.currentPage;

    if (state.isDoublePage) {
      if (state.currentPage === 1) {
        frontFooter.textContent = 1;
        await NL.renderPageToCanvas(1, frontCanvas);

        backFooter.textContent = 2;
        await NL.renderPageToCanvas(2, backCanvas);

        dom.footerRight.textContent = 3 <= state.totalPages ? 3 : '';
        NL.renderPageToCanvas(3, dom.canvasRight);
        targetPage = 2;
      } else {
        const currentRight = (state.currentPage % 2 === 0) ? state.currentPage + 1 : state.currentPage;
        const nextLeft = currentRight + 1;
        const nextRight = currentRight + 2;

        frontFooter.textContent = currentRight <= state.totalPages ? currentRight : '';
        await NL.renderPageToCanvas(currentRight, frontCanvas);

        backFooter.textContent = nextLeft <= state.totalPages ? nextLeft : '';
        await NL.renderPageToCanvas(nextLeft, backCanvas);

        dom.footerRight.textContent = nextRight <= state.totalPages ? nextRight : '';
        NL.renderPageToCanvas(nextRight, dom.canvasRight);
        targetPage = nextLeft;
      }
    } else {
      targetPage = state.currentPage + 1;
      frontFooter.textContent = state.currentPage;
      await NL.renderPageToCanvas(state.currentPage, frontCanvas);

      backFooter.textContent = targetPage;
      await NL.renderPageToCanvas(targetPage, backCanvas);

      dom.footerRight.textContent = targetPage;
      NL.renderPageToCanvas(targetPage, dom.canvasRight);
    }

    flipper.className = 'page-flipper active flipping-next';

    setTimeout(() => {
      flipper.className = 'page-flipper';
      state.currentPage = Math.min(state.totalPages, targetPage);
      NL.updateStaticPages();
      state.isFlipping = false;
    }, 640);
  }

  async function turnPagePrev() {
    if (state.isFlipping || !state.pdfDoc) return;
    if (state.currentPage <= 1) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      NL.goToPage(state.isDoublePage ? Math.max(1, state.currentPage - 2) : state.currentPage - 1);
      return;
    }

    state.isFlipping = true;

    const flipper = dom.pageFlipper;
    const frontCanvas = dom.canvasFlipperFront;
    const backCanvas = dom.canvasFlipperBack;
    const frontFooter = dom.footerFlipperFront;
    const backFooter = dom.footerFlipperBack;

    const singleW = dom.pageLeft.offsetWidth || dom.pageRight.offsetWidth;
    const singleH = dom.pageLeft.offsetHeight || dom.pageRight.offsetHeight;

    flipper.style.width = singleW + 'px';
    flipper.style.height = singleH + 'px';

    let targetPage = state.currentPage;

    if (state.isDoublePage) {
      if (state.currentPage <= 3) {
        targetPage = 1;
        frontFooter.textContent = 2;
        await NL.renderPageToCanvas(2, frontCanvas);

        backFooter.textContent = 1;
        await NL.renderPageToCanvas(1, backCanvas);

        dom.footerLeft.textContent = '';
        const ctx = dom.canvasLeft.getContext('2d');
        ctx.clearRect(0, 0, dom.canvasLeft.width, dom.canvasLeft.height);
      } else {
        const currentLeft = (state.currentPage % 2 === 0) ? state.currentPage : state.currentPage - 1;
        const prevRight = currentLeft - 1;
        const prevLeft = currentLeft - 2;

        targetPage = Math.max(1, prevLeft);

        frontFooter.textContent = currentLeft;
        await NL.renderPageToCanvas(currentLeft, frontCanvas);

        backFooter.textContent = prevRight;
        await NL.renderPageToCanvas(prevRight, backCanvas);

        dom.footerLeft.textContent = prevLeft >= 1 ? prevLeft : '';
        NL.renderPageToCanvas(prevLeft, dom.canvasLeft);
      }
    } else {
      targetPage = state.currentPage - 1;
      frontFooter.textContent = state.currentPage;
      await NL.renderPageToCanvas(state.currentPage, frontCanvas);

      backFooter.textContent = targetPage;
      await NL.renderPageToCanvas(targetPage, backCanvas);

      dom.footerRight.textContent = targetPage;
      NL.renderPageToCanvas(targetPage, dom.canvasRight);
    }

    flipper.className = 'page-flipper active flipping-prev';

    setTimeout(() => {
      flipper.className = 'page-flipper';
      state.currentPage = Math.max(1, targetPage);
      NL.updateStaticPages();
      state.isFlipping = false;
    }, 640);
  }

  function goToPage(pageNumber) {
    if (!state.pdfDoc) return;
    const clamped = Math.max(1, Math.min(state.totalPages, pageNumber));
    state.currentPage = clamped;
    NL.updateStaticPages();
  }

  NL.turnPageNext = turnPageNext;
  NL.turnPagePrev = turnPagePrev;
  NL.goToPage = goToPage;
})();
