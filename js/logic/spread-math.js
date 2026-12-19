/* ==========================================================================
   Nocturna Libri - Matemática de spreads, zoom e texto (módulo puro UMD)
   Compatível com navegador (window.NLMath) e Node.js (module.exports)
   ========================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.NLMath = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  function clamp(value, min, max) {
    if (!Number.isFinite(value)) return min;
    return Math.max(min, Math.min(max, value));
  }

  /**
   * Calcula qual par de páginas (esquerda, direita) deve ser exibido.
   * No modo capa isolada (padrão de livro): página 1 fica sozinha à direita,
   * depois (2,3), (4,5)... No modo sem capa isolada (slides/provas): (1,2), (3,4)...
   */
  function getSpread(currentPage, totalPages, isDoublePage, separateCover) {
    const total = Math.max(0, Math.floor(totalPages || 0));
    if (total === 0) return { left: 0, right: 0, primary: 0 };
    const page = clamp(Math.floor(currentPage || 1), 1, total);

    if (!isDoublePage) {
      return { left: 0, right: page, primary: page };
    }

    if (separateCover) {
      if (page === 1) {
        return { left: 0, right: 1, primary: 1 };
      }
      const left = page % 2 === 0 ? page : page - 1;
      const right = left + 1 <= total ? left + 1 : 0;
      return { left, right, primary: left };
    }

    const left = page % 2 === 1 ? page : page - 1;
    const right = left + 1 <= total ? left + 1 : 0;
    return { left, right, primary: left };
  }

  function getNextPage(currentPage, totalPages, isDoublePage, separateCover) {
    const total = Math.max(0, Math.floor(totalPages || 0));
    if (total === 0) return 1;
    const page = clamp(Math.floor(currentPage || 1), 1, total);
    if (!isDoublePage) {
      return Math.min(total, page + 1);
    }
    const spread = getSpread(page, total, true, separateCover);
    if (spread.right > 0 && spread.right < total) {
      return spread.right + 1;
    }
    if (spread.right === 0) {
      return Math.min(total, spread.left);
    }
    return page;
  }

  function getPrevPage(currentPage, totalPages, isDoublePage, separateCover) {
    const total = Math.max(0, Math.floor(totalPages || 0));
    if (total === 0) return 1;
    const page = clamp(Math.floor(currentPage || 1), 1, total);
    if (!isDoublePage) {
      return Math.max(1, page - 1);
    }
    const spread = getSpread(page, total, true, separateCover);
    if (spread.left === 0 || spread.left <= 1) {
      return 1;
    }
    if (separateCover && spread.left === 2) {
      return 1;
    }
    return Math.max(1, spread.left - 2);
  }

  function formatPageCounter(currentPage, totalPages, isDoublePage, separateCover) {
    const total = Math.max(0, Math.floor(totalPages || 0));
    if (total === 0) return 'Sem páginas';
    const spread = getSpread(currentPage, total, isDoublePage, separateCover);
    if (isDoublePage && spread.left >= 1 && spread.right >= 1) {
      return 'Páginas ' + spread.left + '–' + spread.right + ' de ' + total;
    }
    const shown = spread.left >= 1 ? spread.left : spread.right;
    return 'Página ' + shown + ' de ' + total;
  }

  function computeFitDimensions(pageW, pageH, availW, availH, isDoublePage, fitMode) {
    const safeW = Math.max(1, pageW || 595);
    const safeH = Math.max(1, pageH || 842);
    const targetAspect = isDoublePage ? (safeW * 2) / safeH : safeW / safeH;

    if (fitMode === 'width') {
      const renderW = Math.max(120, availW);
      const renderH = renderW / targetAspect;
      return {
        singleWidth: isDoublePage ? renderW / 2 : renderW,
        height: renderH,
        totalWidth: renderW
      };
    }

    let renderH = Math.max(120, availH);
    let renderW = renderH * targetAspect;
    if (renderW > availW) {
      renderW = Math.max(120, availW);
      renderH = renderW / targetAspect;
    }
    return {
      singleWidth: isDoublePage ? renderW / 2 : renderW,
      height: renderH,
      totalWidth: renderW
    };
  }

  function normalizeRotation(deg) {
    const mod = ((Math.round((deg || 0) / 90) * 90) % 360 + 360) % 360;
    return mod;
  }

  function getRotatedDimensions(width, height, rotationDeg) {
    const rot = normalizeRotation(rotationDeg);
    if (rot === 90 || rot === 270) {
      return { width: height, height: width };
    }
    return { width, height };
  }

  function normalizeCopiedText(raw) {
    if (!raw || typeof raw !== 'string') return '';
    return raw
      .replace(/\r\n/g, '\n')
      // Junta palavras hifenizadas na quebra de linha (ex.: "estu-\ndo" -> "estudo")
      .replace(/([A-Za-zÀ-ÖØ-öø-ÿ])-\s*\n\s*([a-zà-öø-ÿ])/g, '$1$2')
      // Normaliza quebras simples preservando parágrafos (duas ou mais quebras)
      .replace(/([^\n])[ \t]*\n[ \t]*(?=[^\n])/g, '$1 ')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  }

  function normalizeSearchText(text) {
    if (!text || typeof text !== 'string') return '';
    return text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function findSearchMatches(pageTexts, query, maxMatches) {
    const limit = maxMatches || 500;
    const rawQuery = (query || '').trim();
    if (!rawQuery) return [];
    const normQuery = normalizeSearchText(rawQuery);
    if (!normQuery) return [];

    const results = [];
    for (let i = 0; i < pageTexts.length; i++) {
      const entry = pageTexts[i];
      const text = (entry && entry.text) || '';
      const pageNum = (entry && entry.page) || (i + 1);
      const normText = normalizeSearchText(text);
      let from = 0;
      let occurrenceOnPage = 0;

      while (from <= normText.length - normQuery.length) {
        const idx = normText.indexOf(normQuery, from);
        if (idx === -1) break;
        const snippetStart = Math.max(0, idx - 38);
        const snippetEnd = Math.min(text.length, idx + rawQuery.length + 52);
        const prefix = snippetStart > 0 ? '…' : '';
        const suffix = snippetEnd < text.length ? '…' : '';
        results.push({
          page: pageNum,
          index: idx,
          length: rawQuery.length,
          occurrence: occurrenceOnPage,
          matchText: text.slice(idx, idx + rawQuery.length),
          before: prefix + text.slice(snippetStart, idx),
          after: text.slice(idx + rawQuery.length, snippetEnd) + suffix
        });
        if (results.length >= limit) return results;
        from = idx + Math.max(1, normQuery.length);
        occurrenceOnPage++;
      }
    }
    return results;
  }

  function generateUuid() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function isSafeExternalUrl(url) {
    if (!url || typeof url !== 'string') return false;
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:';
    } catch (e) {
      return false;
    }
  }

  return {
    clamp: clamp,
    getSpread: getSpread,
    getNextPage: getNextPage,
    getPrevPage: getPrevPage,
    formatPageCounter: formatPageCounter,
    computeFitDimensions: computeFitDimensions,
    normalizeRotation: normalizeRotation,
    getRotatedDimensions: getRotatedDimensions,
    normalizeCopiedText: normalizeCopiedText,
    normalizeSearchText: normalizeSearchText,
    findSearchMatches: findSearchMatches,
    generateUuid: generateUuid,
    isSafeExternalUrl: isSafeExternalUrl
  };
});
