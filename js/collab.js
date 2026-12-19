/* ==========================================================================
   Nocturna Libri - Colaboração Local-First (.nocturna.json, filtros,
   deep links e Modo Monitoria / Ponteiro Laser)
   ========================================================================== */
(function () {
  'use strict';

  const NL = window.NL;
  const NLCollabLogic = window.NLCollabLogic;
  const state = NL.state;
  const dom = NL.dom;

  function exportPackage() {
    if (!state.pdfDoc) {
      NL.showToast('Abra um documento primeiro para exportar suas anotações.', 'info');
      return;
    }
    const pkg = NLCollabLogic.createStudyPackage({
      includePrivate: false,
      author: {
        name: state.settings.authorName || 'Você',
        color: state.settings.authorColor || '#cfa863'
      },
      document: {
        hash: state.currentFileHash,
        title: state.currentTitle,
        totalPages: state.totalPages
      },
      annotations: state.study.annotations,
      bookmarks: state.study.bookmarks,
      flashcards: state.study.flashcards,
      checklist: state.study.checklist
    });
    const json = JSON.stringify(pkg, null, 2);
    const fname = NL.safeFilename(state.currentTitle) + '.nocturna.json';
    NL.downloadFile(json, fname, 'application/json;charset=utf-8');
    NL.showToast(
      'Pacote exportado (' + pkg.annotations.length + ' grifo(s), ' + pkg.flashcards.length + ' card(s)). Notas privadas ficaram protegidas!',
      'success',
      4500
    );
  }

  function triggerImportPackage() {
    if (!state.pdfDoc) {
      NL.showToast('Abra primeiro o PDF correspondente antes de importar anotações de colegas.', 'info');
      return;
    }
    if (!dom.pkgFileInput) return;
    dom.pkgFileInput.value = '';
    dom.pkgFileInput.click();
  }

  async function importPackageFile(file) {
    if (!file) return;
    if (!state.pdfDoc) {
      NL.showToast('Abra o PDF correspondente primeiro e depois arraste o arquivo .nocturna.json.', 'info', 5000);
      return;
    }
    try {
      const text = await file.text();
      const validation = NLCollabLogic.parseAndValidatePackage(text);
      if (!validation.ok) {
        NL.showToast(validation.error, 'error', 5000);
        return;
      }
      const pkg = validation.data;
      const hashMismatch = pkg.document.hash && state.currentFileHash && pkg.document.hash !== state.currentFileHash;

      NL.openModal({
        title: 'Importar Pacote de Estudo',
        renderBody: function (body, close) {
          const intro = document.createElement('p');
          intro.textContent = 'Autor: ' + pkg.author.name + ' · Documento: ' + pkg.document.title;
          body.appendChild(intro);

          const summary = document.createElement('div');
          summary.className = 'study-stats-bar';
          summary.style.marginTop = '10px';
          summary.textContent = pkg.annotations.length + ' grifo(s)/dúvida(s) · ' +
            pkg.bookmarks.length + ' marcador(es) · ' +
            pkg.flashcards.length + ' flashcard(s) · ' +
            pkg.checklist.length + ' item(ns) no roteiro';
          body.appendChild(summary);

          if (hashMismatch) {
            const warn = document.createElement('p');
            warn.className = 'modal-warning';
            warn.textContent = 'Atenção: o SHA-256 deste pacote é diferente do PDF aberto (pode ser outra edição ou arquivo). Deseja mesclar mesmo assim?';
            body.appendChild(warn);
          }

          const actions = document.createElement('div');
          actions.className = 'modal-actions';
          const cancelBtn = document.createElement('button');
          cancelBtn.type = 'button';
          cancelBtn.className = 'btn-secondary';
          cancelBtn.textContent = 'Cancelar';
          cancelBtn.addEventListener('click', close);

          const mergeBtn = document.createElement('button');
          mergeBtn.type = 'button';
          mergeBtn.className = 'btn-open-pdf btn-sm';
          mergeBtn.textContent = 'Mesclar no meu caderno';
          mergeBtn.addEventListener('click', async function () {
            const merged = NLCollabLogic.mergeStudyData(state.study, pkg);
            state.study.annotations = merged.data.annotations;
            state.study.bookmarks = merged.data.bookmarks;
            state.study.flashcards = merged.data.flashcards;
            state.study.checklist = merged.data.checklist;
            if (NL.study) {
              await NL.study.persistStudy();
              NL.study.renderAnnotationsPanel();
              NL.study.renderBookmarksPanel();
            }
            if (NL.refreshAllVisibleHighlights) NL.refreshAllVisibleHighlights();
            populateAuthorFilter();
            close();
            NL.showToast(
              'Mesclado! +' + merged.stats.annotationsAdded + ' grifo(s), ' +
              merged.stats.annotationsUpdated + ' atualizado(s), +' +
              merged.stats.flashcardsAdded + ' flashcard(s).',
              'success',
              5000
            );
          });

          actions.appendChild(cancelBtn);
          actions.appendChild(mergeBtn);
          body.appendChild(actions);
        }
      });
    } catch (err) {
      NL.showToast('Erro ao ler o arquivo .nocturna.json.', 'error');
    }
  }

  function populateAuthorFilter() {
    const authorSel = document.getElementById('filter-author');
    if (!authorSel) return;
    const authors = new Set();
    (state.study.annotations || []).forEach(function (a) {
      if (a && !a.deleted && a.author) authors.add(a.author);
    });
    const prev = state.activeAuthorFilter || 'all';
    authorSel.innerHTML = '';
    const allOpt = document.createElement('option');
    allOpt.value = 'all';
    allOpt.textContent = 'Todos os autores';
    authorSel.appendChild(allOpt);

    Array.from(authors).sort().forEach(function (name) {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name;
      if (name === prev) opt.selected = true;
      authorSel.appendChild(opt);
    });
    if (!authors.has(prev)) state.activeAuthorFilter = 'all';
  }

  function setupNoteFilters() {
    const authorSel = document.getElementById('filter-author');
    const colorSel = document.getElementById('filter-color');
    const statusSel = document.getElementById('filter-status');

    function applyFilters() {
      if (authorSel) state.activeAuthorFilter = authorSel.value;
      if (colorSel) state.activeColorFilter = colorSel.value;
      if (statusSel) state.activeStatusFilter = statusSel.value;
      if (NL.refreshAllVisibleHighlights) NL.refreshAllVisibleHighlights();
      if (NL.study) NL.study.renderAnnotationsPanel();
    }

    if (authorSel) authorSel.addEventListener('change', applyFilters);
    if (colorSel) colorSel.addEventListener('change', applyFilters);
    if (statusSel) statusSel.addEventListener('change', applyFilters);

    const btnExp = document.getElementById('btn-notes-export-pkg');
    const btnImp = document.getElementById('btn-notes-import-pkg');
    const btnMd = document.getElementById('btn-notes-export-md');
    if (btnExp) btnExp.addEventListener('click', exportPackage);
    if (btnImp) btnImp.addEventListener('click', triggerImportPackage);
    if (btnMd) btnMd.addEventListener('click', function () { if (NL.study) NL.study.exportMarkdown(); });
  }

  async function copyDeepLinkForPage(pageNum, quote) {
    const p = pageNum || state.currentPage;
    const shortHash = (state.currentFileHash || '').replace(/^(sha256_|s256_)/, '').slice(0, 12);
    const fragment = NLCollabLogic.encodeDeepLink({
      doc: shortHash,
      page: p,
      quote: quote || ''
    });
    const baseUrl = (location.protocol === 'http:' || location.protocol === 'https:')
      ? location.origin + location.pathname
      : 'Nocturna Libri';
    const message = quote
      ? '“' + quote.slice(0, 180) + '”\n(' + state.currentTitle.replace(/\.pdf$/i, '') + ', p. ' + p + ')\n' + baseUrl + fragment
      : state.currentTitle.replace(/\.pdf$/i, '') + ' — Página ' + p + '\n' + baseUrl + fragment;

    const ok = await NL.copyToClipboard(message);
    NL.showToast(ok ? 'Link e referência copiados para compartilhar!' : 'Não foi possível copiar.', ok ? 'success' : 'error');
  }

  // -------------------- Modo Monitoria & Ponteiro Laser --------------------
  function syncPresenterBadge() {
    if (!dom.presenterBadge) return;
    const show = state.isPresenterMode || state.isLaserActive || state.hidePrivateNotes;
    dom.presenterBadge.hidden = !show;
    if (!show) return;
    const parts = [];
    if (state.isPresenterMode) parts.push('Monitoria');
    if (state.hidePrivateNotes) parts.push('Notas privadas ocultas (P)');
    if (state.isLaserActive) parts.push('Laser ativo (L)');
    dom.presenterBadge.textContent = parts.join(' · ');
  }

  function toggleHidePrivate() {
    state.hidePrivateNotes = !state.hidePrivateNotes;
    if (NL.refreshAllVisibleHighlights) NL.refreshAllVisibleHighlights();
    if (NL.study) NL.study.renderAnnotationsPanel();
    syncPresenterBadge();
    NL.showToast(state.hidePrivateNotes ? 'Notas privadas ocultadas.' : 'Notas privadas visíveis.', 'info', 2000);
  }

  function toggleLaser() {
    state.isLaserActive = !state.isLaserActive;
    document.body.classList.toggle('laser-active', state.isLaserActive);
    if (!state.isLaserActive && dom.laserPointer) {
      dom.laserPointer.style.opacity = '0';
    }
    syncPresenterBadge();
    NL.showToast(state.isLaserActive ? 'Ponteiro laser ativado (L para sair).' : 'Ponteiro laser desativado.', 'info', 2000);
  }

  function togglePresenterMode() {
    state.isPresenterMode = !state.isPresenterMode;
    state.hidePrivateNotes = state.isPresenterMode;
    state.isLaserActive = state.isPresenterMode;
    document.body.classList.toggle('laser-active', state.isLaserActive);
    if (!state.isLaserActive && dom.laserPointer) {
      dom.laserPointer.style.opacity = '0';
    }
    if (NL.refreshAllVisibleHighlights) NL.refreshAllVisibleHighlights();
    if (NL.study) NL.study.renderAnnotationsPanel();
    syncPresenterBadge();
    NL.showToast(state.isPresenterMode ? 'Modo Monitoria ativo: notas privadas ocultas e laser ligado.' : 'Modo Monitoria desativado.', 'info', 2600);
  }

  window.addEventListener('pointermove', function (e) {
    if (state.isLaserActive && dom.laserPointer) {
      dom.laserPointer.style.opacity = '1';
      dom.laserPointer.style.transform = 'translate3d(' + e.clientX + 'px, ' + e.clientY + 'px, 0)';
    }
    if (state.readingRuler && dom.readingRuler) {
      dom.readingRuler.style.top = (e.clientY - 18) + 'px';
    }
  });

  if (dom.pkgFileInput) {
    dom.pkgFileInput.addEventListener('change', function (e) {
      if (e.target.files && e.target.files[0]) {
        importPackageFile(e.target.files[0]);
      }
    });
  }

  setupNoteFilters();

  NL.collab = {
    exportPackage: exportPackage,
    triggerImportPackage: triggerImportPackage,
    importPackageFile: importPackageFile,
    populateAuthorFilter: populateAuthorFilter,
    copyDeepLinkForPage: copyDeepLinkForPage,
    toggleHidePrivate: toggleHidePrivate,
    toggleLaser: toggleLaser,
    togglePresenterMode: togglePresenterMode
  };
})();
