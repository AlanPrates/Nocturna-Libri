/* ==========================================================================
   Nocturna Libri - Colaboração local-first (.nocturna.json & deep links) - UMD
   ========================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.NLCollabLogic = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const SCHEMA_VERSION = 1;
  const MAX_PACKAGE_BYTES = 5 * 1024 * 1024;
  const MAX_ITEMS_PER_COLLECTION = 5000;
  const VALID_COLORS = new Set(['concept', 'formula', 'doubt', 'important', 'quote']);
  const VALID_STATUSES = new Set(['open', 'answered', 'summary', 'exam']);

  function safeStr(val, maxLen) {
    if (typeof val !== 'string') return '';
    return val.slice(0, maxLen || 2000);
  }

  function safeNum(val, fallback) {
    return (typeof val === 'number' && Number.isFinite(val)) ? val : fallback;
  }

  function clamp01(val) {
    return Math.max(0, Math.min(1, safeNum(val, 0)));
  }

  function sanitizeRect(rect) {
    if (!rect || typeof rect !== 'object') return null;
    const x = clamp01(rect.x);
    const y = clamp01(rect.y);
    const w = clamp01(rect.w);
    const h = clamp01(rect.h);
    if (w <= 0 || h <= 0) return null;
    return { x: x, y: y, w: w, h: h };
  }

  function sanitizeHexColor(hex, fallback) {
    if (typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex)) {
      return hex;
    }
    return fallback || '#cfa863';
  }

  function sanitizeReply(raw) {
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string') return null;
    const text = safeStr(raw.text, 2000).trim();
    if (!text && !raw.deleted) return null;
    return {
      id: safeStr(raw.id, 100),
      author: safeStr(raw.author || 'Colega', 80),
      authorColor: sanitizeHexColor(raw.authorColor, '#cfa863'),
      text: text,
      createdAt: safeNum(raw.createdAt, Date.now()),
      updatedAt: safeNum(raw.updatedAt, Date.now()),
      deleted: Boolean(raw.deleted)
    };
  }

  function sanitizeAnnotation(raw) {
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string') return null;
    const page = Math.floor(safeNum(raw.page, 0));
    if (page < 1 || page > 50000) return null;

    const rects = Array.isArray(raw.rects)
      ? raw.rects.map(sanitizeRect).filter(Boolean).slice(0, 60)
      : [];

    const replies = Array.isArray(raw.replies)
      ? raw.replies.map(sanitizeReply).filter(Boolean).slice(0, 200)
      : [];

    return {
      id: safeStr(raw.id, 100),
      page: page,
      kind: raw.kind === 'area' ? 'area' : (raw.kind === 'note' ? 'note' : 'highlight'),
      color: VALID_COLORS.has(raw.color) ? raw.color : 'concept',
      status: VALID_STATUSES.has(raw.status) ? raw.status : '',
      quote: safeStr(raw.quote, 4000),
      prefix: safeStr(raw.prefix, 120),
      suffix: safeStr(raw.suffix, 120),
      note: safeStr(raw.note, 8000),
      rects: rects,
      author: safeStr(raw.author || 'Você', 80),
      authorColor: sanitizeHexColor(raw.authorColor, '#cfa863'),
      isPrivate: Boolean(raw.isPrivate),
      replies: replies,
      createdAt: safeNum(raw.createdAt, Date.now()),
      updatedAt: safeNum(raw.updatedAt, Date.now()),
      deleted: Boolean(raw.deleted)
    };
  }

  function sanitizeBookmark(raw) {
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string') return null;
    const page = Math.floor(safeNum(raw.page, 0));
    if (page < 1 || page > 50000) return null;
    return {
      id: safeStr(raw.id, 100),
      page: page,
      label: safeStr(raw.label, 200),
      author: safeStr(raw.author || 'Você', 80),
      createdAt: safeNum(raw.createdAt, Date.now()),
      updatedAt: safeNum(raw.updatedAt, Date.now()),
      deleted: Boolean(raw.deleted)
    };
  }

  function sanitizeFlashcard(raw) {
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string') return null;
    const front = safeStr(raw.front, 2000).trim();
    const back = safeStr(raw.back, 4000).trim();
    if (!front && !raw.deleted) return null;
    return {
      id: safeStr(raw.id, 100),
      annotationId: raw.annotationId ? safeStr(raw.annotationId, 100) : '',
      page: Math.max(0, Math.floor(safeNum(raw.page, 0))),
      front: front,
      back: back,
      tags: Array.isArray(raw.tags)
        ? raw.tags.map(function (t) { return safeStr(t, 40); }).filter(Boolean).slice(0, 12)
        : [],
      repetitions: Math.max(0, Math.floor(safeNum(raw.repetitions, 0))),
      intervalDays: Math.max(0, Math.floor(safeNum(raw.intervalDays, 0))),
      easeFactor: Math.max(1.3, safeNum(raw.easeFactor, 2.5)),
      dueAt: safeNum(raw.dueAt, 0),
      lastReviewedAt: safeNum(raw.lastReviewedAt, 0),
      author: safeStr(raw.author || 'Você', 80),
      createdAt: safeNum(raw.createdAt, Date.now()),
      updatedAt: safeNum(raw.updatedAt, Date.now()),
      deleted: Boolean(raw.deleted)
    };
  }

  function sanitizeChecklistItem(raw) {
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string') return null;
    const text = safeStr(raw.text, 240).trim();
    if (!text && !raw.deleted) return null;
    return {
      id: safeStr(raw.id, 100),
      text: text,
      pageRange: safeStr(raw.pageRange, 60),
      done: Boolean(raw.done),
      author: safeStr(raw.author || 'Você', 80),
      createdAt: safeNum(raw.createdAt, Date.now()),
      updatedAt: safeNum(raw.updatedAt, Date.now()),
      deleted: Boolean(raw.deleted)
    };
  }

  function createStudyPackage(input) {
    const src = input || {};
    const includePrivate = Boolean(src.includePrivate);
    const rawAnnotations = Array.isArray(src.annotations) ? src.annotations : [];
    const filteredAnnotations = includePrivate
      ? rawAnnotations
      : rawAnnotations.filter(function (a) { return a && !a.isPrivate; });

    return {
      format: 'nocturna-study-package',
      schemaVersion: SCHEMA_VERSION,
      exportedAt: Date.now(),
      author: {
        name: safeStr((src.author && src.author.name) || 'Estudante', 80),
        color: sanitizeHexColor(src.author && src.author.color, '#cfa863')
      },
      document: {
        hash: safeStr((src.document && src.document.hash) || '', 128),
        title: safeStr((src.document && src.document.title) || 'Documento', 240),
        totalPages: Math.max(0, Math.floor(safeNum(src.document && src.document.totalPages, 0)))
      },
      annotations: filteredAnnotations.map(sanitizeAnnotation).filter(Boolean),
      bookmarks: (Array.isArray(src.bookmarks) ? src.bookmarks : []).map(sanitizeBookmark).filter(Boolean),
      flashcards: (Array.isArray(src.flashcards) ? src.flashcards : []).map(sanitizeFlashcard).filter(Boolean),
      checklist: (Array.isArray(src.checklist) ? src.checklist : []).map(sanitizeChecklistItem).filter(Boolean)
    };
  }

  function parseAndValidatePackage(jsonText) {
    if (typeof jsonText !== 'string' || !jsonText.trim()) {
      return { ok: false, error: 'Arquivo vazio.' };
    }
    if (jsonText.length > MAX_PACKAGE_BYTES) {
      return { ok: false, error: 'Pacote excede o limite de 5 MB.' };
    }
    let parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch (e) {
      return { ok: false, error: 'JSON inválido ou corrompido.' };
    }
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Estrutura de pacote inválida.' };
    }
    if (parsed.format !== 'nocturna-study-package') {
      return { ok: false, error: 'Este arquivo não é um pacote .nocturna.json válido.' };
    }
    if (parsed.schemaVersion !== SCHEMA_VERSION) {
      return { ok: false, error: 'Versão de pacote não suportada: ' + String(parsed.schemaVersion) };
    }
    const doc = parsed.document && typeof parsed.document === 'object' ? parsed.document : {};
    const anns = Array.isArray(parsed.annotations) ? parsed.annotations : [];
    const bms = Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [];
    const cards = Array.isArray(parsed.flashcards) ? parsed.flashcards : [];
    const checklist = Array.isArray(parsed.checklist) ? parsed.checklist : [];

    if (anns.length > MAX_ITEMS_PER_COLLECTION || bms.length > MAX_ITEMS_PER_COLLECTION ||
        cards.length > MAX_ITEMS_PER_COLLECTION || checklist.length > MAX_ITEMS_PER_COLLECTION) {
      return { ok: false, error: 'Pacote contém itens demais.' };
    }

    const pkg = {
      format: 'nocturna-study-package',
      schemaVersion: SCHEMA_VERSION,
      exportedAt: safeNum(parsed.exportedAt, Date.now()),
      author: {
        name: safeStr((parsed.author && parsed.author.name) || 'Colega', 80),
        color: sanitizeHexColor(parsed.author && parsed.author.color, '#63b3ed')
      },
      document: {
        hash: safeStr(doc.hash || '', 128),
        title: safeStr(doc.title || 'Documento', 240),
        totalPages: Math.max(0, Math.floor(safeNum(doc.totalPages, 0)))
      },
      annotations: anns.map(sanitizeAnnotation).filter(Boolean),
      bookmarks: bms.map(sanitizeBookmark).filter(Boolean),
      flashcards: cards.map(sanitizeFlashcard).filter(Boolean),
      checklist: checklist.map(sanitizeChecklistItem).filter(Boolean)
    };

    return { ok: true, data: pkg };
  }

  function mergeReplies(localReplies, incomingReplies) {
    const map = new Map();
    const all = (localReplies || []).concat(incomingReplies || []);
    for (let i = 0; i < all.length; i++) {
      const r = all[i];
      if (!r || !r.id) continue;
      const existing = map.get(r.id);
      if (!existing || (r.updatedAt || 0) >= (existing.updatedAt || 0)) {
        map.set(r.id, r);
      }
    }
    return Array.from(map.values()).sort(function (a, b) {
      return (a.createdAt || 0) - (b.createdAt || 0);
    });
  }

  function mergeById(localItems, incomingItems, customMerge) {
    const map = new Map();
    let added = 0;
    let updated = 0;
    const localList = Array.isArray(localItems) ? localItems : [];
    const incList = Array.isArray(incomingItems) ? incomingItems : [];

    for (let i = 0; i < localList.length; i++) {
      const item = localList[i];
      if (item && item.id) {
        map.set(item.id, item);
      }
    }

    for (let i = 0; i < incList.length; i++) {
      const item = incList[i];
      if (!item || !item.id) continue;
      const existing = map.get(item.id);
      if (!existing) {
        map.set(item.id, item);
        added++;
      } else if (customMerge) {
        const merged = customMerge(existing, item);
        if (merged.changed) updated++;
        map.set(item.id, merged.value);
      } else if ((item.updatedAt || 0) > (existing.updatedAt || 0)) {
        map.set(item.id, item);
        updated++;
      }
    }

    return { items: Array.from(map.values()), added: added, updated: updated };
  }

  function mergeStudyData(localState, incomingPkg) {
    const local = localState || {};
    const inc = incomingPkg || {};

    const annResult = mergeById(local.annotations, inc.annotations, function (existing, incoming) {
      const replies = mergeReplies(existing.replies, incoming.replies);
      const repliesChanged = replies.length !== (existing.replies || []).length;
      if ((incoming.updatedAt || 0) > (existing.updatedAt || 0)) {
        return { value: Object.assign({}, incoming, { replies: replies }), changed: true };
      }
      return { value: Object.assign({}, existing, { replies: replies }), changed: repliesChanged };
    });

    const bmResult = mergeById(local.bookmarks, inc.bookmarks);
    const cardResult = mergeById(local.flashcards, inc.flashcards, function (existing, incoming) {
      // Preserva histórico de revisão local do usuário caso já tenha revisado o card
      const localReviewed = existing.lastReviewedAt || 0;
      const incReviewed = incoming.lastReviewedAt || 0;
      if ((incoming.updatedAt || 0) > (existing.updatedAt || 0)) {
        const keepSchedule = localReviewed > incReviewed;
        return {
          changed: true,
          value: keepSchedule
            ? Object.assign({}, incoming, {
              repetitions: existing.repetitions,
              intervalDays: existing.intervalDays,
              easeFactor: existing.easeFactor,
              dueAt: existing.dueAt,
              lastReviewedAt: existing.lastReviewedAt
            })
            : incoming
        };
      }
      return { changed: false, value: existing };
    });
    const checkResult = mergeById(local.checklist, inc.checklist);

    return {
      data: {
        annotations: annResult.items,
        bookmarks: bmResult.items,
        flashcards: cardResult.items,
        checklist: checkResult.items
      },
      stats: {
        annotationsAdded: annResult.added,
        annotationsUpdated: annResult.updated,
        bookmarksAdded: bmResult.added,
        flashcardsAdded: cardResult.added,
        checklistAdded: checkResult.added
      }
    };
  }

  function encodeDeepLink(params) {
    const p = params || {};
    const search = new URLSearchParams();
    if (p.doc) search.set('doc', String(p.doc).slice(0, 16));
    if (p.page) search.set('p', String(Math.max(1, Math.floor(p.page))));
    if (p.tag) search.set('tag', String(p.tag).slice(0, 40));
    if (p.quote) search.set('q', String(p.quote).slice(0, 220));
    return '#' + search.toString();
  }

  function parseDeepLink(hashStr) {
    if (!hashStr || typeof hashStr !== 'string') return null;
    const raw = hashStr.startsWith('#') ? hashStr.slice(1) : hashStr;
    if (!raw || raw.indexOf('=') === -1) return null;
    try {
      const search = new URLSearchParams(raw);
      const pageRaw = parseInt(search.get('p') || '', 10);
      const result = {
        doc: search.get('doc') || '',
        page: Number.isFinite(pageRaw) && pageRaw >= 1 ? pageRaw : 0,
        tag: search.get('tag') || '',
        quote: search.get('q') || ''
      };
      if (!result.doc && !result.page && !result.quote) return null;
      return result;
    } catch (e) {
      return null;
    }
  }

  return {
    SCHEMA_VERSION: SCHEMA_VERSION,
    MAX_PACKAGE_BYTES: MAX_PACKAGE_BYTES,
    createStudyPackage: createStudyPackage,
    parseAndValidatePackage: parseAndValidatePackage,
    mergeStudyData: mergeStudyData,
    encodeDeepLink: encodeDeepLink,
    parseDeepLink: parseDeepLink
  };
});
