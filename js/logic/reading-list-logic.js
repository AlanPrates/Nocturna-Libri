/* ==========================================================================
   Nocturna Libri - Lista de Livros (exportar, validar e mesclar) - UMD
   ========================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.NLReadingList = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const FORMAT = 'nocturna-reading-list';
  const SCHEMA_VERSION = 1;
  const MAX_BYTES = 2 * 1024 * 1024;
  const MAX_BOOKS = 2000;
  const VALID_STATUSES = new Set(['reading', 'later', 'review', 'done']);

  const STATUS_LABELS = {
    reading: 'Lendo',
    later: 'Ler depois',
    review: 'Para revisar',
    done: 'Concluído'
  };

  function safeStr(v, max) {
    if (typeof v !== 'string') return '';
    return v.slice(0, max || 240);
  }

  function safeInt(v, fallback, min, max) {
    if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
    const n = Math.floor(v);
    if (min !== undefined && n < min) return min;
    if (max !== undefined && n > max) return max;
    return n;
  }

  function sanitizeBookEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const hash = safeStr(raw.hash, 128).trim();
    const title = safeStr(raw.title, 240).trim();
    if (!hash || !title) return null;

    const tags = Array.isArray(raw.tags)
      ? raw.tags.map(function (t) { return safeStr(t, 40).trim(); }).filter(Boolean).slice(0, 12)
      : [];

    const totalPages = safeInt(raw.totalPages, 0, 0, 50000);
    const lastPage = safeInt(raw.lastPage, 1, 1, totalPages > 0 ? totalPages : 50000);
    const status = VALID_STATUSES.has(raw.status) ? raw.status : 'reading';

    const prefs = (raw.prefs && typeof raw.prefs === 'object')
      ? {
        page: lastPage,
        zoom: typeof raw.prefs.zoom === 'number' && Number.isFinite(raw.prefs.zoom)
          ? Math.max(0.5, Math.min(3.0, raw.prefs.zoom))
          : 1.0,
        focus: Boolean(raw.prefs.focus),
        rotation: safeInt(raw.prefs.rotation, 0, 0, 270),
        viewMode: ['double', 'single', 'continuous'].indexOf(raw.prefs.viewMode) !== -1
          ? raw.prefs.viewMode
          : 'double',
        separateCover: typeof raw.prefs.separateCover === 'boolean' ? raw.prefs.separateCover : true,
        fitMode: raw.prefs.fitMode === 'width' ? 'width' : 'page',
        cropMargins: Boolean(raw.prefs.cropMargins)
      }
      : { page: lastPage, zoom: 1.0 };

    return {
      hash: hash,
      title: title,
      author: safeStr(raw.author, 140).trim(),
      notes: safeStr(raw.notes, 1000).trim(),
      tags: tags,
      status: status,
      lastPage: lastPage,
      totalPages: totalPages,
      fileSize: safeInt(raw.fileSize, 0, 0, 2000000000),
      readingSeconds: safeInt(raw.readingSeconds, 0, 0, 100000000),
      isPlanned: Boolean(raw.isPlanned),
      prefs: prefs,
      createdAt: safeInt(raw.createdAt, Date.now(), 0),
      lastReadAt: safeInt(raw.lastReadAt, Date.now(), 0),
      updatedAt: safeInt(raw.updatedAt, Date.now(), 0)
    };
  }

  function createReadingListPackage(books, listName) {
    const cleanBooks = (Array.isArray(books) ? books : [])
      .map(sanitizeBookEntry)
      .filter(Boolean)
      .slice(0, MAX_BOOKS);

    return {
      format: FORMAT,
      schemaVersion: SCHEMA_VERSION,
      name: safeStr(listName || 'Minha Lista de Leitura', 120),
      exportedAt: Date.now(),
      books: cleanBooks
    };
  }

  function parseAndValidateReadingList(jsonText) {
    if (typeof jsonText !== 'string' || !jsonText.trim()) {
      return { ok: false, error: 'Arquivo vazio.' };
    }
    if (jsonText.length > MAX_BYTES) {
      return { ok: false, error: 'Lista excede o limite de 2 MB.' };
    }
    let parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch (e) {
      return { ok: false, error: 'JSON inválido ou corrompido.' };
    }
    if (!parsed || typeof parsed !== 'object' || parsed.format !== FORMAT) {
      return { ok: false, error: 'Este arquivo não é uma lista .nocturna-lista.json válida.' };
    }
    if (parsed.schemaVersion !== SCHEMA_VERSION) {
      return { ok: false, error: 'Versão de lista não suportada: ' + String(parsed.schemaVersion) };
    }
    if (!Array.isArray(parsed.books)) {
      return { ok: false, error: 'Campo "books" ausente na lista.' };
    }
    if (parsed.books.length > MAX_BOOKS) {
      return { ok: false, error: 'A lista contém livros demais.' };
    }
    return {
      ok: true,
      data: {
        format: FORMAT,
        schemaVersion: SCHEMA_VERSION,
        name: safeStr(parsed.name || 'Lista de Leitura', 120),
        exportedAt: safeInt(parsed.exportedAt, Date.now(), 0),
        books: parsed.books.map(sanitizeBookEntry).filter(Boolean)
      }
    };
  }

  function mergeReadingLists(localBooks, incomingBooks) {
    const map = new Map();
    let added = 0;
    let updated = 0;

    (Array.isArray(localBooks) ? localBooks : []).forEach(function (b) {
      if (b && b.hash) map.set(b.hash, Object.assign({}, b));
    });

    (Array.isArray(incomingBooks) ? incomingBooks : []).forEach(function (inc) {
      if (!inc || !inc.hash) return;
      const existing = map.get(inc.hash);
      if (!existing) {
        map.set(inc.hash, Object.assign({}, inc));
        added++;
        return;
      }

      const existingTime = existing.updatedAt || existing.lastReadAt || 0;
      const incTime = inc.updatedAt || inc.lastReadAt || 0;
      const mergedTags = Array.from(new Set((existing.tags || []).concat(inc.tags || []))).slice(0, 12);

      if (incTime > existingTime) {
        map.set(inc.hash, Object.assign({}, existing, inc, {
          coverDataUrl: existing.coverDataUrl || inc.coverDataUrl || '',
          tags: mergedTags,
          lastPage: Math.max(existing.lastPage || 1, inc.lastPage || 1),
          totalPages: inc.totalPages || existing.totalPages || 0
        }));
        updated++;
      } else {
        const furtherPage = Math.max(existing.lastPage || 1, inc.lastPage || 1);
        const changed = furtherPage > (existing.lastPage || 1) || mergedTags.length !== (existing.tags || []).length;
        if (changed) {
          map.set(inc.hash, Object.assign({}, existing, {
            tags: mergedTags,
            lastPage: furtherPage,
            totalPages: existing.totalPages || inc.totalPages || 0
          }));
          updated++;
        }
      }
    });

    const books = Array.from(map.values()).sort(function (a, b) {
      return (b.lastReadAt || b.updatedAt || 0) - (a.lastReadAt || a.updatedAt || 0);
    });

    return { books: books, added: added, updated: updated };
  }

  return {
    FORMAT: FORMAT,
    SCHEMA_VERSION: SCHEMA_VERSION,
    VALID_STATUSES: Array.from(VALID_STATUSES),
    STATUS_LABELS: STATUS_LABELS,
    sanitizeBookEntry: sanitizeBookEntry,
    createReadingListPackage: createReadingListPackage,
    parseAndValidateReadingList: parseAndValidateReadingList,
    mergeReadingLists: mergeReadingLists
  };
});
