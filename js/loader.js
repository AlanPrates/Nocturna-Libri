/* ==========================================================================
   Nocturna Libri - Carregamento do documento PDF
   ========================================================================== */
(function () {
  'use strict';

  const NL = window.NL;
  const state = NL.state;
  const dom = NL.dom;

  async function handleFileSelected(file) {
    if (!file) return;

    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      NL.showToast('Não foi possível abrir este documento. Verifique se o arquivo é um PDF válido.');
      return;
    }

    NL.showLoading('Abrindo seu livro...');
    state.isDemoBook = false;
    state.currentFileHash = file.name + '_' + file.size;

    try {
      const arrayBuffer = await file.arrayBuffer();
      const loadingTask = pdfjsLib.getDocument({
        data: arrayBuffer,
        cMapPacked: true
      });

      state.pdfDoc = await loadingTask.promise;
      state.totalPages = state.pdfDoc.numPages;

      const page1 = await state.pdfDoc.getPage(1);
      const vp = page1.getViewport({ scale: 1.0 });
      state.pageWidth = vp.width;
      state.pageHeight = vp.height;

      await onPdfReady();
    } catch (error) {
      NL.hideLoading();
      NL.showToast('Não foi possível abrir este documento: ' + (error.message || 'Verifique se o arquivo é um PDF válido.'));
    }
  }

  function loadDemoBook() {
    NL.showLoading('Preparando as páginas de demonstração...');
    state.isDemoBook = true;
    state.currentFileHash = 'demo_book_default';

    state.pdfDoc = {
      isCustomDemo: true,
      numPages: 8,
      getPage: async (num) => ({
        getViewport: ({ scale }) => ({ width: 595 * scale, height: 842 * scale }),
        render: ({ canvasContext, viewport }) => {
          const ctx = canvasContext;
          const w = viewport.width;
          const h = viewport.height;
          ctx.fillStyle = '#faf6ee';
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = 'rgba(207, 168, 99, 0.4)';
          ctx.lineWidth = 2;
          ctx.strokeRect(30, 30, w - 60, h - 60);

          ctx.textAlign = 'center';
          ctx.fillStyle = '#22120b';
          ctx.font = 'bold ' + (24 * (w / 595)) + 'px Georgia, serif';
          ctx.fillText('NOCTURNA LIBRI', w / 2, h * 0.2);

          ctx.fillStyle = '#cfa863';
          ctx.font = 'italic ' + (16 * (w / 595)) + 'px Georgia, serif';
          ctx.fillText('Demonstração da Experiência de Leitura', w / 2, h * 0.27);

          ctx.fillStyle = '#3a2316';
          ctx.font = (16 * (w / 595)) + 'px Georgia, serif';
          ctx.fillText('Página ' + num + ' de 8', w / 2, h * 0.5);

          ctx.font = 'italic ' + (14 * (w / 595)) + 'px Georgia, serif';
          ctx.fillStyle = '#6a5342';
          ctx.fillText('Clique nas bordas da página para folhear.', w / 2, h * 0.6);
          ctx.fillText('Use "Abrir PDF" para carregar seus próprios livros.', w / 2, h * 0.66);

          return { promise: Promise.resolve() };
        }
      })
    };

    state.totalPages = 8;
    state.pageWidth = 595;
    state.pageHeight = 842;
    onPdfReady();
  }

  async function onPdfReady() {
    dom.welcomeScreen.classList.add('hidden');
    dom.bookStage.classList.add('active');
    dom.controlBarWrapper.classList.remove('hidden');

    NL.adjustLayoutMode();

    const saved = NL.loadPreferences(state.currentFileHash);

    state.currentPage = 1;
    await NL.updateStaticPages();

    NL.hideLoading();

    if (saved && saved.page && saved.page > 1 && saved.page <= state.totalPages) {
      dom.resumeMessage.textContent = 'Deseja continuar da página ' + saved.page + ' de ' + state.totalPages + '?';
      dom.resumeDialog.classList.add('show');

      dom.btnResumeYes.onclick = async () => {
        dom.resumeDialog.classList.remove('show');
        NL.goToPage(saved.page);
      };
      dom.btnResumeNo.onclick = () => {
        dom.resumeDialog.classList.remove('show');
        NL.goToPage(1);
      };
    }

    NL.generateThumbnails();
  }

  NL.handleFileSelected = handleFileSelected;
  NL.loadDemoBook = loadDemoBook;
  NL.onPdfReady = onPdfReady;
})();
