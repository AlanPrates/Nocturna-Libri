/* ==========================================================================
   Nocturna Libri - Armazenamento local (IndexedDB + migração localStorage)
   ========================================================================== */
(function () {
  'use strict';

  const DB_NAME = 'nocturna_libri_db';
  const DB_VERSION = 1;
  const STORES = {
    BOOKS: 'books',
    STUDY: 'study',
    FILES: 'files',
    META: 'meta'
  };

  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    if (typeof indexedDB === 'undefined') {
      return Promise.resolve(null);
    }
    dbPromise = new Promise(function (resolve) {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = function (e) {
          const db = e.target.result;
          if (!db.objectStoreNames.contains(STORES.BOOKS)) {
            db.createObjectStore(STORES.BOOKS, { keyPath: 'hash' });
          }
          if (!db.objectStoreNames.contains(STORES.STUDY)) {
            db.createObjectStore(STORES.STUDY, { keyPath: 'hash' });
          }
          if (!db.objectStoreNames.contains(STORES.FILES)) {
            db.createObjectStore(STORES.FILES, { keyPath: 'hash' });
          }
          if (!db.objectStoreNames.contains(STORES.META)) {
            db.createObjectStore(STORES.META, { keyPath: 'key' });
          }
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { resolve(null); };
        req.onblocked = function () { resolve(null); };
      } catch (e) {
        resolve(null);
      }
    });
    return dbPromise;
  }

  function idbGet(storeName, key) {
    return openDb().then(function (db) {
      if (!db) return null;
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(storeName, 'readonly');
          const req = tx.objectStore(storeName).get(key);
          req.onsuccess = function () { resolve(req.result || null); };
          req.onerror = function () { resolve(null); };
        } catch (e) {
          resolve(null);
        }
      });
    });
  }

  function idbPut(storeName, value) {
    return openDb().then(function (db) {
      if (!db) return false;
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(storeName, 'readwrite');
          tx.objectStore(storeName).put(value);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
        } catch (e) {
          resolve(false);
        }
      });
    });
  }

  function idbDelete(storeName, key) {
    return openDb().then(function (db) {
      if (!db) return false;
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(storeName, 'readwrite');
          tx.objectStore(storeName).delete(key);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
        } catch (e) {
          resolve(false);
        }
      });
    });
  }

  function idbGetAll(storeName) {
    return openDb().then(function (db) {
      if (!db) return [];
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(storeName, 'readonly');
          const req = tx.objectStore(storeName).getAll();
          req.onsuccess = function () { resolve(req.result || []); };
          req.onerror = function () { resolve([]); };
        } catch (e) {
          resolve([]);
        }
      });
    });
  }

  function emptyStudyRecord(hash) {
    return {
      hash: hash,
      annotations: [],
      bookmarks: [],
      flashcards: [],
      checklist: [],
      scratchpad: '',
      updatedAt: Date.now()
    };
  }

  const DEFAULT_SETTINGS = {
    theme: 'cream',          // cream | light | sepia | night | contrast
    viewMode: 'double',      // double | single | continuous
    separateCover: true,
    fitMode: 'page',         // page | width
    cropMargins: false,
    readingRuler: false,
    citationStyle: 'default', // default | abnt
    authorName: 'Você',
    authorColor: '#cfa863',
    dailyGoalPages: 20,
    pomodoroFocusMin: 25,
    pomodoroBreakMin: 5,
    autoSavePdfOffline: true,
    autoSaveDefaultV2: true,
    hidePrivateNotes: false,
    ttsRate: 1.0
  };

  function migrateSettings(rawValue) {
    const merged = Object.assign({}, DEFAULT_SETTINGS, rawValue || {});
    // Migração única: versões antigas gravavam autoSavePdfOffline=false por padrão,
    // obrigando o usuário a re-selecionar o PDF toda vez ao voltar para a lista.
    if (!rawValue || !rawValue.autoSaveDefaultV2) {
      merged.autoSavePdfOffline = true;
      merged.autoSaveDefaultV2 = true;
    }
    return merged;
  }

  async function getSettings() {
    const rec = await idbGet(STORES.META, 'settings');
    if (rec && rec.value) {
      return migrateSettings(rec.value);
    }
    try {
      const raw = localStorage.getItem('nocturna_settings');
      if (raw) {
        return migrateSettings(JSON.parse(raw));
      }
    } catch (e) {}
    return Object.assign({}, DEFAULT_SETTINGS);
  }

  async function saveSettings(partial) {
    const current = await getSettings();
    const merged = Object.assign({}, current, partial || {}, { autoSaveDefaultV2: true });
    try {
      localStorage.setItem('nocturna_settings', JSON.stringify(merged));
    } catch (e) {}
    await idbPut(STORES.META, { key: 'settings', value: merged });
    return merged;
  }

  async function getStats() {
    const rec = await idbGet(STORES.META, 'stats');
    const base = { days: {}, totalReadingSeconds: 0, streak: 0 };
    if (rec && rec.value) return Object.assign(base, rec.value);
    return base;
  }

  async function saveStats(stats) {
    await idbPut(STORES.META, { key: 'stats', value: stats });
  }

  async function getBook(hash) {
    if (!hash) return null;
    return await idbGet(STORES.BOOKS, hash);
  }

  async function saveBook(book) {
    if (!book || !book.hash) return false;
    return await idbPut(STORES.BOOKS, book);
  }

  async function listBooks() {
    const books = await idbGetAll(STORES.BOOKS);
    return books.sort(function (a, b) {
      return (b.lastReadAt || 0) - (a.lastReadAt || 0);
    });
  }

  async function deleteBook(hash) {
    await idbDelete(STORES.BOOKS, hash);
    await idbDelete(STORES.FILES, hash);
    await idbDelete(STORES.STUDY, hash);
  }

  async function getStudyData(hash) {
    if (!hash) return emptyStudyRecord('');
    const rec = await idbGet(STORES.STUDY, hash);
    if (!rec) return emptyStudyRecord(hash);
    return Object.assign(emptyStudyRecord(hash), rec);
  }

  async function saveStudyData(record) {
    if (!record || !record.hash) return false;
    record.updatedAt = Date.now();
    return await idbPut(STORES.STUDY, record);
  }

  async function saveCachedPdf(hash, fileName, arrayBuffer) {
    if (!hash || !arrayBuffer) return false;
    const copy = arrayBuffer.slice(0);
    return await idbPut(STORES.FILES, {
      hash: hash,
      fileName: fileName || 'document.pdf',
      size: copy.byteLength,
      savedAt: Date.now(),
      buffer: copy
    });
  }

  async function getCachedPdf(hash) {
    if (!hash) return null;
    return await idbGet(STORES.FILES, hash);
  }

  async function removeCachedPdf(hash) {
    if (!hash) return false;
    return await idbDelete(STORES.FILES, hash);
  }

  async function getCachedFilesInfo() {
    const files = await idbGetAll(STORES.FILES);
    const totalBytes = files.reduce(function (sum, f) { return sum + (f.size || 0); }, 0);
    return { count: files.length, totalBytes: totalBytes, hashes: files.map(function (f) { return f.hash; }) };
  }

  async function exportFullBackup() {
    const books = await idbGetAll(STORES.BOOKS);
    const study = await idbGetAll(STORES.STUDY);
    const settings = await getSettings();
    const stats = await getStats();
    return {
      format: 'nocturna-full-backup',
      schemaVersion: 1,
      exportedAt: Date.now(),
      settings: settings,
      stats: stats,
      books: books,
      study: study
    };
  }

  async function importFullBackup(jsonText) {
    const parsed = JSON.parse(jsonText);
    if (!parsed || parsed.format !== 'nocturna-full-backup' || parsed.schemaVersion !== 1) {
      throw new Error('Arquivo de backup inválido ou versão incompatível.');
    }
    if (parsed.settings && typeof parsed.settings === 'object') {
      await saveSettings(parsed.settings);
    }
    if (parsed.stats && typeof parsed.stats === 'object') {
      await saveStats(parsed.stats);
    }
    let booksCount = 0;
    let studyCount = 0;
    if (Array.isArray(parsed.books)) {
      for (const b of parsed.books) {
        if (b && typeof b.hash === 'string') {
          await idbPut(STORES.BOOKS, b);
          booksCount++;
        }
      }
    }
    if (Array.isArray(parsed.study)) {
      for (const s of parsed.study) {
        if (s && typeof s.hash === 'string') {
          await idbPut(STORES.STUDY, Object.assign(emptyStudyRecord(s.hash), s));
          studyCount++;
        }
      }
    }
    return { booksCount: booksCount, studyCount: studyCount };
  }

  // Migra preferências legadas de localStorage ("nocturna_doc_*")
  function loadLegacyPreferences(legacyKey) {
    if (!legacyKey) return null;
    try {
      const raw = localStorage.getItem('nocturna_doc_' + legacyKey);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  window.NL = window.NL || {};
  window.NL.storage = {
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    emptyStudyRecord: emptyStudyRecord,
    getSettings: getSettings,
    saveSettings: saveSettings,
    getStats: getStats,
    saveStats: saveStats,
    getBook: getBook,
    saveBook: saveBook,
    listBooks: listBooks,
    deleteBook: deleteBook,
    getStudyData: getStudyData,
    saveStudyData: saveStudyData,
    saveCachedPdf: saveCachedPdf,
    getCachedPdf: getCachedPdf,
    removeCachedPdf: removeCachedPdf,
    getCachedFilesInfo: getCachedFilesInfo,
    exportFullBackup: exportFullBackup,
    importFullBackup: importFullBackup,
    loadLegacyPreferences: loadLegacyPreferences
  };
})();
