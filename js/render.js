/* ==========================================================================
   Nocturna Libri - Renderização de páginas
   ========================================================================== */
(function () {
  'use strict';

  const NL = window.NL;
  const state = NL.state;
  const dom = NL.dom;
  const activeRenderTasks = NL.activeRenderTasks;

  async function renderPageToCanvas(pageNumber, canvas) {
    if (!state.pdfDoc || pageNumber < 1 || pageNumber > state.totalPages) {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const prevTask = activeRenderTasks.get(canvas);
    if (prevTask) {
      try {
        prevTask.cancel();
      } catch (e) {}
    }

    try {
      const page = await state.pdfDoc.getPage(pageNumber);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      const clientW = canvas.clientWidth || parseFloat(dom.pageRight.style.width) || 400;
      const clientH = canvas.clientHeight || (parseFloat(dom.pageRight.style.height) - 30) || 600;

      const baseVp = page.getViewport({ scale: 1.0 });
      const scaleW = clientW / baseVp.width;
      const scaleH = clientH / baseVp.height;
      const fitScale = Math.min(scaleW, scaleH) * dpr;

      const viewport = page.getViewport({ scale: Math.max(0.2, fitScale) });

      canvas.width = viewport.width;
      canvas.height = viewport.height;

      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const renderContext = {
        canvasContext: ctx,
        viewport: viewport
      };

      const renderTask = page.render(renderContext);
      activeRenderTasks.set(canvas, renderTask);
      await renderTask.promise;
    } catch (err) {
      if (err && err.name === 'RenderingCancelledException') {
        return;
      }
    }
  }

  async function updateStaticPages() {
    if (!state.pdfDoc) return;

    if (state.isDoublePage) {
      let leftNum = 0;
      let rightNum = 0;

      if (state.currentPage === 1) {
        leftNum = 0;
        rightNum = 1;
      } else {
        leftNum = (state.currentPage % 2 === 0) ? state.currentPage : state.currentPage - 1;
        rightNum = leftNum + 1;
      }

      const renderPromises = [];

      if (leftNum >= 1) {
        dom.pageLeft.classList.remove('empty-cover');
        dom.footerLeft.textContent = leftNum;
        renderPromises.push(renderPageToCanvas(leftNum, dom.canvasLeft));
      } else {
        dom.pageLeft.classList.add('empty-cover');
        dom.footerLeft.textContent = '';
        const ctx = dom.canvasLeft.getContext('2d');
        ctx.clearRect(0, 0, dom.canvasLeft.width, dom.canvasLeft.height);
      }

      if (rightNum <= state.totalPages) {
        dom.pageRight.classList.remove('empty-cover');
        dom.footerRight.textContent = rightNum;
        renderPromises.push(renderPageToCanvas(rightNum, dom.canvasRight));
      } else {
        dom.pageRight.classList.add('empty-cover');
        dom.footerRight.textContent = '';
        const ctx = dom.canvasRight.getContext('2d');
        ctx.clearRect(0, 0, dom.canvasRight.width, dom.canvasRight.height);
      }

      await Promise.all(renderPromises);
    } else {
      dom.pageRight.classList.remove('empty-cover');
      dom.footerRight.textContent = state.currentPage;
      await renderPageToCanvas(state.currentPage, dom.canvasRight);
    }

    updateControls();
    NL.savePreferences();
  }

  function updateControls() {
    const current = state.currentPage;
    const total = state.totalPages;

    dom.labelPageCounter.textContent = 'Página ' + current + ' de ' + total;
    dom.inputJumpPage.value = current;
    dom.inputJumpPage.max = total;

    dom.btnPrev.disabled = current <= 1;
    dom.btnNext.disabled = current >= total;

    const percent = Math.min(100, Math.round((current / total) * 100));
    dom.progressFill.style.width = percent + '%';

    const activeCard = dom.thumbnailsGrid.querySelector('.thumbnail-card.active');
    if (activeCard) activeCard.classList.remove('active');
    const nextActive = dom.thumbnailsGrid.querySelector('[data-page="' + current + '"]');
    if (nextActive) {
      nextActive.classList.add('active');
      nextActive.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  NL.renderPageToCanvas = renderPageToCanvas;
  NL.updateStaticPages = updateStaticPages;
  NL.updateControls = updateControls;
})();
