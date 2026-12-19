/* ==========================================================================
   Nocturna Libri - Estudo Pessoal (Biblioteca, Grifos, Notas, Flashcards SM-2,
   Marcadores, Roteiro, Scratchpad, Pomodoro, Estatísticas e TTS)
   ========================================================================== */
(function () {
  'use strict';

  const NL = window.NL;
  const NLMath = window.NLMath;
  const NLStudyLogic = window.NLStudyLogic;
  const state = NL.state;
  const dom = NL.dom;

  async function persistStudy() {
    if (!NL.storage || !state.currentFileHash) return;
    state.study.hash = state.currentFileHash;
    await NL.storage.saveStudyData(state.study);
    if (NL.collab && NL.collab.populateAuthorFilter) {
      NL.collab.populateAuthorFilter();
    }
  }

  // -------------------- Grifos e Anotações --------------------
  async function addHighlight(input) {
    const now = Date.now();
    const ann = {
      id: NLMath.generateUuid(),
      page: input.page || state.currentPage,
      kind: input.kind || 'highlight',
      color: input.color || 'concept',
      status: input.status || '',
      quote: input.quote || '',
      prefix: input.prefix || '',
      suffix: input.suffix || '',
      note: input.note || '',
      rects: Array.isArray(input.rects) ? input.rects : [],
      author: state.settings.authorName || 'Você',
      authorColor: state.settings.authorColor || '#cfa863',
      isPrivate: Boolean(input.isPrivate),
      replies: [],
      createdAt: now,
      updatedAt: now,
      deleted: false
    };
    state.study.annotations.push(ann);
    await persistStudy();
    if (NL.refreshAllVisibleHighlights) NL.refreshAllVisibleHighlights();
    renderAnnotationsPanel();
    NL.showToast('Grifo salvo no Caderno de Estudo.', 'success', 2400);
    return ann;
  }

  function openAnnotationEditor(annId) {
    const ann = (state.study.annotations || []).find(function (a) { return a.id === annId; });
    if (!ann) return;

    NL.openModal({
      title: 'Anotação — Página ' + ann.page,
      focusSelector: 'textarea',
      renderBody: function (body, close) {
        if (ann.quote) {
          const quoteEl = document.createElement('blockquote');
          quoteEl.className = 'modal-quote';
          quoteEl.textContent = ann.quote;
          body.appendChild(quoteEl);
        }

        // Seletor de cores semânticas
        const colorRow = document.createElement('div');
        colorRow.className = 'color-picker-row';
        Object.keys(NLStudyLogic.HIGHLIGHT_COLORS).forEach(function (key) {
          const info = NLStudyLogic.HIGHLIGHT_COLORS[key];
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'color-chip' + (ann.color === key ? ' active' : '');
          btn.style.setProperty('--chip-color', info.hex);
          btn.textContent = info.label;
          btn.addEventListener('click', function () {
            ann.color = key;
            colorRow.querySelectorAll('.color-chip').forEach(function (c) { c.classList.remove('active'); });
            btn.classList.add('active');
          });
          colorRow.appendChild(btn);
        });
        body.appendChild(colorRow);

        // Nota
        const noteLabel = document.createElement('label');
        noteLabel.className = 'field-label';
        noteLabel.textContent = 'Nota (suporta **negrito**, *itálico*, `código` e listas com -):';
        const noteInput = document.createElement('textarea');
        noteInput.className = 'nl-textarea';
        noteInput.rows = 4;
        noteInput.value = ann.note || '';
        noteInput.placeholder = 'Escreva sua explicação, resumo ou dúvida...';
        noteLabel.appendChild(noteInput);
        body.appendChild(noteLabel);

        // Status + Privada
        const metaRow = document.createElement('div');
        metaRow.className = 'modal-meta-row';

        const statusSelect = document.createElement('select');
        statusSelect.className = 'nl-select';
        [
          { v: '', l: 'Sem status' },
          { v: 'open', l: 'Dúvida em aberto' },
          { v: 'answered', l: 'Dúvida respondida' },
          { v: 'summary', l: 'Resumo' },
          { v: 'exam', l: 'Cai na prova' }
        ].forEach(function (opt) {
          const o = document.createElement('option');
          o.value = opt.v;
          o.textContent = opt.l;
          if (ann.status === opt.v) o.selected = true;
          statusSelect.appendChild(o);
        });

        const privWrap = document.createElement('label');
        privWrap.className = 'inline-check';
        const privCheck = document.createElement('input');
        privCheck.type = 'checkbox';
        privCheck.checked = Boolean(ann.isPrivate);
        privWrap.appendChild(privCheck);
        privWrap.appendChild(document.createTextNode(' Nota privada (não exportar)'));

        metaRow.appendChild(statusSelect);
        metaRow.appendChild(privWrap);
        body.appendChild(metaRow);

        // Respostas / Thread de discussão com colegas
        const repliesSection = document.createElement('div');
        repliesSection.className = 'replies-section';
        const activeReplies = (ann.replies || []).filter(function (r) { return r && !r.deleted; });
        if (activeReplies.length) {
          const repTitle = document.createElement('div');
          repTitle.className = 'field-label';
          repTitle.textContent = 'Comentários (' + activeReplies.length + '):';
          repliesSection.appendChild(repTitle);
          activeReplies.forEach(function (rep) {
            const repBox = document.createElement('div');
            repBox.className = 'reply-item';
            const authorSpan = document.createElement('strong');
            authorSpan.style.color = rep.authorColor || '#cfa863';
            authorSpan.textContent = (rep.author || 'Colega') + ': ';
            repBox.appendChild(authorSpan);
            repBox.appendChild(document.createTextNode(rep.text));
            repliesSection.appendChild(repBox);
          });
        }
        const replyRow = document.createElement('div');
        replyRow.className = 'reply-input-row';
        const replyInput = document.createElement('input');
        replyInput.type = 'text';
        replyInput.className = 'nl-input';
        replyInput.placeholder = 'Adicionar resposta/comentário...';
        const replyBtn = document.createElement('button');
        replyBtn.type = 'button';
        replyBtn.className = 'btn-secondary';
        replyBtn.textContent = 'Responder';
        replyBtn.addEventListener('click', async function () {
          const txt = replyInput.value.trim();
          if (!txt) return;
          ann.replies = ann.replies || [];
          const now = Date.now();
          ann.replies.push({
            id: NLMath.generateUuid(),
            author: state.settings.authorName || 'Você',
            authorColor: state.settings.authorColor || '#cfa863',
            text: txt,
            createdAt: now,
            updatedAt: now,
            deleted: false
          });
          ann.updatedAt = now;
          await persistStudy();
          renderAnnotationsPanel();
          openAnnotationEditor(ann.id);
        });
        replyRow.appendChild(replyInput);
        replyRow.appendChild(replyBtn);
        repliesSection.appendChild(replyRow);
        body.appendChild(repliesSection);

        // Ações
        const actions = document.createElement('div');
        actions.className = 'modal-actions';

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn-danger';
        delBtn.textContent = 'Excluir';
        delBtn.addEventListener('click', async function () {
          ann.deleted = true;
          ann.updatedAt = Date.now();
          await persistStudy();
          if (NL.refreshAllVisibleHighlights) NL.refreshAllVisibleHighlights();
          renderAnnotationsPanel();
          close();
          NL.showToast('Anotação removida.', 'info');
        });

        const cardBtn = document.createElement('button');
        cardBtn.type = 'button';
        cardBtn.className = 'btn-secondary';
        cardBtn.textContent = 'Virar Flashcard';
        cardBtn.addEventListener('click', function () {
          ann.note = noteInput.value.trim();
          openNewFlashcardModal(ann.quote || '', ann.page, ann.note || '', ann.id);
        });

        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'btn-open-pdf btn-sm';
        saveBtn.textContent = 'Salvar';
        saveBtn.addEventListener('click', async function () {
          ann.note = noteInput.value.trim();
          ann.status = statusSelect.value;
          ann.isPrivate = privCheck.checked;
          ann.updatedAt = Date.now();
          await persistStudy();
          if (NL.refreshAllVisibleHighlights) NL.refreshAllVisibleHighlights();
          renderAnnotationsPanel();
          close();
          NL.showToast('Anotação salva!', 'success', 2000);
        });

        actions.appendChild(delBtn);
        actions.appendChild(cardBtn);
        actions.appendChild(saveBtn);
        body.appendChild(actions);
      }
    });
  }

  function renderAnnotationsPanel() {
    if (!dom.annotationsList) return;
    dom.annotationsList.innerHTML = '';

    const items = (state.study.annotations || []).filter(function (a) {
      return NL.layers ? NL.layers.shouldShowAnnotation(a) : !a.deleted;
    }).sort(function (a, b) {
      return a.page - b.page || (a.createdAt || 0) - (b.createdAt || 0);
    });

    if (!items.length) {
      dom.annotationsList.innerHTML = '<p class="sidebar-empty">Nenhuma anotação com os filtros atuais. Selecione um trecho no livro ou adicione uma nota.</p>';
      return;
    }

    const frag = document.createDocumentFragment();
    items.forEach(function (ann) {
      const color = NLStudyLogic.HIGHLIGHT_COLORS[ann.color] || NLStudyLogic.HIGHLIGHT_COLORS.concept;
      const card = document.createElement('article');
      card.className = 'ann-card';
      card.style.borderLeftColor = color.hex;

      const top = document.createElement('div');
      top.className = 'ann-card-top';
      const pageBtn = document.createElement('button');
      pageBtn.type = 'button';
      pageBtn.className = 'ann-page-link';
      pageBtn.textContent = 'Pág. ' + ann.page;
      pageBtn.addEventListener('click', function () {
        NL.goToPage(ann.page);
        if (window.innerWidth <= 820) NL.closeThumbnails();
      });

      const meta = document.createElement('span');
      meta.className = 'ann-meta-tag';
      const statusLabels = { open: 'Dúvida', answered: 'Respondida', summary: 'Resumo', exam: 'Prova' };
      meta.textContent = (ann.author || 'Você') +
        (ann.status && statusLabels[ann.status] ? ' · ' + statusLabels[ann.status] : '') +
        (ann.isPrivate ? ' · Privada' : '');
      top.appendChild(pageBtn);
      top.appendChild(meta);
      card.appendChild(top);

      if (ann.quote) {
        const q = document.createElement('blockquote');
        q.className = 'ann-quote';
        q.textContent = ann.quote.slice(0, 220) + (ann.quote.length > 220 ? '…' : '');
        card.appendChild(q);
      }
      if (ann.note) {
        const n = document.createElement('div');
        n.className = 'ann-note';
        n.innerHTML = NLStudyLogic.renderSafeMarkdown(ann.note);
        card.appendChild(n);
      }

      const activeReplies = (ann.replies || []).filter(function (r) { return !r.deleted; });
      if (activeReplies.length) {
        const repInfo = document.createElement('div');
        repInfo.className = 'ann-reply-count';
        repInfo.textContent = activeReplies.length + (activeReplies.length === 1 ? ' resposta' : ' respostas');
        card.appendChild(repInfo);
      }

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-link-sm';
      editBtn.textContent = 'Editar / Responder';
      editBtn.addEventListener('click', function () {
        openAnnotationEditor(ann.id);
      });
      card.appendChild(editBtn);

      frag.appendChild(card);
    });
    dom.annotationsList.appendChild(frag);
  }

  // -------------------- Marcadores (Bookmarks) --------------------
  function hasBookmarkOnPage(pageNum) {
    return (state.study.bookmarks || []).some(function (b) {
      return !b.deleted && b.page === pageNum;
    });
  }

  async function toggleBookmark(pageNum) {
    if (!state.pdfDoc) return;
    const p = pageNum || state.currentPage;
    const existing = (state.study.bookmarks || []).find(function (b) {
      return !b.deleted && b.page === p;
    });
    const now = Date.now();
    if (existing) {
      existing.deleted = true;
      existing.updatedAt = now;
      NL.showToast('Marcador removido da página ' + p + '.', 'info', 2200);
    } else {
      state.study.bookmarks.push({
        id: NLMath.generateUuid(),
        page: p,
        label: '',
        author: state.settings.authorName || 'Você',
        createdAt: now,
        updatedAt: now,
        deleted: false
      });
      NL.showToast('Página ' + p + ' marcada!', 'success', 2200);
    }
    await persistStudy();
    NL.updateControls();
    renderBookmarksPanel();
  }

  function renderBookmarksPanel() {
    if (!dom.bookmarksList) return;
    dom.bookmarksList.innerHTML = '';

    const active = (state.study.bookmarks || []).filter(function (b) { return !b.deleted; })
      .sort(function (a, b) { return a.page - b.page; });

    if (!active.length) {
      dom.bookmarksList.innerHTML = '<p class="sidebar-empty">Nenhum marcador ainda. Pressione <strong>B</strong> para marcar a página atual.</p>';
      return;
    }

    const frag = document.createDocumentFragment();
    active.forEach(function (bm) {
      const row = document.createElement('div');
      row.className = 'bookmark-item';

      const goBtn = document.createElement('button');
      goBtn.type = 'button';
      goBtn.className = 'bookmark-go-btn';
      goBtn.textContent = 'Pág. ' + bm.page + (bm.label ? ' — ' + bm.label : '');
      goBtn.addEventListener('click', function () {
        NL.goToPage(bm.page);
        if (window.innerWidth <= 820) NL.closeThumbnails();
      });

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-icon-xs';
      editBtn.title = 'Renomear marcador';
      editBtn.textContent = '✎';
      editBtn.addEventListener('click', async function () {
        const next = prompt('Rótulo para o marcador da página ' + bm.page + ':', bm.label || '');
        if (next === null) return;
        bm.label = next.trim().slice(0, 120);
        bm.updatedAt = Date.now();
        await persistStudy();
        renderBookmarksPanel();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-icon-xs';
      delBtn.title = 'Remover marcador';
      delBtn.textContent = '×';
      delBtn.addEventListener('click', function () {
        toggleBookmark(bm.page);
      });

      row.appendChild(goBtn);
      row.appendChild(editBtn);
      row.appendChild(delBtn);
      frag.appendChild(row);
    });
    dom.bookmarksList.appendChild(frag);
  }

  // -------------------- Flashcards (SM-2) --------------------
  function openNewFlashcardModal(initialFront, page, initialBack, annotationId) {
    NL.openModal({
      title: 'Novo Flashcard (Revisão Espaçada)',
      focusSelector: 'textarea',
      renderBody: function (body, close) {
        const fLabel = document.createElement('label');
        fLabel.className = 'field-label';
        fLabel.textContent = 'Frente (Pergunta ou conceito):';
        const fInput = document.createElement('textarea');
        fInput.className = 'nl-textarea';
        fInput.rows = 3;
        fInput.value = initialFront || '';
        fLabel.appendChild(fInput);

        const bLabel = document.createElement('label');
        bLabel.className = 'field-label';
        bLabel.textContent = 'Verso (Resposta ou explicação):';
        const bInput = document.createElement('textarea');
        bInput.className = 'nl-textarea';
        bInput.rows = 3;
        bInput.value = initialBack || '';
        bLabel.appendChild(bInput);

        const tLabel = document.createElement('label');
        tLabel.className = 'field-label';
        tLabel.textContent = 'Tags (separadas por vírgula):';
        const tInput = document.createElement('input');
        tInput.type = 'text';
        tInput.className = 'nl-input';
        tInput.placeholder = 'ex.: prova1, teorema';
        tLabel.appendChild(tInput);

        const actions = document.createElement('div');
        actions.className = 'modal-actions';
        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'btn-open-pdf btn-sm';
        saveBtn.textContent = 'Salvar Flashcard';
        saveBtn.addEventListener('click', async function () {
          const front = fInput.value.trim();
          const back = bInput.value.trim();
          if (!front) {
            NL.showToast('Preencha a frente do flashcard.', 'error');
            return;
          }
          const now = Date.now();
          state.study.flashcards.push({
            id: NLMath.generateUuid(),
            annotationId: annotationId || '',
            page: page || state.currentPage,
            front: front,
            back: back,
            tags: tInput.value.split(',').map(function (t) { return t.trim(); }).filter(Boolean),
            repetitions: 0,
            intervalDays: 0,
            easeFactor: 2.5,
            dueAt: now,
            lastReviewedAt: 0,
            author: state.settings.authorName || 'Você',
            createdAt: now,
            updatedAt: now,
            deleted: false
          });
          await persistStudy();
          close();
          NL.showToast('Flashcard criado! Pronto para revisão.', 'success');
        });
        actions.appendChild(saveBtn);

        body.appendChild(fLabel);
        body.appendChild(bLabel);
        body.appendChild(tLabel);
        body.appendChild(actions);
      }
    });
  }

  function openFlashcardReviewModal() {
    const allCards = (state.study.flashcards || []).filter(function (c) { return !c.deleted; });
    const dueCards = allCards.filter(function (c) { return NLStudyLogic.isCardDue(c); });

    NL.openModal({
      title: 'Flashcards & Revisão Espaçada (' + dueCards.length + ' para hoje)',
      wide: true,
      renderBody: function (body, close) {
        if (!allCards.length) {
          const p = document.createElement('p');
          p.textContent = 'Nenhum flashcard neste livro ainda. Selecione um trecho ou clique abaixo para criar o primeiro.';
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn-open-pdf btn-sm';
          btn.style.marginTop = '14px';
          btn.textContent = 'Criar Flashcard';
          btn.addEventListener('click', function () {
            openNewFlashcardModal('', state.currentPage, '');
          });
          body.appendChild(p);
          body.appendChild(btn);
          return;
        }

        const headerActions = document.createElement('div');
        headerActions.className = 'modal-toolbar';
        const btnNew = document.createElement('button');
        btnNew.type = 'button';
        btnNew.className = 'btn-secondary';
        btnNew.textContent = '+ Novo Card';
        btnNew.addEventListener('click', function () { openNewFlashcardModal('', state.currentPage, ''); });

        const btnAnki = document.createElement('button');
        btnAnki.type = 'button';
        btnAnki.className = 'btn-secondary';
        btnAnki.textContent = 'Exportar Anki (.tsv)';
        btnAnki.addEventListener('click', function () {
          const tsv = NLStudyLogic.exportFlashcardsToAnkiTsv(allCards, state.currentTitle);
          NL.downloadFile(tsv, NL.safeFilename(state.currentTitle) + '_anki.tsv', 'text/tab-separated-values;charset=utf-8');
          NL.showToast('Arquivo .tsv exportado para importar no Anki!', 'success');
        });
        headerActions.appendChild(btnNew);
        headerActions.appendChild(btnAnki);
        body.appendChild(headerActions);

        const stage = document.createElement('div');
        stage.className = 'flashcard-stage';
        body.appendChild(stage);

        function renderCurrent() {
          stage.innerHTML = '';
          if (!dueCards.length) {
            const done = document.createElement('p');
            done.className = 'flashcard-done';
            done.textContent = '🎉 Você revisou todos os ' + allCards.length + ' flashcards pendentes de hoje!';
            stage.appendChild(done);
            return;
          }
          const card = dueCards[0];

          const box = document.createElement('div');
          box.className = 'flashcard-box';
          const src = document.createElement('div');
          src.className = 'flashcard-meta';
          src.textContent = 'Restam ' + dueCards.length + ' · Origem: pág. ' + (card.page || '?');
          const front = document.createElement('div');
          front.className = 'flashcard-front';
          front.textContent = card.front;
          const back = document.createElement('div');
          back.className = 'flashcard-back';
          back.hidden = true;
          back.innerHTML = NLStudyLogic.renderSafeMarkdown(card.back || '(sem verso)');

          const revealBtn = document.createElement('button');
          revealBtn.type = 'button';
          revealBtn.className = 'btn-open-pdf btn-sm';
          revealBtn.textContent = 'Mostrar resposta';

          const gradeRow = document.createElement('div');
          gradeRow.className = 'flashcard-grade-row';
          gradeRow.hidden = true;

          [
            { q: 0, label: 'Errei (1d)', cls: 'btn-grade-again' },
            { q: 1, label: 'Difícil', cls: 'btn-grade-hard' },
            { q: 2, label: 'Bom', cls: 'btn-grade-good' },
            { q: 3, label: 'Fácil', cls: 'btn-grade-easy' }
          ].forEach(function (g) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'btn-grade ' + g.cls;
            b.textContent = g.label;
            b.addEventListener('click', async function () {
              const updated = NLStudyLogic.reviewFlashcardSM2(card, g.q);
              const idx = state.study.flashcards.findIndex(function (c) { return c.id === card.id; });
              if (idx !== -1) state.study.flashcards[idx] = updated;
              await persistStudy();
              dueCards.shift();
              renderCurrent();
            });
            gradeRow.appendChild(b);
          });

          revealBtn.addEventListener('click', function () {
            back.hidden = false;
            revealBtn.hidden = true;
            gradeRow.hidden = false;
          });

          box.appendChild(src);
          box.appendChild(front);
          box.appendChild(back);
          box.appendChild(revealBtn);
          box.appendChild(gradeRow);
          stage.appendChild(box);
        }

        renderCurrent();
      }
    });
  }

  // -------------------- Scratchpad (Bloco de notas lateral) --------------------
  let scratchpadTimer = null;
  function syncScratchpadFromState() {
    if (dom.scratchpadText) {
      dom.scratchpadText.value = (state.study && state.study.scratchpad) || '';
    }
  }
  function toggleScratchpad() {
    if (!dom.scratchpadDrawer) return;
    const isOpen = dom.scratchpadDrawer.classList.toggle('open');
    if (isOpen && dom.scratchpadText) {
      syncScratchpadFromState();
      setTimeout(function () { dom.scratchpadText.focus(); }, 60);
    }
  }
  if (dom.scratchpadText) {
    dom.scratchpadText.addEventListener('input', function () {
      state.study.scratchpad = dom.scratchpadText.value;
      if (scratchpadTimer) clearTimeout(scratchpadTimer);
      scratchpadTimer = setTimeout(persistStudy, 400);
    });
  }
  if (dom.btnCloseScratchpad) {
    dom.btnCloseScratchpad.addEventListener('click', function () {
      dom.scratchpadDrawer.classList.remove('open');
    });
  }

  // -------------------- Pomodoro e Estatísticas --------------------
  const pomodoro = {
    running: false,
    mode: 'focus', // focus | break
    remainingSec: 25 * 60,
    timerId: null
  };

  function formatTimer(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function updatePomodoroBadge() {
    if (!dom.pomodoroMini) return;
    if (!pomodoro.running && pomodoro.remainingSec === (state.settings.pomodoroFocusMin || 25) * 60 && pomodoro.mode === 'focus') {
      dom.pomodoroMini.hidden = true;
      return;
    }
    dom.pomodoroMini.hidden = false;
    dom.pomodoroMini.textContent = (pomodoro.mode === 'focus' ? 'Foco ' : 'Pausa ') + formatTimer(pomodoro.remainingSec);
  }

  function startStopPomodoro() {
    if (pomodoro.running) {
      clearInterval(pomodoro.timerId);
      pomodoro.timerId = null;
      pomodoro.running = false;
      NL.showToast('Pomodoro pausado em ' + formatTimer(pomodoro.remainingSec), 'info', 2200);
      updatePomodoroBadge();
      return;
    }
    pomodoro.running = true;
    updatePomodoroBadge();
    NL.showToast('Pomodoro iniciado (' + (pomodoro.mode === 'focus' ? 'Foco' : 'Pausa') + ')!', 'success', 2400);
    pomodoro.timerId = setInterval(function () {
      pomodoro.remainingSec -= 1;
      if (pomodoro.remainingSec <= 0) {
        if (pomodoro.mode === 'focus') {
          pomodoro.mode = 'break';
          pomodoro.remainingSec = (state.settings.pomodoroBreakMin || 5) * 60;
          NL.showToast('Ciclo de foco concluído! Faça uma pausa.', 'success', 5000);
        } else {
          pomodoro.mode = 'focus';
          pomodoro.remainingSec = (state.settings.pomodoroFocusMin || 25) * 60;
          NL.showToast('Pausa encerrada! Hora de voltar aos estudos.', 'info', 5000);
        }
        recordReadingSessionSeconds(60);
      }
      updatePomodoroBadge();
    }, 1000);
  }

  function resetPomodoro() {
    if (pomodoro.timerId) clearInterval(pomodoro.timerId);
    pomodoro.timerId = null;
    pomodoro.running = false;
    pomodoro.mode = 'focus';
    pomodoro.remainingSec = (state.settings.pomodoroFocusMin || 25) * 60;
    updatePomodoroBadge();
  }

  // Rastreia tempo e páginas lidas por dia
  const seenPagesToday = new Set();
  function todayKey() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  async function recordPageVisit(pageNum) {
    if (!NL.storage || !state.pdfDoc || state.isDemoBook) return;
    const key = state.currentFileHash + ':' + pageNum;
    if (seenPagesToday.has(key)) return;
    seenPagesToday.add(key);

    const stats = await NL.storage.getStats();
    const day = todayKey();
    stats.days[day] = stats.days[day] || { pages: 0, seconds: 0 };
    stats.days[day].pages += 1;
    // Calcula sequência de dias (streak)
    let streak = 0;
    const cursor = new Date();
    while (true) {
      const k = cursor.getFullYear() + '-' + String(cursor.getMonth() + 1).padStart(2, '0') + '-' + String(cursor.getDate()).padStart(2, '0');
      if (stats.days[k] && stats.days[k].pages > 0) {
        streak++;
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }
    stats.streak = streak;
    await NL.storage.saveStats(stats);
  }

  async function recordReadingSessionSeconds(sec) {
    if (!NL.storage || !state.pdfDoc || state.isDemoBook) return;
    const stats = await NL.storage.getStats();
    const day = todayKey();
    stats.days[day] = stats.days[day] || { pages: 0, seconds: 0 };
    stats.days[day].seconds += sec;
    stats.totalReadingSeconds = (stats.totalReadingSeconds || 0) + sec;
    await NL.storage.saveStats(stats);
  }

  setInterval(function () {
    if (state.pdfDoc && !state.isDemoBook && document.visibilityState === 'visible') {
      recordReadingSessionSeconds(30);
    }
  }, 30000);

  NL.on('page:changed', function (ev) {
    if (ev && ev.page) recordPageVisit(ev.page);
  });

  // -------------------- Leitura em Voz Alta (TTS local) --------------------
  const tts = {
    speaking: false,
    async toggle() {
      if (typeof speechSynthesis === 'undefined') {
        NL.showToast('Seu navegador não suporta leitura em voz alta.', 'error');
        return;
      }
      if (this.speaking) {
        this.stop();
        return;
      }
      const text = NL.search ? await NL.search.getPageText(state.currentPage) : '';
      if (!text) {
        NL.showToast('Nenhum texto extraível nesta página para ler em voz alta.', 'info');
        return;
      }
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'pt-BR';
      utter.rate = NLMath.clamp(state.settings.ttsRate || 1.0, 0.7, 2.2);
      const self = this;
      utter.onend = function () { self.speaking = false; self.syncButton(); };
      utter.onerror = function () { self.speaking = false; self.syncButton(); };
      speechSynthesis.cancel();
      speechSynthesis.speak(utter);
      this.speaking = true;
      this.syncButton();
      NL.showToast('Lendo página ' + state.currentPage + ' (' + utter.rate.toFixed(1) + 'x).', 'info', 2500);
    },
    stop() {
      if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
      this.speaking = false;
      this.syncButton();
    },
    syncButton() {
      if (dom.btnTtsToggle) {
        dom.btnTtsToggle.classList.toggle('is-active', this.speaking);
        dom.btnTtsToggle.setAttribute('aria-pressed', this.speaking ? 'true' : 'false');
      }
    }
  };
  NL.tts = tts;

  // -------------------- Roteiro de Leitura (Checklist) --------------------
  function openChecklistModal() {
    NL.openModal({
      title: 'Roteiro de Leitura (Compartilhável)',
      renderBody: function (body) {
        const listEl = document.createElement('div');
        listEl.className = 'checklist-modal-list';

        function render() {
          listEl.innerHTML = '';
          const active = (state.study.checklist || []).filter(function (i) { return !i.deleted; });
          if (!active.length) {
            listEl.innerHTML = '<p class="sidebar-empty">Adicione capítulos ou metas para acompanhar seu progresso ou do grupo.</p>';
            return;
          }
          active.forEach(function (item) {
            const row = document.createElement('div');
            row.className = 'checklist-row';
            const lbl = document.createElement('label');
            lbl.className = 'inline-check' + (item.done ? ' is-done' : '');
            const chk = document.createElement('input');
            chk.type = 'checkbox';
            chk.checked = Boolean(item.done);
            chk.addEventListener('change', async function () {
              item.done = chk.checked;
              item.updatedAt = Date.now();
              await persistStudy();
              render();
            });
            lbl.appendChild(chk);
            lbl.appendChild(document.createTextNode(' ' + item.text + (item.pageRange ? ' (' + item.pageRange + ')' : '')));
            const del = document.createElement('button');
            del.type = 'button';
            del.className = 'btn-icon-xs';
            del.textContent = '×';
            del.addEventListener('click', async function () {
              item.deleted = true;
              item.updatedAt = Date.now();
              await persistStudy();
              render();
            });
            row.appendChild(lbl);
            row.appendChild(del);
            listEl.appendChild(row);
          });
        }

        const form = document.createElement('form');
        form.className = 'checklist-add-form';
        const txtIn = document.createElement('input');
        txtIn.type = 'text';
        txtIn.className = 'nl-input';
        txtIn.placeholder = 'Ex.: Capítulo 3 - Derivadas';
        const rangeIn = document.createElement('input');
        rangeIn.type = 'text';
        rangeIn.className = 'nl-input nl-input-sm';
        rangeIn.placeholder = 'págs. 40–75';
        const addBtn = document.createElement('button');
        addBtn.type = 'submit';
        addBtn.className = 'btn-open-pdf btn-sm';
        addBtn.textContent = 'Adicionar';
        form.addEventListener('submit', async function (e) {
          e.preventDefault();
          const t = txtIn.value.trim();
          if (!t) return;
          const now = Date.now();
          state.study.checklist.push({
            id: NLMath.generateUuid(),
            text: t,
            pageRange: rangeIn.value.trim(),
            done: false,
            author: state.settings.authorName || 'Você',
            createdAt: now,
            updatedAt: now,
            deleted: false
          });
          txtIn.value = '';
          rangeIn.value = '';
          await persistStudy();
          render();
        });
        form.appendChild(txtIn);
        form.appendChild(rangeIn);
        form.appendChild(addBtn);

        body.appendChild(form);
        body.appendChild(listEl);
        render();
      }
    });
  }

  // -------------------- Menu de Ferramentas de Estudo --------------------
  async function openStudyToolsMenu() {
    const stats = NL.storage ? await NL.storage.getStats() : { days: {}, streak: 0, totalReadingSeconds: 0 };
    const today = stats.days[todayKey()] || { pages: 0, seconds: 0 };
    const goal = state.settings.dailyGoalPages || 20;
    const dueCount = (state.study.flashcards || []).filter(function (c) { return NLStudyLogic.isCardDue(c); }).length;

    NL.openModal({
      title: 'Ferramentas de Estudo e Colegas',
      wide: true,
      renderBody: function (body, close) {
        const statsBar = document.createElement('div');
        statsBar.className = 'study-stats-bar';
        statsBar.textContent = 'Hoje: ' + today.pages + '/' + goal + ' págs · ' +
          Math.round((today.seconds || 0) / 60) + ' min · Sequência: ' + (stats.streak || 0) + ' dia(s) · Flashcards pendentes: ' + dueCount;
        body.appendChild(statsBar);

        const grid = document.createElement('div');
        grid.className = 'tools-grid';

        const tools = [
          { title: 'Buscar no Documento', desc: 'Pesquisar palavras e frases (Ctrl+F)', run: function () { close(); NL.openThumbnails('search'); } },
          { title: 'Abrir Outro PDF', desc: 'Carregar outro livro ou pacote .nocturna.json', run: function () { close(); if (dom.btnOpenAnother) dom.btnOpenAnother.click(); } },
          { title: 'Voltar à Biblioteca', desc: 'Ver estante recente e tags', run: function () { close(); NL.goToWelcomeHome(); } },
          { title: 'Modo de Leitura', desc: 'Alternar Dupla / Única / Contínua (' + state.viewMode + ')', run: function () { close(); NL.cycleViewMode(); } },
          { title: 'Aumentar Zoom (+)', desc: 'Atual: ' + Math.round(state.zoom * 100) + '%', run: function () { NL.zoomIn(); } },
          { title: 'Diminuir Zoom (−)', desc: 'Atual: ' + Math.round(state.zoom * 100) + '%', run: function () { NL.zoomOut(); } },
          { title: 'Ajustar à Tela (0)', desc: 'Resetar zoom e centralizar página', run: function () { close(); NL.zoomFit(); } },
          { title: 'Girar Página +90°', desc: 'Atual: ' + state.rotation + '° (útil p/ scans)', run: function () { close(); NL.rotatePages(); } },
          { title: 'Grifar Área (Retângulo)', desc: 'Marcar fórmulas, gráficos ou scans', run: function () { close(); NL.toggleAreaHighlightMode(); } },
          { title: 'Flashcards (SM-2)', desc: dueCount + ' para revisar · Exportar Anki (.tsv)', run: function () { openFlashcardReviewModal(); } },
          { title: 'Bloco de Notas Lateral', desc: 'Rascunho livre sincronizado com este livro', run: function () { close(); toggleScratchpad(); } },
          { title: 'Roteiro de Leitura', desc: 'Checklist de capítulos compartilhável', run: function () { openChecklistModal(); } },
          { title: pomodoro.running ? 'Pausar Pomodoro' : 'Iniciar Pomodoro', desc: formatTimer(pomodoro.remainingSec) + ' (' + state.settings.pomodoroFocusMin + '/' + state.settings.pomodoroBreakMin + ' min)', run: function () { close(); startStopPomodoro(); } },
          { title: 'Ouvir Página (TTS)', desc: tts.speaking ? 'Parar leitura em voz alta' : 'Voz local ' + (state.settings.ttsRate || 1).toFixed(1) + 'x', run: function () { close(); tts.toggle(); } },
          { title: 'Régua de Leitura', desc: state.readingRuler ? 'Desativar guia de linha' : 'Ativar guia horizontal de foco', run: function () { close(); NL.toggleReadingRuler(); } },
          { title: 'Recortar Margens', desc: state.cropMargins ? 'Mostrar margens originais' : 'Ampliar área útil do texto', run: function () { close(); NL.toggleCropMargins(); } },
          { title: 'Capa Isolada (Dupla)', desc: state.separateCover ? 'Ativa: pág. 1 sozinha (livros)' : 'Inativa: pares (1–2), (3–4) (slides)', run: function () { close(); NL.toggleSeparateCover(); } },
          { title: 'Salvar p/ Continuar Depois', desc: 'Salvar livro na lista com status, nota e cópia offline', run: function () { openSaveCurrentToListModal(); } },
          { title: 'Exportar Lista de Livros', desc: 'Baixar .nocturna-lista.json p/ levar a outro aparelho', run: function () { close(); exportReadingList(); } },
          { title: 'Carregar Lista de Livros', desc: 'Mesclar lista .nocturna-lista.json salva', run: function () { close(); triggerImportReadingList(); } },
          { title: 'Exportar .nocturna.json', desc: 'Compartilhar grifos e dúvidas com colegas', run: function () { close(); if (NL.collab) NL.collab.exportPackage(); } },
          { title: 'Importar de Colega', desc: 'Mesclar pacote .nocturna.json', run: function () { close(); if (NL.collab) NL.collab.triggerImportPackage(); } },
          { title: 'Exportar Markdown', desc: 'Resumo p/ Obsidian, Notion ou Logseq', run: function () { close(); exportMarkdown(); } },
          { title: 'Guia Imprimível (HTML)', desc: 'Resumo consolidado da turma p/ imprimir', run: function () { close(); exportPrintable(); } },
          { title: 'Copiar Link de Estudo', desc: 'Deep link (#doc&p) para WhatsApp/Discord', run: function () { close(); if (NL.collab) NL.collab.copyDeepLinkForPage(state.currentPage); } },
          { title: 'Modo Monitoria', desc: state.isPresenterMode ? 'Sair do modo apresentação' : 'Ponteiro laser + ocultar notas privadas', run: function () { close(); if (NL.collab) NL.collab.togglePresenterMode(); } },
          { title: 'Salvar PDF Offline', desc: 'Guardar cópia local no IndexedDB', run: function () { close(); saveCurrentPdfOffline(); } },
          { title: 'Configurações', desc: 'Perfil de autor, tema, metas e backup', run: function () { openSettingsModal(); } }
        ];

        tools.forEach(function (t) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'tool-card-btn';
          const h = document.createElement('strong');
          h.textContent = t.title;
          const d = document.createElement('span');
          d.textContent = t.desc;
          btn.appendChild(h);
          btn.appendChild(d);
          btn.addEventListener('click', t.run);
          grid.appendChild(btn);
        });
        body.appendChild(grid);
      }
    });
  }

  function exportMarkdown() {
    const md = NLStudyLogic.exportAnnotationsToMarkdown(
      { title: state.currentTitle, totalPages: state.totalPages, hash: state.currentFileHash },
      state.study.annotations,
      state.study.bookmarks,
      state.study.checklist
    );
    NL.downloadFile(md, NL.safeFilename(state.currentTitle) + '_caderno.md', 'text/markdown;charset=utf-8');
    NL.showToast('Caderno exportado em Markdown!', 'success');
  }

  function exportPrintable() {
    const html = NLStudyLogic.exportPrintableHtml(
      { title: state.currentTitle, totalPages: state.totalPages, hash: state.currentFileHash },
      state.study.annotations,
      state.study.bookmarks,
      state.study.checklist
    );
    NL.downloadFile(html, NL.safeFilename(state.currentTitle) + '_guia.html', 'text/html;charset=utf-8');
    NL.showToast('Guia HTML imprimível exportado!', 'success');
  }

  async function saveCurrentPdfOffline() {
    if (!NL.storage || !state.currentArrayBuffer || state.isDemoBook) {
      NL.showToast('Abra um PDF real para salvar offline.', 'info');
      return;
    }
    const ok = await NL.storage.saveCachedPdf(state.currentFileHash, state.currentTitle, state.currentArrayBuffer);
    NL.showToast(ok ? 'Cópia offline salva na sua biblioteca (' + NL.formatBytes(state.currentFileSize) + ').' : 'Não foi possível salvar offline (espaço insuficiente?).', ok ? 'success' : 'error');
  }

  // -------------------- Configurações e Backup --------------------
  async function openSettingsModal() {
    const cachedInfo = NL.storage ? await NL.storage.getCachedFilesInfo() : { count: 0, totalBytes: 0 };
    NL.openModal({
      title: 'Configurações do Nocturna Libri',
      renderBody: function (body, close) {
        function addField(labelText, el) {
          const l = document.createElement('label');
          l.className = 'field-label';
          l.textContent = labelText;
          l.appendChild(el);
          body.appendChild(l);
        }

        const nameIn = document.createElement('input');
        nameIn.type = 'text';
        nameIn.className = 'nl-input';
        nameIn.value = state.settings.authorName || 'Você';
        addField('Seu nome nas anotações compartilhadas:', nameIn);

        const colorIn = document.createElement('input');
        colorIn.type = 'color';
        colorIn.className = 'nl-color-input';
        colorIn.value = state.settings.authorColor || '#cfa863';
        addField('Sua cor de autor:', colorIn);

        const themeSel = document.createElement('select');
        themeSel.className = 'nl-select';
        [
          { v: 'cream', l: 'Papel Creme (Clássico)' },
          { v: 'light', l: 'Claro Neutro' },
          { v: 'sepia', l: 'Sépia Suave' },
          { v: 'night', l: 'Noturno (Inversão calibrada)' },
          { v: 'contrast', l: 'Alto Contraste' }
        ].forEach(function (o) {
          const opt = document.createElement('option');
          opt.value = o.v;
          opt.textContent = o.l;
          if (state.theme === o.v) opt.selected = true;
          themeSel.appendChild(opt);
        });
        addField('Tema de leitura:', themeSel);

        const citeSel = document.createElement('select');
        citeSel.className = 'nl-select';
        [
          { v: 'default', l: 'Padrão (“trecho” — Título, p. X)' },
          { v: 'abnt', l: 'ABNT simplificada (“trecho” (TÍTULO, p. X).)' }
        ].forEach(function (o) {
          const opt = document.createElement('option');
          opt.value = o.v;
          opt.textContent = o.l;
          if (state.settings.citationStyle === o.v) opt.selected = true;
          citeSel.appendChild(opt);
        });
        addField('Formato de cópia de citação:', citeSel);

        const goalIn = document.createElement('input');
        goalIn.type = 'number';
        goalIn.min = '1';
        goalIn.max = '500';
        goalIn.className = 'nl-input';
        goalIn.value = String(state.settings.dailyGoalPages || 20);
        addField('Meta diária (páginas):', goalIn);

        const pomRow = document.createElement('div');
        pomRow.className = 'modal-meta-row';
        const pomF = document.createElement('input');
        pomF.type = 'number';
        pomF.min = '5';
        pomF.max = '120';
        pomF.className = 'nl-input nl-input-sm';
        pomF.value = String(state.settings.pomodoroFocusMin || 25);
        const pomB = document.createElement('input');
        pomB.type = 'number';
        pomB.min = '1';
        pomB.max = '60';
        pomB.className = 'nl-input nl-input-sm';
        pomB.value = String(state.settings.pomodoroBreakMin || 5);
        pomRow.appendChild(document.createTextNode('Pomodoro (min): Foco '));
        pomRow.appendChild(pomF);
        pomRow.appendChild(document.createTextNode(' / Pausa '));
        pomRow.appendChild(pomB);
        body.appendChild(pomRow);

        const ttsIn = document.createElement('input');
        ttsIn.type = 'number';
        ttsIn.step = '0.1';
        ttsIn.min = '0.7';
        ttsIn.max = '2.0';
        ttsIn.className = 'nl-input';
        ttsIn.value = String(state.settings.ttsRate || 1.0);
        addField('Velocidade da leitura em voz alta (TTS):', ttsIn);

        const cacheChkWrap = document.createElement('label');
        cacheChkWrap.className = 'inline-check';
        const cacheChk = document.createElement('input');
        cacheChk.type = 'checkbox';
        cacheChk.checked = Boolean(state.settings.autoSavePdfOffline);
        cacheChkWrap.appendChild(cacheChk);
        cacheChkWrap.appendChild(document.createTextNode(' Salvar PDFs automaticamente no navegador (' + cachedInfo.count + ' arquivos · ' + NL.formatBytes(cachedInfo.totalBytes) + ')'));
        body.appendChild(cacheChkWrap);

        const backupRow = document.createElement('div');
        backupRow.className = 'modal-toolbar';
        backupRow.style.marginTop = '12px';
        const bExp = document.createElement('button');
        bExp.type = 'button';
        bExp.className = 'btn-secondary';
        bExp.textContent = 'Backup Completo (JSON)';
        bExp.addEventListener('click', exportFullBackupFile);
        const bImp = document.createElement('button');
        bImp.type = 'button';
        bImp.className = 'btn-secondary';
        bImp.textContent = 'Restaurar Backup';
        bImp.addEventListener('click', triggerRestoreBackup);
        backupRow.appendChild(bExp);
        backupRow.appendChild(bImp);
        body.appendChild(backupRow);

        const actions = document.createElement('div');
        actions.className = 'modal-actions';
        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'btn-open-pdf btn-sm';
        saveBtn.textContent = 'Salvar Preferências';
        saveBtn.addEventListener('click', async function () {
          const next = await NL.storage.saveSettings({
            authorName: nameIn.value.trim() || 'Você',
            authorColor: colorIn.value || '#cfa863',
            theme: themeSel.value,
            citationStyle: citeSel.value,
            dailyGoalPages: Math.max(1, parseInt(goalIn.value, 10) || 20),
            pomodoroFocusMin: Math.max(5, parseInt(pomF.value, 10) || 25),
            pomodoroBreakMin: Math.max(1, parseInt(pomB.value, 10) || 5),
            ttsRate: NLMath.clamp(parseFloat(ttsIn.value) || 1.0, 0.7, 2.0),
            autoSavePdfOffline: cacheChk.checked
          });
          state.settings = next;
          NL.applyTheme(next.theme);
          resetPomodoro();
          close();
          NL.showToast('Configurações salvas!', 'success', 2000);
        });
        actions.appendChild(saveBtn);
        body.appendChild(actions);
      }
    });
  }

  async function exportFullBackupFile() {
    if (!NL.storage) return;
    const backup = await NL.storage.exportFullBackup();
    NL.downloadFile(JSON.stringify(backup, null, 2), 'nocturna_backup_' + todayKey() + '.json', 'application/json');
    NL.showToast('Backup completo exportado!', 'success');
  }

  function triggerRestoreBackup() {
    if (!dom.backupFileInput) return;
    dom.backupFileInput.value = '';
    dom.backupFileInput.click();
  }

  if (dom.backupFileInput) {
    dom.backupFileInput.addEventListener('change', async function (e) {
      const file = e.target.files && e.target.files[0];
      if (!file || !NL.storage) return;
      try {
        const text = await file.text();
        const res = await NL.storage.importFullBackup(text);
        state.settings = await NL.storage.getSettings();
        NL.applyTheme(state.settings.theme);
        renderLibrary();
        NL.showToast('Backup restaurado: ' + res.booksCount + ' livro(s) e ' + res.studyCount + ' caderno(s).', 'success', 4500);
      } catch (err) {
        NL.showToast('Erro ao restaurar backup: ' + (err.message || ''), 'error');
      }
    });
  }

  // -------------------- Biblioteca e Lista de Livros --------------------
  async function saveCurrentBookToListRecord(overrides) {
    if (!NL.storage || !state.currentFileHash || state.isDemoBook) return null;
    const existing = await NL.storage.getBook(state.currentFileHash);
    const now = Date.now();
    const record = Object.assign({
      hash: state.currentFileHash,
      title: state.currentTitle || 'Documento',
      author: '',
      notes: '',
      fileSize: state.currentFileSize || 0,
      totalPages: state.totalPages || 0,
      tags: [],
      status: 'reading',
      readingSeconds: 0,
      isPlanned: false,
      createdAt: now
    }, existing || {}, overrides || {}, {
      totalPages: state.totalPages || (existing && existing.totalPages) || 0,
      lastPage: state.currentPage,
      lastReadAt: now,
      updatedAt: now
    });
    await NL.storage.saveBook(record);
    return record;
  }

  async function openSaveCurrentToListModal() {
    if (!state.pdfDoc || state.isDemoBook) {
      NL.showToast('Abra um PDF real para salvar na sua lista de continuidade.', 'info');
      return;
    }
    const existing = (NL.storage && await NL.storage.getBook(state.currentFileHash)) || {};
    const cached = NL.storage ? await NL.storage.getCachedPdf(state.currentFileHash) : null;

    NL.openModal({
      title: 'Salvar na Lista p/ Continuar Depois',
      renderBody: function (body, close) {
        const info = document.createElement('p');
        info.className = 'dialog-message';
        info.textContent = 'Posição atual: Página ' + state.currentPage + ' de ' + state.totalPages;
        body.appendChild(info);

        const titleIn = document.createElement('input');
        titleIn.type = 'text';
        titleIn.className = 'nl-input';
        titleIn.value = existing.title || state.currentTitle || '';
        const l1 = document.createElement('label');
        l1.className = 'field-label';
        l1.textContent = 'Título:';
        l1.appendChild(titleIn);

        const authorIn = document.createElement('input');
        authorIn.type = 'text';
        authorIn.className = 'nl-input';
        authorIn.value = existing.author || '';
        authorIn.placeholder = 'Ex.: Guidorizzi, Prof. Maria';
        const lAuthor = document.createElement('label');
        lAuthor.className = 'field-label';
        lAuthor.textContent = 'Autor / Professor (opcional):';
        lAuthor.appendChild(authorIn);

        const stSel = document.createElement('select');
        stSel.className = 'nl-select';
        [
          { v: 'reading', l: 'Lendo' },
          { v: 'later', l: 'Ler depois' },
          { v: 'review', l: 'Para revisar' },
          { v: 'done', l: 'Concluído' }
        ].forEach(function (o) {
          const opt = document.createElement('option');
          opt.value = o.v;
          opt.textContent = o.l;
          if ((existing.status || 'reading') === o.v) opt.selected = true;
          stSel.appendChild(opt);
        });
        const lSt = document.createElement('label');
        lSt.className = 'field-label';
        lSt.textContent = 'Status:';
        lSt.appendChild(stSel);

        const tagsIn = document.createElement('input');
        tagsIn.type = 'text';
        tagsIn.className = 'nl-input';
        tagsIn.value = (existing.tags || []).join(', ');
        tagsIn.placeholder = 'ex.: Cálculo II, Prova 1';
        const lTags = document.createElement('label');
        lTags.className = 'field-label';
        lTags.textContent = 'Matérias / Tags (vírgula):';
        lTags.appendChild(tagsIn);

        const noteIn = document.createElement('textarea');
        noteIn.className = 'nl-textarea';
        noteIn.rows = 2;
        noteIn.value = existing.notes || '';
        noteIn.placeholder = 'Ex.: Parei no exercício 4 antes da seção 3.2';
        const lNote = document.createElement('label');
        lNote.className = 'field-label';
        lNote.textContent = 'Onde parei / observação:';
        lNote.appendChild(noteIn);

        const cacheWrap = document.createElement('label');
        cacheWrap.className = 'inline-check';
        const cacheChk = document.createElement('input');
        cacheChk.type = 'checkbox';
        cacheChk.checked = Boolean(cached) || state.currentFileSize <= 30 * 1024 * 1024;
        cacheWrap.appendChild(cacheChk);
        cacheWrap.appendChild(document.createTextNode(
          cached
            ? ' Cópia offline já salva neste aparelho (' + NL.formatBytes(state.currentFileSize) + ')'
            : ' Salvar cópia offline neste aparelho p/ reabrir com 1 toque (' + NL.formatBytes(state.currentFileSize) + ')'
        ));

        const actions = document.createElement('div');
        actions.className = 'modal-actions';
        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'btn-open-pdf btn-sm';
        saveBtn.textContent = 'Salvar na Lista';
        saveBtn.addEventListener('click', async function () {
          await saveCurrentBookToListRecord({
            title: titleIn.value.trim() || state.currentTitle,
            author: authorIn.value.trim(),
            status: stSel.value,
            tags: tagsIn.value.split(',').map(function (t) { return t.trim(); }).filter(Boolean),
            notes: noteIn.value.trim(),
            isPlanned: false
          });
          if (cacheChk.checked && state.currentArrayBuffer && !cached) {
            await NL.storage.saveCachedPdf(state.currentFileHash, state.currentTitle, state.currentArrayBuffer);
          }
          renderLibrary();
          close();
          NL.showToast('Livro salvo na sua lista (pág. ' + state.currentPage + ')!', 'success', 3200);
        });
        actions.appendChild(saveBtn);

        body.appendChild(l1);
        body.appendChild(lAuthor);
        body.appendChild(lSt);
        body.appendChild(lTags);
        body.appendChild(lNote);
        body.appendChild(cacheWrap);
        body.appendChild(actions);
      }
    });
  }

  function openAddPlannedBookModal() {
    NL.openModal({
      title: 'Adicionar Livro à Lista',
      focusSelector: 'input',
      renderBody: function (body, close) {
        const titleIn = document.createElement('input');
        titleIn.type = 'text';
        titleIn.className = 'nl-input';
        titleIn.placeholder = 'Ex.: Cálculo Vol. 1 — Cap. 3';
        const l1 = document.createElement('label');
        l1.className = 'field-label';
        l1.textContent = 'Título do livro ou apostila:';
        l1.appendChild(titleIn);

        const authorIn = document.createElement('input');
        authorIn.type = 'text';
        authorIn.className = 'nl-input';
        authorIn.placeholder = 'Autor ou disciplina';
        const l2 = document.createElement('label');
        l2.className = 'field-label';
        l2.textContent = 'Autor (opcional):';
        l2.appendChild(authorIn);

        const pagesRow = document.createElement('div');
        pagesRow.className = 'modal-meta-row';
        const curPageIn = document.createElement('input');
        curPageIn.type = 'number';
        curPageIn.min = '1';
        curPageIn.value = '1';
        curPageIn.className = 'nl-input nl-input-sm';
        const totPageIn = document.createElement('input');
        totPageIn.type = 'number';
        totPageIn.min = '0';
        totPageIn.value = '0';
        totPageIn.className = 'nl-input nl-input-sm';
        pagesRow.appendChild(document.createTextNode('Pág. atual '));
        pagesRow.appendChild(curPageIn);
        pagesRow.appendChild(document.createTextNode(' de '));
        pagesRow.appendChild(totPageIn);

        const stSel = document.createElement('select');
        stSel.className = 'nl-select';
        [
          { v: 'later', l: 'Ler depois' },
          { v: 'reading', l: 'Lendo' },
          { v: 'review', l: 'Para revisar' },
          { v: 'done', l: 'Concluído' }
        ].forEach(function (o) {
          const opt = document.createElement('option');
          opt.value = o.v;
          opt.textContent = o.l;
          stSel.appendChild(opt);
        });
        const l3 = document.createElement('label');
        l3.className = 'field-label';
        l3.textContent = 'Status:';
        l3.appendChild(stSel);

        const tagsIn = document.createElement('input');
        tagsIn.type = 'text';
        tagsIn.className = 'nl-input';
        tagsIn.placeholder = 'ex.: Prova 1, Grupo';
        const l4 = document.createElement('label');
        l4.className = 'field-label';
        l4.textContent = 'Matérias / Tags (vírgula):';
        l4.appendChild(tagsIn);

        const noteIn = document.createElement('textarea');
        noteIn.className = 'nl-textarea';
        noteIn.rows = 2;
        noteIn.placeholder = 'Onde parei ou motivo para ler depois...';
        const l5 = document.createElement('label');
        l5.className = 'field-label';
        l5.textContent = 'Observação (opcional):';
        l5.appendChild(noteIn);

        const actions = document.createElement('div');
        actions.className = 'modal-actions';
        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'btn-open-pdf btn-sm';
        addBtn.textContent = 'Adicionar à Lista';
        addBtn.addEventListener('click', async function () {
          const title = titleIn.value.trim();
          if (!title) {
            NL.showToast('Informe o título do livro.', 'error');
            return;
          }
          const totalPages = Math.max(0, parseInt(totPageIn.value, 10) || 0);
          const rawPage = Math.max(1, parseInt(curPageIn.value, 10) || 1);
          const lastPage = totalPages > 0 ? Math.min(rawPage, totalPages) : rawPage;
          const now = Date.now();
          await NL.storage.saveBook({
            hash: 'plan_' + NLMath.generateUuid(),
            title: title,
            author: authorIn.value.trim(),
            notes: noteIn.value.trim(),
            tags: tagsIn.value.split(',').map(function (t) { return t.trim(); }).filter(Boolean),
            status: stSel.value,
            lastPage: lastPage,
            totalPages: totalPages,
            isPlanned: true,
            createdAt: now,
            lastReadAt: now,
            updatedAt: now
          });
          renderLibrary();
          close();
          NL.showToast('Livro adicionado à sua lista!', 'success', 2400);
        });
        actions.appendChild(addBtn);

        body.appendChild(l1);
        body.appendChild(l2);
        body.appendChild(pagesRow);
        body.appendChild(l3);
        body.appendChild(l4);
        body.appendChild(l5);
        body.appendChild(actions);
      }
    });
  }

  async function exportReadingList() {
    if (!NL.storage || !window.NLReadingList) return;
    const books = await NL.storage.listBooks();
    if (!books.length) {
      NL.showToast('Sua lista ainda está vazia. Abra ou adicione livros primeiro.', 'info');
      return;
    }
    const pkg = window.NLReadingList.createReadingListPackage(books, 'Lista de Leitura — Nocturna Libri');
    NL.downloadFile(
      JSON.stringify(pkg, null, 2),
      'nocturna_lista_' + todayKey() + '.nocturna-lista.json',
      'application/json;charset=utf-8'
    );
    NL.showToast('Lista salva com ' + pkg.books.length + ' livro(s)! Guarde ou envie p/ outro aparelho.', 'success', 4200);
  }

  function triggerImportReadingList() {
    if (!dom.readingListInput) return;
    dom.readingListInput.value = '';
    dom.readingListInput.click();
  }

  async function importReadingListFile(file) {
    if (!file || !NL.storage || !window.NLReadingList) return;
    try {
      const text = await file.text();
      const validation = window.NLReadingList.parseAndValidateReadingList(text);
      if (!validation.ok) {
        NL.showToast(validation.error, 'error', 5000);
        return;
      }
      const currentBooks = await NL.storage.listBooks();
      const merged = window.NLReadingList.mergeReadingLists(currentBooks, validation.data.books);
      for (let i = 0; i < merged.books.length; i++) {
        await NL.storage.saveBook(merged.books[i]);
      }
      await renderLibrary();
      NL.showToast(
        'Lista carregada! +' + merged.added + ' novo(s), ' + merged.updated + ' atualizado(s).',
        'success',
        4500
      );
    } catch (err) {
      NL.showToast('Erro ao carregar lista de livros.', 'error');
    }
  }

  if (dom.readingListInput) {
    dom.readingListInput.addEventListener('change', function (e) {
      if (e.target.files && e.target.files[0]) {
        importReadingListFile(e.target.files[0]);
      }
    });
  }
  if (dom.btnListAdd) dom.btnListAdd.addEventListener('click', openAddPlannedBookModal);
  if (dom.btnListExport) dom.btnListExport.addEventListener('click', exportReadingList);
  if (dom.btnListImport) dom.btnListImport.addEventListener('click', triggerImportReadingList);

  async function renderLibrary() {
    if (!NL.storage || !dom.libraryGrid || !dom.librarySection) return;
    const allBooks = await NL.storage.listBooks();
    const cachedInfo = await NL.storage.getCachedFilesInfo();
    const cachedSet = new Set(cachedInfo.hashes || []);

    // Botão rápido de destaque "Continuar última leitura" logo abaixo de "Abrir PDF"
    if (dom.btnContinueLast) {
      const latestCached = allBooks.find(function (b) { return cachedSet.has(b.hash); });
      if (latestCached) {
        const shortTitle = (latestCached.title || 'Livro').replace(/\.pdf$/i, '');
        const clipped = shortTitle.length > 28 ? shortTitle.slice(0, 27) + '…' : shortTitle;
        dom.btnContinueLast.hidden = false;
        dom.btnContinueLast.textContent = 'Continuar: ' + clipped + ' (pág. ' + (latestCached.lastPage || 1) + ')';
        dom.btnContinueLast.onclick = function () {
          NL.openCachedBook(latestCached.hash, latestCached.title);
        };
      } else {
        dom.btnContinueLast.hidden = true;
        dom.btnContinueLast.onclick = null;
      }
    }

    const q = NLMath.normalizeSearchText((dom.librarySearch && dom.librarySearch.value) || '');
    const statusFilter = (dom.libraryFilterStatus && dom.libraryFilterStatus.value) || 'all';

    const filtered = allBooks.filter(function (b) {
      if (statusFilter !== 'all' && (b.status || 'reading') !== statusFilter) return false;
      if (!q) return true;
      const hay = NLMath.normalizeSearchText((b.title || '') + ' ' + (b.author || '') + ' ' + (b.notes || '') + ' ' + ((b.tags || []).join(' ')));
      return hay.indexOf(q) !== -1;
    });

    dom.librarySection.hidden = false;
    dom.libraryGrid.innerHTML = '';
    if (dom.libraryEmptyHint) {
      if (allBooks.length === 0) {
        dom.libraryEmptyHint.hidden = false;
        dom.libraryEmptyHint.textContent = 'Sua lista ainda está vazia. Abra um PDF ou clique em "+ Adicionar Livro" e depois em "Salvar Lista" para continuar depois em qualquer dispositivo.';
      } else if (filtered.length === 0) {
        dom.libraryEmptyHint.hidden = false;
        dom.libraryEmptyHint.textContent = 'Nenhum livro corresponde ao filtro atual.';
      } else {
        dom.libraryEmptyHint.hidden = true;
      }
    }

    const statusLabels = (window.NLReadingList && window.NLReadingList.STATUS_LABELS)
      ? window.NLReadingList.STATUS_LABELS
      : { reading: 'Lendo', later: 'Ler depois', review: 'Revisar', done: 'Concluído' };

    const frag = document.createDocumentFragment();
    filtered.forEach(function (book) {
      const card = document.createElement('article');
      card.className = 'lib-card';

      const cover = document.createElement('div');
      cover.className = 'lib-cover';
      if (book.coverDataUrl && book.coverDataUrl.startsWith('data:image/')) {
        const img = document.createElement('img');
        img.src = book.coverDataUrl;
        img.alt = 'Capa de ' + (book.title || 'livro');
        cover.appendChild(img);
      } else {
        cover.textContent = book.isPlanned ? 'LISTA' : 'PDF';
      }

      const info = document.createElement('div');
      info.className = 'lib-info';
      const title = document.createElement('h4');
      title.className = 'lib-title';
      title.textContent = (book.title || 'Documento').replace(/\.pdf$/i, '');

      const pct = book.totalPages ? Math.min(100, Math.round(((book.lastPage || 1) / book.totalPages) * 100)) : 0;
      const prog = document.createElement('div');
      prog.className = 'lib-progress';
      const fill = document.createElement('span');
      fill.style.width = pct + '%';
      prog.appendChild(fill);

      const meta = document.createElement('div');
      meta.className = 'lib-meta';
      meta.textContent = 'Pág. ' + (book.lastPage || 1) + '/' + (book.totalPages || '?') +
        (book.totalPages ? ' (' + pct + '%)' : '') + ' · ' +
        (statusLabels[book.status] || 'Lendo') + (cachedSet.has(book.hash) ? ' · Offline' : '');

      const tagLine = document.createElement('div');
      tagLine.className = 'lib-tags';
      (book.tags || []).slice(0, 4).forEach(function (t) {
        const chip = document.createElement('span');
        chip.className = 'lib-tag-chip';
        chip.textContent = t;
        tagLine.appendChild(chip);
      });

      const actions = document.createElement('div');
      actions.className = 'lib-actions';
      const isCached = cachedSet.has(book.hash);
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = isCached ? 'btn-open-pdf btn-xs' : 'btn-secondary btn-xs';
      openBtn.textContent = isCached
        ? 'Continuar · pág. ' + (book.lastPage || 1)
        : 'Re-vincular PDF';
      openBtn.addEventListener('click', function () {
        if (isCached) {
          NL.openCachedBook(book.hash, book.title);
        } else {
          dom.fileInput.value = '';
          dom.fileInput.click();
        }
      });

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-icon-xs';
      editBtn.title = 'Editar página, nota, tags e status';
      editBtn.textContent = '✎';
      editBtn.addEventListener('click', function () {
        openBookMetaModal(book);
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-icon-xs';
      delBtn.title = 'Remover da lista';
      delBtn.textContent = '×';
      delBtn.addEventListener('click', async function () {
        if (!confirm('Remover "' + book.title + '" da sua lista?')) return;
        await NL.storage.deleteBook(book.hash);
        renderLibrary();
      });

      actions.appendChild(openBtn);
      actions.appendChild(editBtn);
      actions.appendChild(delBtn);

      info.appendChild(title);
      if (book.author) {
        const authEl = document.createElement('div');
        authEl.className = 'lib-author';
        authEl.textContent = book.author;
        info.appendChild(authEl);
      }
      info.appendChild(prog);
      info.appendChild(meta);
      if (book.notes) {
        const noteEl = document.createElement('div');
        noteEl.className = 'lib-note';
        noteEl.textContent = book.notes;
        info.appendChild(noteEl);
      }
      if ((book.tags || []).length) info.appendChild(tagLine);
      info.appendChild(actions);

      card.appendChild(cover);
      card.appendChild(info);
      frag.appendChild(card);
    });
    dom.libraryGrid.appendChild(frag);
  }

  function openBookMetaModal(book) {
    NL.openModal({
      title: 'Organizar Livro na Lista',
      renderBody: function (body, close) {
        const titleIn = document.createElement('input');
        titleIn.type = 'text';
        titleIn.className = 'nl-input';
        titleIn.value = book.title || '';
        const l1 = document.createElement('label');
        l1.className = 'field-label';
        l1.textContent = 'Título exibido:';
        l1.appendChild(titleIn);

        const authorIn = document.createElement('input');
        authorIn.type = 'text';
        authorIn.className = 'nl-input';
        authorIn.value = book.author || '';
        const lAuthor = document.createElement('label');
        lAuthor.className = 'field-label';
        lAuthor.textContent = 'Autor (opcional):';
        lAuthor.appendChild(authorIn);

        const pagesRow = document.createElement('div');
        pagesRow.className = 'modal-meta-row';
        const curPageIn = document.createElement('input');
        curPageIn.type = 'number';
        curPageIn.min = '1';
        curPageIn.value = String(book.lastPage || 1);
        curPageIn.className = 'nl-input nl-input-sm';
        const totPageIn = document.createElement('input');
        totPageIn.type = 'number';
        totPageIn.min = '0';
        totPageIn.value = String(book.totalPages || 0);
        totPageIn.className = 'nl-input nl-input-sm';
        pagesRow.appendChild(document.createTextNode('Pág. atual '));
        pagesRow.appendChild(curPageIn);
        pagesRow.appendChild(document.createTextNode(' de '));
        pagesRow.appendChild(totPageIn);

        const tagsIn = document.createElement('input');
        tagsIn.type = 'text';
        tagsIn.className = 'nl-input';
        tagsIn.value = (book.tags || []).join(', ');
        tagsIn.placeholder = 'ex.: Cálculo II, Prova 1';
        const l2 = document.createElement('label');
        l2.className = 'field-label';
        l2.textContent = 'Matérias / Tags (vírgula):';
        l2.appendChild(tagsIn);

        const stSel = document.createElement('select');
        stSel.className = 'nl-select';
        [
          { v: 'reading', l: 'Lendo' },
          { v: 'later', l: 'Ler depois' },
          { v: 'review', l: 'Para revisar' },
          { v: 'done', l: 'Concluído' }
        ].forEach(function (o) {
          const opt = document.createElement('option');
          opt.value = o.v;
          opt.textContent = o.l;
          if ((book.status || 'reading') === o.v) opt.selected = true;
          stSel.appendChild(opt);
        });
        const l3 = document.createElement('label');
        l3.className = 'field-label';
        l3.textContent = 'Status:';
        l3.appendChild(stSel);

        const noteIn = document.createElement('textarea');
        noteIn.className = 'nl-textarea';
        noteIn.rows = 2;
        noteIn.value = book.notes || '';
        noteIn.placeholder = 'Onde parei / observação';
        const l4 = document.createElement('label');
        l4.className = 'field-label';
        l4.textContent = 'Onde parei / observação:';
        l4.appendChild(noteIn);

        const actions = document.createElement('div');
        actions.className = 'modal-actions';
        const save = document.createElement('button');
        save.type = 'button';
        save.className = 'btn-open-pdf btn-sm';
        save.textContent = 'Salvar';
        save.addEventListener('click', async function () {
          const tot = Math.max(0, parseInt(totPageIn.value, 10) || 0);
          const rawP = Math.max(1, parseInt(curPageIn.value, 10) || 1);
          book.title = titleIn.value.trim() || book.title;
          book.author = authorIn.value.trim();
          book.totalPages = tot;
          book.lastPage = tot > 0 ? Math.min(rawP, tot) : rawP;
          book.tags = tagsIn.value.split(',').map(function (t) { return t.trim(); }).filter(Boolean);
          book.status = stSel.value;
          book.notes = noteIn.value.trim();
          book.updatedAt = Date.now();
          await NL.storage.saveBook(book);
          close();
          renderLibrary();
        });
        actions.appendChild(save);

        body.appendChild(l1);
        body.appendChild(lAuthor);
        body.appendChild(pagesRow);
        body.appendChild(l2);
        body.appendChild(l3);
        body.appendChild(l4);
        body.appendChild(actions);
      }
    });
  }

  // -------------------- Command Palette (Ctrl+K) --------------------
  function openCommandPalette() {
    const commands = [
      { label: 'Ir para página…', hint: 'G', run: function () { dom.btnJumpDialog.click(); } },
      { label: 'Buscar no documento', hint: 'Ctrl+F', run: function () { NL.openThumbnails('search'); } },
      { label: 'Abrir Sumário (Índice)', hint: '', run: function () { NL.openThumbnails('outline'); } },
      { label: 'Abrir Miniaturas', hint: '', run: function () { NL.openThumbnails('thumbs'); } },
      { label: 'Abrir Caderno de Anotações', hint: '', run: function () { NL.openThumbnails('notes'); } },
      { label: 'Marcar / Desmarcar página atual', hint: 'B', run: function () { toggleBookmark(state.currentPage); } },
      { label: 'Alternar modo (Dupla / Única / Contínuo)', hint: 'M', run: function () { NL.cycleViewMode(); } },
      { label: 'Alternar Capa Isolada (livro vs. slides)', hint: '', run: function () { NL.toggleSeparateCover(); } },
      { label: 'Alternar tema (Creme / Claro / Sépia / Noturno)', hint: 'T', run: function () { NL.cycleTheme(); } },
      { label: 'Girar página +90°', hint: 'R', run: function () { NL.rotatePages(); } },
      { label: 'Ajustar à largura da tela', hint: '', run: function () { NL.toggleFitMode(); } },
      { label: 'Recortar margens brancas', hint: '', run: function () { NL.toggleCropMargins(); } },
      { label: 'Ativar/Desativar régua de leitura', hint: '', run: function () { NL.toggleReadingRuler(); } },
      { label: 'Grifar área (retângulo)', hint: '', run: function () { NL.toggleAreaHighlightMode(); } },
      { label: 'Modo Foco', hint: 'F', run: function () { NL.toggleFocusMode(); } },
      { label: 'Tela Cheia', hint: '', run: function () { NL.toggleFullscreen(); } },
      { label: 'Flashcards & Revisão (SM-2)', hint: '', run: openFlashcardReviewModal },
      { label: 'Roteiro de leitura (Checklist)', hint: '', run: openChecklistModal },
      { label: 'Bloco de notas lateral (Scratchpad)', hint: '', run: toggleScratchpad },
      { label: 'Iniciar / Pausar Pomodoro', hint: '', run: startStopPomodoro },
      { label: 'Ouvir página em voz alta (TTS)', hint: '', run: function () { tts.toggle(); } },
      { label: 'Salvar livro na lista p/ continuar', hint: '', run: openSaveCurrentToListModal },
      { label: 'Exportar lista de livros (.nocturna-lista.json)', hint: '', run: exportReadingList },
      { label: 'Carregar lista de livros', hint: '', run: triggerImportReadingList },
      { label: 'Exportar pacote .nocturna.json (colegas)', hint: '', run: function () { if (NL.collab) NL.collab.exportPackage(); } },
      { label: 'Importar pacote .nocturna.json', hint: '', run: function () { if (NL.collab) NL.collab.triggerImportPackage(); } },
      { label: 'Exportar Markdown (Obsidian/Notion)', hint: '', run: exportMarkdown },
      { label: 'Exportar Guia Imprimível (HTML)', hint: '', run: exportPrintable },
      { label: 'Copiar link de estudo (#doc&p)', hint: '', run: function () { if (NL.collab) NL.collab.copyDeepLinkForPage(state.currentPage); } },
      { label: 'Modo Monitoria / Ocultar notas privadas', hint: 'P', run: function () { if (NL.collab) NL.collab.toggleHidePrivate(); } },
      { label: 'Ponteiro laser virtual', hint: 'L', run: function () { if (NL.collab) NL.collab.toggleLaser(); } },
      { label: 'Salvar PDF offline na biblioteca', hint: '', run: saveCurrentPdfOffline },
      { label: 'Configurações & Backup', hint: '', run: openSettingsModal },
      { label: 'Voltar para Biblioteca / Início', hint: '', run: function () { NL.goToWelcomeHome(); } }
    ];

    NL.openModal({
      title: 'Comandos Rápidos',
      focusSelector: 'input',
      renderBody: function (body, close) {
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'nl-input';
        input.placeholder = 'Digite um comando (ex.: tema, flashcard, colegas, foco)…';

        const list = document.createElement('div');
        list.className = 'cmd-list';

        function draw(filter) {
          const nf = NLMath.normalizeSearchText(filter || '');
          list.innerHTML = '';
          const matched = commands.filter(function (c) {
            return !nf || NLMath.normalizeSearchText(c.label).indexOf(nf) !== -1;
          });
          matched.forEach(function (cmd, idx) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'cmd-item' + (idx === 0 ? ' first' : '');
            const lbl = document.createElement('span');
            lbl.textContent = cmd.label;
            btn.appendChild(lbl);
            if (cmd.hint) {
              const k = document.createElement('kbd');
              k.textContent = cmd.hint;
              btn.appendChild(k);
            }
            btn.addEventListener('click', function () {
              close();
              cmd.run();
            });
            list.appendChild(btn);
          });
          if (!matched.length) {
            list.innerHTML = '<p class="sidebar-empty">Nenhum comando encontrado.</p>';
          }
        }

        input.addEventListener('input', function () { draw(input.value); });
        input.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') {
            const first = list.querySelector('.cmd-item');
            if (first) first.click();
          }
        });

        body.appendChild(input);
        body.appendChild(list);
        draw('');
      }
    });
  }

  if (dom.librarySearch) dom.librarySearch.addEventListener('input', renderLibrary);
  if (dom.libraryFilterStatus) dom.libraryFilterStatus.addEventListener('change', renderLibrary);
  if (dom.pomodoroMini) dom.pomodoroMini.addEventListener('click', startStopPomodoro);

  NL.study = {
    persistStudy: persistStudy,
    addHighlight: addHighlight,
    openAnnotationEditor: openAnnotationEditor,
    renderAnnotationsPanel: renderAnnotationsPanel,
    hasBookmarkOnPage: hasBookmarkOnPage,
    toggleBookmark: toggleBookmark,
    renderBookmarksPanel: renderBookmarksPanel,
    openNewFlashcardModal: openNewFlashcardModal,
    openFlashcardReviewModal: openFlashcardReviewModal,
    openChecklistModal: openChecklistModal,
    syncScratchpadFromState: syncScratchpadFromState,
    toggleScratchpad: toggleScratchpad,
    startStopPomodoro: startStopPomodoro,
    resetPomodoro: resetPomodoro,
    openStudyToolsMenu: openStudyToolsMenu,
    openSettingsModal: openSettingsModal,
    exportMarkdown: exportMarkdown,
    exportPrintable: exportPrintable,
    exportFullBackupFile: exportFullBackupFile,
    triggerRestoreBackup: triggerRestoreBackup,
    renderLibrary: renderLibrary,
    openSaveCurrentToListModal: openSaveCurrentToListModal,
    openAddPlannedBookModal: openAddPlannedBookModal,
    exportReadingList: exportReadingList,
    triggerImportReadingList: triggerImportReadingList,
    importReadingListFile: importReadingListFile,
    openCommandPalette: openCommandPalette
  };
})();
