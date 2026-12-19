/* ==========================================================================
   Nocturna Libri - Busca full-text no PDF e detecção de PDF escaneado
   ========================================================================== */
(function () {
  'use strict';

  const NL = window.NL;
  const NLMath = window.NLMath;
  const state = NL.state;
  const dom = NL.dom;

  let cachedTexts = [];
  let indexDocGen = -1;
  let indexPromise = null;
  let searchDebounce = null;

  function resetSearchIndex() {
    cachedTexts = [];
    indexDocGen = -1;
    indexPromise = null;
    state.search.query = '';
    state.search.matches = [];
    state.search.activeIndex = -1;
    state.search.indexedPages = 0;
    state.search.isIndexing = false;
    state.isScannedPdf = false;
    if (dom.searchInput) dom.searchInput.value = '';
    if (dom.searchResults) dom.searchResults.innerHTML = '';
    if (dom.searchStatus) dom.searchStatus.textContent = 'Digite um termo para pesquisar no livro.';
    if (dom.scannedBanner) dom.scannedBanner.hidden = true;
  }

  async function detectScannedPdf() {
    if (!state.pdfDoc || state.isDemoBook) return;
    const docGen = state.docGeneration;
    const sampleCount = Math.min(3, state.totalPages);
    let totalChars = 0;
    for (let i = 1; i <= sampleCount; i++) {
      try {
        const page = await state.pdfDoc.getPage(i);
        if (state.docGeneration !== docGen) return;
        if (typeof page.getTextContent !== 'function') return;
        const content = await page.getTextContent();
        const text = (content.items || []).map(function (it) { return it.str || ''; }).join('').trim();
        totalChars += text.length;
      } catch (e) {}
    }
    if (state.docGeneration !== docGen) return;
    state.isScannedPdf = totalChars < 15 && state.totalPages > 0;
    if (dom.scannedBanner) {
      dom.scannedBanner.hidden = !state.isScannedPdf;
    }
  }

  async function ensureIndexBuilt() {
    if (!state.pdfDoc) return [];
    if (indexDocGen === state.docGeneration && cachedTexts.length === state.totalPages) {
      return cachedTexts;
    }
    if (indexPromise && indexDocGen === state.docGeneration) {
      return indexPromise;
    }

    const docGen = state.docGeneration;
    indexDocGen = docGen;
    cachedTexts = [];
    state.search.isIndexing = true;
    state.search.indexedPages = 0;

    indexPromise = (async function () {
      for (let i = 1; i <= state.totalPages; i++) {
        if (!state.pdfDoc || state.docGeneration !== docGen) return [];
        try {
          const page = await state.pdfDoc.getPage(i);
          let text = '';
          if (typeof page.getTextContent === 'function') {
            const content = await page.getTextContent();
            text = (content.items || []).map(function (it) {
              return (it.str || '') + (it.hasEOL ? '\n' : ' ');
            }).join('');
          }
          cachedTexts.push({ page: i, text: text.replace(/[ \t]{2,}/g, ' ').trim() });
        } catch (e) {
          cachedTexts.push({ page: i, text: '' });
        }
        state.search.indexedPages = i;
        if (dom.searchStatus && state.search.isIndexing && i % 10 === 0) {
          dom.searchStatus.textContent = 'Indexando… ' + i + '/' + state.totalPages + ' páginas';
        }
        // Cede controle ao navegador para manter interface responsiva
        if (i % 12 === 0) {
          await new Promise(function (r) { setTimeout(r, 0); });
        }
      }
      state.search.isIndexing = false;
      return cachedTexts;
    })();

    return indexPromise;
  }

  async function runSearch(query) {
    const q = (query || '').trim();
    state.search.query = q;
    state.search.matches = [];
    state.search.activeIndex = -1;

    if (!q) {
      if (dom.searchStatus) dom.searchStatus.textContent = 'Digite um termo para pesquisar no livro.';
      if (dom.searchResults) dom.searchResults.innerHTML = '';
      clearTextLayerHighlights();
      return;
    }

    if (dom.searchStatus) dom.searchStatus.textContent = 'Pesquisando…';
    const docGen = state.docGeneration;
    const pages = await ensureIndexBuilt();
    if (state.docGeneration !== docGen || state.search.query !== q) return;

    const matches = NLMath.findSearchMatches(pages, q, 400);
    state.search.matches = matches;
    state.search.activeIndex = matches.length > 0 ? 0 : -1;

    renderSearchResults();
    refreshVisibleSearchHighlights();

    if (matches.length > 0) {
      goToMatch(0);
    }
  }

  function clearTextLayerHighlights() {
    document.querySelectorAll('.textLayer .nl-search-hit').forEach(function (el) {
      el.classList.remove('nl-search-hit');
    });
  }

  function refreshVisibleSearchHighlights() {
    clearTextLayerHighlights();
    if (!state.search.query || !NL.layers) return;
    document.querySelectorAll('.textLayer').forEach(function (layer) {
      const sheet = layer.closest('.page-sheet, .continuous-page-sheet');
      const p = sheet ? parseInt(sheet.dataset.page || '0', 10) : 0;
      if (p) NL.layers.applySearchHighlightToTextLayer(layer, p, state.search.query);
    });
  }

  function renderSearchResults() {
    if (!dom.searchResults || !dom.searchStatus) return;
    const matches = state.search.matches;
    dom.searchResults.innerHTML = '';

    if (!matches.length) {
      dom.searchStatus.textContent = state.isScannedPdf
        ? 'Nenhum texto encontrado (este PDF parece escaneado).'
        : 'Nenhuma ocorrência encontrada.';
      return;
    }

    dom.searchStatus.textContent = (state.search.activeIndex + 1) + ' de ' + matches.length + ' ocorrências';
    const frag = document.createDocumentFragment();
    matches.forEach(function (m, idx) {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'search-result-item' + (idx === state.search.activeIndex ? ' active' : '');
      item.dataset.idx = String(idx);

      const pageTag = document.createElement('span');
      pageTag.className = 'search-result-page';
      pageTag.textContent = 'Pág. ' + m.page;

      const snippet = document.createElement('span');
      snippet.className = 'search-result-snippet';
      snippet.appendChild(document.createTextNode(m.before));
      const mark = document.createElement('mark');
      mark.textContent = m.matchText;
      snippet.appendChild(mark);
      snippet.appendChild(document.createTextNode(m.after));

      item.appendChild(pageTag);
      item.appendChild(snippet);
      item.addEventListener('click', function () {
        goToMatch(idx);
      });
      frag.appendChild(item);
    });
    dom.searchResults.appendChild(frag);
  }

  function goToMatch(index) {
    const matches = state.search.matches;
    if (!matches.length) return;
    const nextIdx = ((index % matches.length) + matches.length) % matches.length;
    state.search.activeIndex = nextIdx;
    const match = matches[nextIdx];

    if (dom.searchStatus) {
      dom.searchStatus.textContent = (nextIdx + 1) + ' de ' + matches.length + ' ocorrências';
    }
    if (dom.searchResults) {
      dom.searchResults.querySelectorAll('.search-result-item.active').forEach(function (el) {
        el.classList.remove('active');
      });
      const activeEl = dom.searchResults.querySelector('[data-idx="' + nextIdx + '"]');
      if (activeEl) {
        activeEl.classList.add('active');
        activeEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    }

    NL.goToPage(match.page);
    setTimeout(refreshVisibleSearchHighlights, 120);
  }

  async function getPageText(pageNum) {
    if (!state.pdfDoc || pageNum < 1 || pageNum > state.totalPages) return '';
    if (cachedTexts[pageNum - 1] && cachedTexts[pageNum - 1].page === pageNum) {
      return cachedTexts[pageNum - 1].text;
    }
    try {
      const page = await state.pdfDoc.getPage(pageNum);
      if (typeof page.getTextContent !== 'function') return '';
      const content = await page.getTextContent();
      return (content.items || []).map(function (it) {
        return (it.str || '') + (it.hasEOL ? '\n' : ' ');
      }).join(' ').replace(/\s{2,}/g, ' ').trim();
    } catch (e) {
      return '';
    }
  }

  if (dom.searchInput) {
    dom.searchInput.addEventListener('input', function () {
      const val = dom.searchInput.value;
      if (searchDebounce) clearTimeout(searchDebounce);
      searchDebounce = setTimeout(function () {
        runSearch(val);
      }, 240);
    });
    dom.searchInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (state.search.matches.length && dom.searchInput.value.trim() === state.search.query) {
          goToMatch(state.search.activeIndex + (e.shiftKey ? -1 : 1));
        } else {
          if (searchDebounce) clearTimeout(searchDebounce);
          runSearch(dom.searchInput.value);
        }
      }
    });
  }
  if (dom.searchPrev) {
    dom.searchPrev.addEventListener('click', function () {
      goToMatch(state.search.activeIndex - 1);
    });
  }
  if (dom.searchNext) {
    dom.searchNext.addEventListener('click', function () {
      goToMatch(state.search.activeIndex + 1);
    });
  }

  NL.search = {
    resetSearchIndex: resetSearchIndex,
    detectScannedPdf: detectScannedPdf,
    runSearch: runSearch,
    goToMatch: goToMatch,
    getPageText: getPageText,
    refreshVisibleSearchHighlights: refreshVisibleSearchHighlights
  };
})();
