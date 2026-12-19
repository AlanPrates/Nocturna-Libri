/* ==========================================================================
   Nocturna Libri - Camadas sobre o PDF (texto, links seguros, grifos e área)
   ========================================================================== */
(function () {
  'use strict';

  const NL = window.NL;
  const NLMath = window.NLMath;
  const NLStudyLogic = window.NLStudyLogic;
  const state = NL.state;
  const dom = NL.dom;

  const activeTextTasks = new WeakMap();

  function setLayerBox(layer, w, h, scale) {
    if (!layer) return;
    layer.style.width = w + 'px';
    layer.style.height = h + 'px';
    layer.style.setProperty('--scale-factor', String(scale || 1));
  }

  async function renderTextLayerForPage(pageNum, page, cssViewport, cssW, cssH, textLayer) {
    if (!textLayer) return;
    const prev = activeTextTasks.get(textLayer);
    if (prev && typeof prev.cancel === 'function') {
      try { prev.cancel(); } catch (e) {}
    }
    textLayer.innerHTML = '';
    setLayerBox(textLayer, cssW, cssH, cssViewport.scale);

    if (typeof pdfjsLib === 'undefined' || typeof pdfjsLib.renderTextLayer !== 'function') {
      return;
    }
    if (typeof page.getTextContent !== 'function') {
      return;
    }

    try {
      const textContent = await page.getTextContent();
      const task = pdfjsLib.renderTextLayer({
        textContentSource: textContent,
        container: textLayer,
        viewport: cssViewport,
        textDivs: []
      });
      activeTextTasks.set(textLayer, task);
      if (task && task.promise) {
        await task.promise;
      }
      // Destaca ocorrências de busca ativa dentro do textLayer
      if (state.search.query && state.search.matches.length > 0) {
        applySearchHighlightToTextLayer(textLayer, pageNum, state.search.query);
      }
    } catch (err) {
      if (err && err.name === 'RenderingCancelledException') return;
    }
  }

  function applySearchHighlightToTextLayer(textLayer, pageNum, query) {
    if (!textLayer || !query) return;
    const normQuery = NLMath.normalizeSearchText(query.trim());
    if (!normQuery) return;

    const spans = textLayer.querySelectorAll('span');
    spans.forEach(function (span) {
      const txt = span.textContent || '';
      if (!txt) return;
      if (NLMath.normalizeSearchText(txt).indexOf(normQuery) !== -1) {
        span.classList.add('nl-search-hit');
      } else {
        span.classList.remove('nl-search-hit');
      }
    });
  }

  async function renderLinksForPage(page, cssViewport, cssW, cssH, linkLayer) {
    if (!linkLayer) return;
    linkLayer.innerHTML = '';
    setLayerBox(linkLayer, cssW, cssH, cssViewport.scale);

    if (typeof page.getAnnotations !== 'function') return;

    try {
      const annotations = await page.getAnnotations({ intent: 'display' });
      const frag = document.createDocumentFragment();

      for (let i = 0; i < annotations.length; i++) {
        const annot = annotations[i];
        if (!annot || annot.subtype !== 'Link' || !Array.isArray(annot.rect)) continue;

        const rect = cssViewport.convertToViewportRectangle(annot.rect);
        const x = Math.min(rect[0], rect[2]);
        const y = Math.min(rect[1], rect[3]);
        const w = Math.abs(rect[2] - rect[0]);
        const h = Math.abs(rect[3] - rect[1]);
        if (w <= 2 || h <= 2) continue;

        const a = document.createElement('a');
        a.className = 'pdf-link-overlay';
        a.style.left = x + 'px';
        a.style.top = y + 'px';
        a.style.width = w + 'px';
        a.style.height = h + 'px';

        if (annot.url) {
          if (!NLMath.isSafeExternalUrl(annot.url)) continue;
          a.href = annot.url;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.title = annot.url;
          a.setAttribute('aria-label', 'Link externo: ' + annot.url);
        } else if (annot.dest) {
          a.href = '#';
          a.title = 'Ir para seção interna';
          a.setAttribute('aria-label', 'Ir para referência interna do documento');
          a.addEventListener('click', function (ev) {
            ev.preventDefault();
            ev.stopPropagation();
            navigateToDestination(annot.dest);
          });
        } else {
          continue;
        }

        frag.appendChild(a);
      }

      linkLayer.appendChild(frag);
    } catch (e) {}
  }

  async function navigateToDestination(dest) {
    if (!state.pdfDoc || !dest) return;
    try {
      const explicitDest = typeof dest === 'string'
        ? await state.pdfDoc.getDestination(dest)
        : dest;
      if (!Array.isArray(explicitDest) || !explicitDest[0]) return;
      const pageIndex = await state.pdfDoc.getPageIndex(explicitDest[0]);
      if (Number.isFinite(pageIndex)) {
        NL.goToPage(pageIndex + 1);
      }
    } catch (e) {
      NL.showToast('Não foi possível navegar para este link interno.', 'error');
    }
  }

  function shouldShowAnnotation(ann) {
    if (!ann || ann.deleted) return false;
    if (state.hidePrivateNotes && ann.isPrivate) return false;
    if (state.activeAuthorFilter !== 'all' && ann.author !== state.activeAuthorFilter) return false;
    if (state.activeColorFilter !== 'all' && ann.color !== state.activeColorFilter) return false;
    if (state.activeStatusFilter !== 'all') {
      if (state.activeStatusFilter === 'any-status' && !ann.status) return false;
      if (state.activeStatusFilter !== 'any-status' && ann.status !== state.activeStatusFilter) return false;
    }
    return true;
  }

  function refreshHighlightsForPage(pageNum, hlLayer) {
    if (!hlLayer) return;
    hlLayer.innerHTML = '';
    const annotations = (state.study && state.study.annotations) || [];
    const pageAnns = annotations.filter(function (a) {
      return a.page === pageNum && shouldShowAnnotation(a);
    });
    if (!pageAnns.length) return;

    const frag = document.createDocumentFragment();
    pageAnns.forEach(function (ann) {
      const colorInfo = NLStudyLogic.HIGHLIGHT_COLORS[ann.color] || NLStudyLogic.HIGHLIGHT_COLORS.concept;
      if (Array.isArray(ann.rects) && ann.rects.length > 0) {
        ann.rects.forEach(function (r, idx) {
          const box = document.createElement('div');
          box.className = 'nl-highlight-rect' + (ann.kind === 'area' ? ' is-area' : '');
          box.style.left = (r.x * 100) + '%';
          box.style.top = (r.y * 100) + '%';
          box.style.width = (r.w * 100) + '%';
          box.style.height = (r.h * 100) + '%';
          box.style.backgroundColor = colorInfo.bg;
          box.style.borderColor = colorInfo.hex;
          box.dataset.annId = ann.id;
          box.title = (ann.author ? ann.author + ': ' : '') + (ann.note || ann.quote || colorInfo.label);
          if (idx === 0 && (ann.note || (ann.replies && ann.replies.length))) {
            const dot = document.createElement('span');
            dot.className = 'nl-hl-badge';
            dot.style.backgroundColor = ann.authorColor || colorInfo.hex;
            box.appendChild(dot);
          }
          box.addEventListener('click', function (e) {
            e.stopPropagation();
            if (NL.study && NL.study.openAnnotationEditor) {
              NL.study.openAnnotationEditor(ann.id);
            }
          });
          frag.appendChild(box);
        });
      }
    });

    hlLayer.appendChild(frag);
  }

  async function renderOverlaysForSlot(pageNum, renderInfo, textLayer, linkLayer, hlLayer) {
    if (!renderInfo) return;
    const cssW = renderInfo.cssWidth;
    const cssH = renderInfo.cssHeight;
    const wrap = hlLayer && hlLayer.parentElement;
    if (wrap) {
      wrap.style.width = cssW + 'px';
      wrap.style.height = cssH + 'px';
    }
    setLayerBox(hlLayer, cssW, cssH, renderInfo.cssViewport.scale);
    refreshHighlightsForPage(pageNum, hlLayer);

    await Promise.all([
      renderTextLayerForPage(pageNum, renderInfo.page, renderInfo.cssViewport, cssW, cssH, textLayer),
      renderLinksForPage(renderInfo.page, renderInfo.cssViewport, cssW, cssH, linkLayer)
    ]);
  }

  // -------------------- Seleção de texto -> Popover --------------------
  let lastSelectionData = null;

  function hideSelectionPopover() {
    if (dom.selectionPopover) {
      dom.selectionPopover.classList.remove('active');
    }
    lastSelectionData = null;
  }

  function captureTextSelection() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) {
      hideSelectionPopover();
      return;
    }
    const rawText = sel.toString();
    const text = NLMath.normalizeCopiedText(rawText);
    if (!text) {
      hideSelectionPopover();
      return;
    }

    const range = sel.getRangeAt(0);
    const anchorEl = range.commonAncestorContainer.nodeType === 1
      ? range.commonAncestorContainer
      : range.commonAncestorContainer.parentElement;
    if (!anchorEl) return;

    const textLayer = anchorEl.closest('.textLayer');
    if (!textLayer) return;

    const wrap = textLayer.parentElement;
    const sheet = textLayer.closest('.page-sheet, .continuous-page-sheet');
    if (!wrap || !sheet) return;
    const pageNum = parseInt(sheet.dataset.page || String(state.currentPage), 10);
    const wrapRect = wrap.getBoundingClientRect();
    if (wrapRect.width <= 0 || wrapRect.height <= 0) return;

    const clientRects = Array.from(range.getClientRects());
    const rects = [];
    for (let i = 0; i < clientRects.length; i++) {
      const r = clientRects[i];
      if (r.width < 2 || r.height < 2) continue;
      const x = NLMath.clamp((r.left - wrapRect.left) / wrapRect.width, 0, 1);
      const y = NLMath.clamp((r.top - wrapRect.top) / wrapRect.height, 0, 1);
      const w = NLMath.clamp(r.width / wrapRect.width, 0, 1 - x);
      const h = NLMath.clamp(r.height / wrapRect.height, 0, 1 - y);
      if (w > 0 && h > 0) rects.push({ x: x, y: y, w: w, h: h });
    }

    lastSelectionData = {
      page: pageNum,
      quote: text,
      rects: rects
    };

    const bounds = range.getBoundingClientRect();
    const pop = dom.selectionPopover;
    if (!pop) return;
    pop.classList.add('active');
    if (window.innerWidth > 640) {
      const popW = pop.offsetWidth || 280;
      const left = NLMath.clamp(bounds.left + bounds.width / 2 - popW / 2, 12, window.innerWidth - popW - 12);
      const top = Math.max(12, bounds.top - 52);
      pop.style.left = left + 'px';
      pop.style.top = top + 'px';
    } else {
      pop.style.removeProperty('left');
      pop.style.removeProperty('top');
    }
  }

  function setupSelectionPopover() {
    document.addEventListener('mouseup', function () {
      setTimeout(captureTextSelection, 15);
    });
    document.addEventListener('touchend', function () {
      setTimeout(captureTextSelection, 120);
    });

    if (!dom.selectionPopover) return;
    dom.selectionPopover.addEventListener('mousedown', function (e) {
      e.preventDefault(); // Preserva a seleção enquanto clica no popover
    });
    dom.selectionPopover.addEventListener('click', async function (e) {
      const btn = e.target.closest('button');
      if (!btn || !lastSelectionData) return;
      const action = btn.dataset.action;
      const data = lastSelectionData;

      if (action === 'hl') {
        const color = btn.dataset.color || 'concept';
        if (NL.study) {
          await NL.study.addHighlight({
            page: data.page,
            kind: 'highlight',
            color: color,
            quote: data.quote,
            rects: data.rects
          });
        }
        window.getSelection().removeAllRanges();
        hideSelectionPopover();
      } else if (action === 'note') {
        if (NL.study) {
          const ann = await NL.study.addHighlight({
            page: data.page,
            kind: 'highlight',
            color: 'concept',
            quote: data.quote,
            rects: data.rects
          });
          NL.study.openAnnotationEditor(ann.id);
        }
        window.getSelection().removeAllRanges();
        hideSelectionPopover();
      } else if (action === 'card') {
        if (NL.study) {
          NL.study.openNewFlashcardModal(data.quote, data.page);
        }
        window.getSelection().removeAllRanges();
        hideSelectionPopover();
      } else if (action === 'cite') {
        const style = state.settings.citationStyle || 'default';
        const formatted = NLStudyLogic.formatCitation(data.quote, state.currentTitle, data.page, style);
        const ok = await NL.copyToClipboard(formatted);
        NL.showToast(ok ? 'Citação copiada com referência!' : 'Não foi possível copiar.', ok ? 'success' : 'error');
        hideSelectionPopover();
      } else if (action === 'link') {
        if (NL.collab && NL.collab.copyDeepLinkForPage) {
          NL.collab.copyDeepLinkForPage(data.page, data.quote);
        }
        hideSelectionPopover();
      }
    });
  }

  // -------------------- Grifo de área (retângulo p/ fórmulas e scans) --------------------
  let areaDrag = null;
  function setupAreaHighlightDrawing() {
    dom.bookStage.addEventListener('pointerdown', function (e) {
      if (!state.isAreaHighlightMode || e.button !== 0) return;
      const wrap = e.target.closest('.page-content-wrap');
      const sheet = e.target.closest('.page-sheet, .continuous-page-sheet');
      if (!wrap || !sheet || sheet.classList.contains('empty-cover')) return;

      e.preventDefault();
      e.stopPropagation();
      const wrapRect = wrap.getBoundingClientRect();
      const startX = NLMath.clamp((e.clientX - wrapRect.left) / wrapRect.width, 0, 1);
      const startY = NLMath.clamp((e.clientY - wrapRect.top) / wrapRect.height, 0, 1);
      const hlLayer = wrap.querySelector('.highlight-layer');
      if (!hlLayer) return;

      const ghost = document.createElement('div');
      ghost.className = 'nl-area-draft';
      hlLayer.appendChild(ghost);

      areaDrag = {
        page: parseInt(sheet.dataset.page || String(state.currentPage), 10),
        wrapRect: wrapRect,
        startX: startX,
        startY: startY,
        curX: startX,
        curY: startY,
        ghost: ghost
      };
    });

    window.addEventListener('pointermove', function (e) {
      if (!areaDrag) return;
      const wr = areaDrag.wrapRect;
      areaDrag.curX = NLMath.clamp((e.clientX - wr.left) / wr.width, 0, 1);
      areaDrag.curY = NLMath.clamp((e.clientY - wr.top) / wr.height, 0, 1);
      const x = Math.min(areaDrag.startX, areaDrag.curX);
      const y = Math.min(areaDrag.startY, areaDrag.curY);
      const w = Math.abs(areaDrag.curX - areaDrag.startX);
      const h = Math.abs(areaDrag.curY - areaDrag.startY);
      areaDrag.ghost.style.left = (x * 100) + '%';
      areaDrag.ghost.style.top = (y * 100) + '%';
      areaDrag.ghost.style.width = (w * 100) + '%';
      areaDrag.ghost.style.height = (h * 100) + '%';
    });

    window.addEventListener('pointerup', async function () {
      if (!areaDrag) return;
      const d = areaDrag;
      areaDrag = null;
      if (d.ghost && d.ghost.parentElement) d.ghost.parentElement.removeChild(d.ghost);

      const x = Math.min(d.startX, d.curX);
      const y = Math.min(d.startY, d.curY);
      const w = Math.abs(d.curX - d.startX);
      const h = Math.abs(d.curY - d.startY);
      if (w < 0.02 || h < 0.02) return;

      if (NL.study) {
        const ann = await NL.study.addHighlight({
          page: d.page,
          kind: 'area',
          color: 'formula',
          quote: '',
          rects: [{ x: x, y: y, w: w, h: h }]
        });
        NL.study.openAnnotationEditor(ann.id);
      }
      state.isAreaHighlightMode = false;
      document.body.classList.remove('area-highlight-mode');
      if (dom.btnAreaHighlight) {
        dom.btnAreaHighlight.classList.remove('is-active');
        dom.btnAreaHighlight.setAttribute('aria-pressed', 'false');
      }
    });
  }

  setupSelectionPopover();
  setupAreaHighlightDrawing();

  NL.layers = {
    renderOverlaysForSlot: renderOverlaysForSlot,
    refreshHighlightsForPage: refreshHighlightsForPage,
    applySearchHighlightToTextLayer: applySearchHighlightToTextLayer,
    navigateToDestination: navigateToDestination,
    hideSelectionPopover: hideSelectionPopover,
    shouldShowAnnotation: shouldShowAnnotation
  };
})();
