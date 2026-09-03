/* ==========================================================================
   Nocturna Libri - Miniaturas visuais das páginas
   ========================================================================== */
(function () {
  'use strict';

  const NL = window.NL;
  const state = NL.state;
  const dom = NL.dom;

  async function generateThumbnails() {
    dom.thumbnailsGrid.innerHTML = '';
    if (!state.pdfDoc) return;

    const frag = document.createDocumentFragment();

    for (let i = 1; i <= state.totalPages; i++) {
      const card = document.createElement('div');
      card.className = 'thumbnail-card ' + (i === state.currentPage ? 'active' : '');
      card.dataset.page = i;
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');
      card.setAttribute('aria-label', 'Ir para a página ' + i);

      const canvas = document.createElement('canvas');
      canvas.className = 'thumb-canvas';
      canvas.width = 110;
      canvas.height = 150;

      const num = document.createElement('span');
      num.className = 'thumb-page-num';
      num.textContent = 'Pág. ' + i;

      card.appendChild(canvas);
      card.appendChild(num);

      card.onclick = () => {
        NL.goToPage(i);
        closeThumbnails();
      };

      frag.appendChild(card);

      setTimeout(async () => {
        try {
          const page = await state.pdfDoc.getPage(i);
          const baseVp = page.getViewport({ scale: 1.0 });
          const vp = page.getViewport({ scale: 110 / baseVp.width });
          canvas.width = vp.width;
          canvas.height = vp.height;
          page.render({
            canvasContext: canvas.getContext('2d'),
            viewport: vp
          });
        } catch (e) {}
      }, i * 30);
    }

    dom.thumbnailsGrid.appendChild(frag);
  }

  function openThumbnails() {
    dom.thumbnailsDrawer.classList.add('open');
    dom.drawerBackdrop.classList.add('active');
  }

  function closeThumbnails() {
    dom.thumbnailsDrawer.classList.remove('open');
    dom.drawerBackdrop.classList.remove('active');
  }

  NL.generateThumbnails = generateThumbnails;
  NL.openThumbnails = openThumbnails;
  NL.closeThumbnails = closeThumbnails;
})();
