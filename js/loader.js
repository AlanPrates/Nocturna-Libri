/* ==========================================================================
   Nocturna Libri - Carregamento do documento PDF (Worker real / fallback file://)
   ========================================================================== */
(function () {
  'use strict';

  const NL = window.NL;
  const NLCollabLogic = window.NLCollabLogic;
  const state = NL.state;
  const dom = NL.dom;

  let workerConfigured = false;
  let fallbackWorkerScriptPromise = null;

  async function ensurePdfWorker() {
    if (workerConfigured || typeof pdfjsLib === 'undefined') return;
    workerConfigured = true;

    const isFileProtocol = typeof location !== 'undefined' && location.protocol === 'file:';
    if (!isFileProtocol) {
      // Em http:/https: usa Web Worker real fora da thread principal
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'js/vendor/pdf.worker.js';
      return;
    }

    // Em file://, navegadores bloqueiam Worker local por CORS; carrega o script
    // fallback sob demanda apenas quando o usuário abre um PDF
    if (!window.pdfjsWorker && !fallbackWorkerScriptPromise) {
      fallbackWorkerScriptPromise = new Promise(function (resolve, reject) {
        const script = document.createElement('script');
        script.src = 'js/vendor/pdf.worker.js';
        script.async = true;
        script.onload = resolve;
        script.onerror = function () { reject(new Error('Falha ao carregar worker local do PDF.js.')); };
        document.head.appendChild(script);
      });
    }
    if (fallbackWorkerScriptPromise) {
      await fallbackWorkerScriptPromise;
    }
  }

  async function cleanupCurrentDocument() {
    state.docGeneration += 1;

    if (NL.stopThumbnailsWork) NL.stopThumbnailsWork();
    if (NL.destroyContinuousView) NL.destroyContinuousView();
    if (NL.clearPageCache) NL.clearPageCache();
    if (NL.search) NL.search.resetSearchIndex();
    if (NL.layers) NL.layers.hideSelectionPopover();
    if (NL.tts && NL.tts.stop) NL.tts.stop();

    if (dom.thumbnailsDrawer) dom.thumbnailsDrawer.classList.remove('open');
    if (dom.drawerBackdrop) dom.drawerBackdrop.classList.remove('active');
    if (dom.quickJumpPopover) dom.quickJumpPopover.classList.remove('active');
    if (dom.resumeDialog) dom.resumeDialog.classList.remove('show');
    if (dom.passwordDialog) dom.passwordDialog.classList.remove('show');

    state.pageDimsCache.clear();
    state.isFlipping = false;
    state.panX = 0;
    state.panY = 0;
    state.zoom = 1.0;
    state.rotation = 0;

    if (state.pdfDoc) {
      const oldDoc = state.pdfDoc;
      state.pdfDoc = null;
      if (typeof oldDoc.destroy === 'function') {
        try { await oldDoc.destroy(); } catch (e) {}
      }
    }
  }

  function promptForPassword(isWrongPassword) {
    return new Promise(function (resolve) {
      if (!dom.passwordDialog || !dom.passwordForm || !dom.passwordInput) {
        resolve(null);
        return;
      }
      dom.passwordInput.value = '';
      if (dom.passwordError) {
        dom.passwordError.textContent = isWrongPassword
          ? 'Senha incorreta. Tente novamente.'
          : 'Este PDF é protegido por senha.';
      }
      dom.passwordDialog.classList.add('show');
      setTimeout(function () { dom.passwordInput.focus(); }, 30);

      function cleanup(result) {
        dom.passwordDialog.classList.remove('show');
        dom.passwordForm.onsubmit = null;
        dom.btnPasswordCancel.onclick = null;
        resolve(result);
      }

      dom.passwordForm.onsubmit = function (e) {
        e.preventDefault();
        cleanup(dom.passwordInput.value);
      };
      dom.btnPasswordCancel.onclick = function () {
        cleanup(null);
      };
    });
  }

  async function computeSafeDocHash(arrayBuffer) {
    const fn = NL.computePdfHash || NL.computePdfFingerprint;
    if (typeof fn === 'function') {
      return await fn(arrayBuffer);
    }
    // Fallback embutido caso o módulo doc-hash.js esteja em cache antigo ou bloqueado
    const bytes = new Uint8Array(arrayBuffer);
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
      try {
        const digest = await crypto.subtle.digest('SHA-256', bytes);
        return 'sha256_' + Array.from(new Uint8Array(digest)).map(function (b) {
          return b.toString(16).padStart(2, '0');
        }).join('');
      } catch (e) {}
    }
    let h = 0x811c9dc5;
    const step = Math.max(1, Math.floor(bytes.length / 65536));
    for (let i = 0; i < bytes.length; i += step) {
      h ^= bytes[i];
      h = Math.imul(h, 0x01000193);
    }
    return 'f_' + bytes.byteLength.toString(16) + '_' + (h >>> 0).toString(16).padStart(8, '0');
  }

  async function openArrayBufferDocument(arrayBuffer, meta) {
    await ensurePdfWorker();
    await cleanupCurrentDocument();

    const fileName = (meta && meta.title) || 'Documento.pdf';
    const fileSize = (meta && meta.fileSize) || arrayBuffer.byteLength;
    const hash = (meta && meta.hash) || await computeSafeDocHash(arrayBuffer);

    state.isDemoBook = false;
    state.currentTitle = fileName;
    state.currentFileSize = fileSize;
    state.currentFileHash = hash;
    state.legacyFileKey = fileName + '_' + fileSize;
    state.currentArrayBuffer = arrayBuffer.slice(0);

    let password;
    let pdfDoc = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const params = {
          data: arrayBuffer.slice(0),
          cMapPacked: true,
          isEvalSupported: false
        };
        if (password !== undefined) params.password = password;
        const loadingTask = pdfjsLib.getDocument(params);
        pdfDoc = await loadingTask.promise;
        break;
      } catch (err) {
        if (err && err.name === 'PasswordException') {
          NL.hideLoading();
          const isWrong = err.code === 2;
          const entered = await promptForPassword(isWrong);
          if (entered === null) {
            throw new Error('CANCELLED_PASSWORD');
          }
          password = entered;
          NL.showLoading('Desbloqueando documento...');
          continue;
        }
        throw err;
      }
    }

    if (!pdfDoc) {
      throw new Error('Não foi possível desbloquear o documento.');
    }

    state.pdfDoc = pdfDoc;
    state.totalPages = pdfDoc.numPages;

    const page1 = await pdfDoc.getPage(1);
    const vp = page1.getViewport({ scale: 1.0 });
    state.pageWidth = vp.width;
    state.pageHeight = vp.height;
    state.pageDimsCache.set('1:0', { width: vp.width, height: vp.height });

    const AUTO_CACHE_MAX_BYTES = 50 * 1024 * 1024; // 50 MB por PDF
    if (NL.storage && state.settings.autoSavePdfOffline !== false && !(meta && meta.fromCache)) {
      if (state.currentArrayBuffer.byteLength <= AUTO_CACHE_MAX_BYTES) {
        NL.storage.saveCachedPdf(hash, fileName, state.currentArrayBuffer).catch(function () {});
      } else {
        NL.showToast('PDF muito grande (>50 MB) para cache automático. Use "Salvar p/ Continuar" para guardar offline.', 'info', 5200);
      }
    }

    await onPdfReady({ autoResume: Boolean(meta && meta.autoResume) });
    captureBookCoverThumbnail(hash, page1);
  }

  async function captureBookCoverThumbnail(hash, page1) {
    if (!NL.storage || !page1 || !hash) return;
    try {
      const baseVp = page1.getViewport({ scale: 1.0 });
      const targetW = 180;
      const vp = page1.getViewport({ scale: targetW / baseVp.width });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(vp.width));
      canvas.height = Math.max(1, Math.round(vp.height));
      await page1.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
      const coverDataUrl = canvas.toDataURL('image/jpeg', 0.72);
      const existing = await NL.storage.getBook(hash);
      const record = Object.assign({
        hash: hash,
        title: state.currentTitle,
        fileSize: state.currentFileSize,
        totalPages: state.totalPages,
        lastPage: state.currentPage,
        tags: [],
        status: 'reading',
        readingSeconds: 0,
        createdAt: Date.now()
      }, existing || {}, {
        coverDataUrl: coverDataUrl,
        lastReadAt: Date.now(),
        totalPages: state.totalPages
      });
      await NL.storage.saveBook(record);
    } catch (e) {}
  }

  async function handleFileSelected(file) {
    if (!file) return;

    const lower = file.name.toLowerCase();
    // Suporta arrastar lista de livros ou pacote .nocturna.json diretamente na janela!
    if (lower.endsWith('.nocturna-lista.json')) {
      if (NL.study && NL.study.importReadingListFile) {
        await NL.study.importReadingListFile(file);
      }
      return;
    }
    if (lower.endsWith('.nocturna.json')) {
      if (NL.collab && NL.collab.importPackageFile) {
        await NL.collab.importPackageFile(file);
      }
      return;
    }

    if (file.type !== 'application/pdf' && !lower.endsWith('.pdf')) {
      NL.showToast('Selecione um arquivo PDF válido ou um pacote .nocturna.json.', 'error');
      return;
    }

    NL.showLoading('Abrindo seu livro...');
    try {
      const arrayBuffer = await file.arrayBuffer();
      await openArrayBufferDocument(arrayBuffer, {
        title: file.name,
        fileSize: file.size
      });
    } catch (error) {
      NL.hideLoading();
      if (error && error.message === 'CANCELLED_PASSWORD') return;
      NL.showToast('Não foi possível abrir este documento: ' + ((error && error.message) || 'Verifique o arquivo.'), 'error');
    }
  }

  async function openCachedBook(hash, title) {
    if (!NL.storage) return;
    NL.showLoading('Abrindo da biblioteca local...');
    try {
      const cached = await NL.storage.getCachedPdf(hash);
      if (!cached || !cached.buffer) {
        NL.hideLoading();
        NL.showToast('Este PDF não está salvo offline. Selecione o arquivo no computador ("Abrir PDF").', 'info', 5000);
        return;
      }
      await openArrayBufferDocument(cached.buffer, {
        hash: hash,
        title: title || cached.fileName,
        fileSize: cached.size,
        fromCache: true,
        autoResume: true
      });
    } catch (e) {
      NL.hideLoading();
      NL.showToast('Falha ao abrir cópia local: ' + (e.message || ''), 'error');
    }
  }

  async function loadDemoBook() {
    NL.showLoading('Preparando as páginas de demonstração...');
    await cleanupCurrentDocument();

    state.isDemoBook = true;
    state.currentTitle = 'Demonstração Nocturna Libri';
    state.currentFileHash = 'demo_book_default';
    state.legacyFileKey = 'demo_book_default';
    state.currentFileSize = 0;

    const demoContent = [
      { title: 'NOCTURNA LIBRI', sub: 'Guia Interativo de Leitura e Estudo', body: ['Bem-vindo ao leitor pensado para sessões longas de estudo.', 'Experimente selecionar este texto para grifar, criar flashcard ou copiar citação.', 'Use Ctrl+F para pesquisar palavras em todo o livro ou Ctrl+K para comandos rápidos.'] },
      { title: 'Conforto Visual', sub: 'Temas Creme, Sépia, Noturno e Alto Contraste', body: ['Clique no ícone de tema (ou tecla T) para ler à noite sem cansar a vista.', 'Alterne entre página dupla, página única e rolagem vertical contínua (tecla M).', 'Ative o recorte de margens e a régua de leitura em Ferramentas de Estudo.'] },
      { title: 'Zoom Nítido e Pan', sub: 'Perfeito para Fórmulas e Gráficos', body: ['Use Ctrl + Scroll ou os botões +/- para ampliar até 300%.', 'Ao dar zoom, o Nocturna re-renderiza o PDF em alta definição automaticamente.', 'Arraste a página ampliada para explorar detalhes sem perder nitidez.'] },
      { title: 'Grifos e Notas', sub: 'Caderno de Estudo Integrado', body: ['Selecione qualquer trecho para destacar em 5 cores semânticas.', 'Use o botão de área (retângulo) para marcar fórmulas ou páginas escaneadas.', 'Suas anotações ficam salvas localmente com coordenadas normalizadas.'] },
      { title: 'Flashcards (SM-2)', sub: 'Revisão Espaçada e Anki', body: ['Transforme um grifo direto em flashcard com Frente, Verso e página de origem.', 'Revise diariamente usando o algoritmo SM-2 dentro do próprio leitor.', 'Exporte tudo em .tsv para o Anki ou em Markdown para Obsidian e Notion.'] },
      { title: 'Estudo com Colegas', sub: 'Colaboração Local-First (.nocturna.json)', body: ['Cada PDF recebe uma impressão digital SHA-256 estável entre dispositivos.', 'Exporte seus grifos e dúvidas em um arquivo .nocturna.json de poucos KB.', 'Seu colega arrasta o arquivo no leitor e mescla tudo com cores por autor!'] },
      { title: 'Modo Monitoria', sub: 'Apresente com Foco e Privacidade', body: ['Oculte notas privadas com a tecla P ao compartilhar a tela.', 'Ative o ponteiro laser virtual (tecla L) para guiar a leitura do grupo.', 'Copie links profundos (#doc=...&p=...) para mandar no WhatsApp ou Discord.'] },
      { title: '100% Privado & Offline', sub: 'Seus Livros Permanecem Com Você', body: ['Nenhum PDF é enviado para servidores externos.', 'Instale como aplicativo (PWA) quando servido via HTTPS/GitHub Pages.', 'Faça backup completo da sua biblioteca quando quiser na tela inicial.'] }
    ];

    state.pdfDoc = {
      isCustomDemo: true,
      numPages: demoContent.length,
      getOutline: async function () {
        return demoContent.map(function (c, i) {
          return { title: (i + 1) + '. ' + c.title, dest: [{ num: i }] };
        });
      },
      getDestination: async function (d) { return d; },
      getPageIndex: async function (ref) { return ref.num || 0; },
      getPage: async function (num) {
        const data = demoContent[num - 1] || demoContent[0];
        return {
          rotate: 0,
          getViewport: function (opts) {
            const s = (opts && opts.scale) || 1;
            const rot = ((opts && opts.rotation) || 0) % 360;
            const w = (rot === 90 || rot === 270) ? 842 * s : 595 * s;
            const h = (rot === 90 || rot === 270) ? 595 * s : 842 * s;
            return {
              width: w,
              height: h,
              scale: s,
              transform: [s, 0, 0, -s, 0, h],
              convertToViewportRectangle: function (r) { return r; }
            };
          },
          getAnnotations: async function () { return []; },
          getTextContent: async function () {
            const lines = [data.title, data.sub].concat(data.body);
            return {
              items: lines.map(function (str, idx) {
                return { str: str, hasEOL: true, transform: [14, 0, 0, 14, 60, 680 - idx * 45], width: 470, height: 18 };
              })
            };
          },
          render: function (ctxObj) {
            const ctx = ctxObj.canvasContext;
            const w = ctxObj.viewport.width;
            const h = ctxObj.viewport.height;
            const s = w / 595;

            ctx.fillStyle = '#faf6ee';
            ctx.fillRect(0, 0, w, h);
            ctx.strokeStyle = 'rgba(207, 168, 99, 0.5)';
            ctx.lineWidth = Math.max(1, 2 * s);
            ctx.strokeRect(28 * s, 28 * s, w - 56 * s, h - 56 * s);

            ctx.textAlign = 'center';
            ctx.fillStyle = '#22120b';
            ctx.font = 'bold ' + (26 * s) + 'px Georgia, serif';
            ctx.fillText(data.title, w / 2, h * 0.20);

            ctx.fillStyle = '#9a7330';
            ctx.font = 'italic ' + (15 * s) + 'px Georgia, serif';
            ctx.fillText(data.sub, w / 2, h * 0.26);

            ctx.fillStyle = '#cfa863';
            ctx.fillRect(w * 0.35, h * 0.30, w * 0.30, Math.max(1, 1.5 * s));

            ctx.fillStyle = '#3a2316';
            ctx.font = (14.5 * s) + 'px Georgia, serif';
            data.body.forEach(function (line, idx) {
              ctx.fillText(line, w / 2, h * (0.43 + idx * 0.085), w * 0.78);
            });

            ctx.font = 'italic ' + (12 * s) + 'px Georgia, serif';
            ctx.fillStyle = '#7d6e5a';
            ctx.fillText('Capítulo de demonstração ' + num + ' de ' + demoContent.length, w / 2, h * 0.86);

            return { promise: Promise.resolve(), cancel: function () {} };
          }
        };
      }
    };

    state.totalPages = demoContent.length;
    state.pageWidth = 595;
    state.pageHeight = 842;

    try {
      await onPdfReady();
    } catch (err) {
      NL.hideLoading();
      NL.showToast('Falha ao carregar livro de demonstração.', 'error');
    }
  }

  async function onPdfReady(options) {
    const opts = options || {};
    dom.welcomeScreen.classList.add('hidden');
    dom.bookStage.classList.add('active');
    dom.controlBarWrapper.classList.remove('hidden');

    // Carrega dados de estudo do IndexedDB
    if (NL.storage && !state.isDemoBook) {
      state.study = await NL.storage.getStudyData(state.currentFileHash);
    } else if (NL.storage) {
      const savedDemo = await NL.storage.getStudyData(state.currentFileHash);
      state.study = savedDemo || NL.storage.emptyStudyRecord(state.currentFileHash);
    }

    // Restaura preferências (IndexedDB > localStorage SHA > localStorage legado)
    let saved = null;
    if (NL.storage && !state.isDemoBook) {
      const book = await NL.storage.getBook(state.currentFileHash);
      if (book && book.prefs) {
        saved = Object.assign({ page: book.lastPage }, book.prefs);
      }
    }
    if (!saved) {
      saved = NL.loadPreferences(state.currentFileHash) || NL.loadPreferences(state.legacyFileKey);
    }

    state.zoom = (saved && Number.isFinite(saved.zoom)) ? saved.zoom : 1.0;
    state.rotation = (saved && Number.isFinite(saved.rotation)) ? saved.rotation : 0;
    state.viewMode = (saved && saved.viewMode) || state.settings.viewMode || 'double';
    state.separateCover = (saved && typeof saved.separateCover === 'boolean')
      ? saved.separateCover
      : state.settings.separateCover;
    state.fitMode = (saved && saved.fitMode) || state.settings.fitMode || 'page';
    state.cropMargins = (saved && typeof saved.cropMargins === 'boolean')
      ? saved.cropMargins
      : state.settings.cropMargins;

    state.isFocusMode = Boolean(saved && saved.focus);
    document.body.classList.toggle('focus-mode', state.isFocusMode);
    if (!state.isFocusMode && dom.controlBarWrapper) {
      dom.controlBarWrapper.style.removeProperty('opacity');
    }

    if (NL.study && NL.study.syncScratchpadFromState) {
      NL.study.syncScratchpadFromState();
    }

    // Verifica deep link pendente (#doc=...&p=...)
    let deepLinkPage = 0;
    if (state.pendingDeepLink) {
      const dl = state.pendingDeepLink;
      if (!dl.doc || state.currentFileHash.indexOf(dl.doc) !== -1 || state.currentFileHash.slice(0, dl.doc.length) === dl.doc) {
        deepLinkPage = dl.page || 0;
        if (dl.quote) {
          NL.showToast('Link de estudo aberto — trecho: “' + dl.quote.slice(0, 60) + '”', 'info', 5500);
        }
        state.pendingDeepLink = null;
      }
    }

    const savedPage = (saved && saved.page && saved.page > 1 && saved.page <= state.totalPages) ? saved.page : 0;
    const shouldAutoResume = Boolean(opts.autoResume && !deepLinkPage && savedPage > 1);
    const shouldPromptResume = Boolean(!opts.autoResume && !deepLinkPage && savedPage > 1);

    if (deepLinkPage >= 1 && deepLinkPage <= state.totalPages) {
      state.currentPage = deepLinkPage;
    } else if (shouldAutoResume) {
      state.currentPage = savedPage;
    } else {
      state.currentPage = 1;
    }

    NL.adjustLayoutMode({ rebuildContinuous: false });
    await NL.updateStaticPages({ skipSave: true, scrollToCurrent: true });
    if (state.viewMode === 'continuous' && NL.buildContinuousView) {
      NL.buildContinuousView();
    }

    NL.hideLoading();

    if (shouldAutoResume) {
      NL.showToast('Continuando de onde parou: página ' + savedPage + ' de ' + state.totalPages + '.', 'info', 2600);
    } else if (shouldPromptResume) {
      dom.resumeMessage.textContent = 'Deseja continuar da página ' + savedPage + ' de ' + state.totalPages + '?';
      dom.resumeDialog.classList.add('show');

      dom.btnResumeYes.onclick = function () {
        dom.resumeDialog.classList.remove('show');
        NL.goToPage(savedPage);
      };
      dom.btnResumeNo.onclick = function () {
        dom.resumeDialog.classList.remove('show');
        NL.goToPage(1);
      };
    }

    NL.generateThumbnails();
    if (NL.renderOutline) NL.renderOutline();
    if (NL.search && NL.search.detectScannedPdf) NL.search.detectScannedPdf();
    if (NL.collab && NL.collab.populateAuthorFilter) NL.collab.populateAuthorFilter();
    // Evita sobrescrever a página salva enquanto o diálogo "Continuar Leitura?" aguarda resposta
    if (!shouldPromptResume) {
      await NL.savePreferences();
    }
    NL.emit('doc:ready', { hash: state.currentFileHash, title: state.currentTitle, totalPages: state.totalPages });
  }

  async function goToWelcomeHome() {
    // Salva progresso atual (e cópia offline se habilitado e <= 50 MB) antes de fechar o livro
    if (state.pdfDoc && !state.isDemoBook) {
      try {
        await NL.savePreferences();
        if (NL.storage && state.currentArrayBuffer && state.settings.autoSavePdfOffline !== false &&
            state.currentArrayBuffer.byteLength <= 50 * 1024 * 1024) {
          const existingCache = await NL.storage.getCachedPdf(state.currentFileHash);
          if (!existingCache) {
            await NL.storage.saveCachedPdf(state.currentFileHash, state.currentTitle, state.currentArrayBuffer);
          }
        }
      } catch (e) {}
    }
    await cleanupCurrentDocument();
    dom.bookStage.classList.remove('active');
    dom.controlBarWrapper.classList.add('hidden');
    dom.welcomeScreen.classList.remove('hidden');
    state.isFocusMode = false;
    document.body.classList.remove('focus-mode');
    if (dom.controlBarWrapper) dom.controlBarWrapper.style.removeProperty('opacity');
    if (NL.study && NL.study.renderLibrary) {
      await NL.study.renderLibrary();
    }
  }

  // Checa deep link inicial na URL
  if (NLCollabLogic && typeof location !== 'undefined' && location.hash) {
    const parsed = NLCollabLogic.parseDeepLink(location.hash);
    if (parsed) {
      state.pendingDeepLink = parsed;
    }
  }

  NL.handleFileSelected = handleFileSelected;
  NL.openArrayBufferDocument = openArrayBufferDocument;
  NL.openCachedBook = openCachedBook;
  NL.loadDemoBook = loadDemoBook;
  NL.onPdfReady = onPdfReady;
  NL.goToWelcomeHome = goToWelcomeHome;
  NL.cleanupCurrentDocument = cleanupCurrentDocument;
})();
