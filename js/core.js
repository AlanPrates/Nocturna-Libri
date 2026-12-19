/* ==========================================================================
   Nocturna Libri - Núcleo (estado, eventos, DOM e utilitários)
   ========================================================================== */
(function () {
  'use strict';

  const NL = window.NL = window.NL || {};

  const listeners = new Map();

  function on(eventName, handler) {
    if (!listeners.has(eventName)) {
      listeners.set(eventName, new Set());
    }
    listeners.get(eventName).add(handler);
    return function off() {
      listeners.get(eventName).delete(handler);
    };
  }

  function emit(eventName, payload) {
    const set = listeners.get(eventName);
    if (!set) return;
    set.forEach(function (fn) {
      try {
        fn(payload);
      } catch (err) {
        console.error('[Nocturna] Erro no evento ' + eventName + ':', err);
      }
    });
  }

  const state = {
    pdfDoc: null,
    docGeneration: 0,
    totalPages: 0,
    currentPage: 1,
    zoom: 1.0,
    panX: 0,
    panY: 0,
    rotation: 0,
    isDoublePage: true,
    viewMode: 'double',      // double | single | continuous
    separateCover: true,
    fitMode: 'page',         // page | width
    cropMargins: false,
    readingRuler: false,
    theme: 'cream',
    isFlipping: false,
    isFocusMode: false,
    isPresenterMode: false,
    isLaserActive: false,
    isAreaHighlightMode: false,
    hidePrivateNotes: false,
    activeAuthorFilter: 'all',
    activeColorFilter: 'all',
    activeStatusFilter: 'all',
    currentFileHash: '',
    legacyFileKey: '',
    currentTitle: '',
    currentFileSize: 0,
    currentArrayBuffer: null,
    isDemoBook: false,
    isScannedPdf: false,
    pageWidth: 595,
    pageHeight: 842,
    pageDimsCache: new Map(),
    pendingDeepLink: null,
    settings: Object.assign({}, NL.storage ? NL.storage.DEFAULT_SETTINGS : {}),
    study: {
      hash: '',
      annotations: [],
      bookmarks: [],
      flashcards: [],
      checklist: [],
      scratchpad: ''
    },
    search: {
      query: '',
      matches: [],
      activeIndex: -1,
      indexedPages: 0,
      isIndexing: false
    },
    activeSidebarTab: 'thumbs'
  };

  function byId(id) {
    return document.getElementById(id);
  }

  const dom = {
    welcomeScreen: byId('welcome-screen'),
    librarySection: byId('library-section'),
    libraryGrid: byId('library-grid'),
    librarySearch: byId('library-search'),
    libraryFilterStatus: byId('library-filter-status'),
    libraryEmptyHint: byId('library-empty-hint'),
    bookStage: byId('book-stage'),
    bookViewport: byId('book-viewport'),
    bookWrapper: byId('book-wrapper'),
    continuousContainer: byId('continuous-container'),
    readingRuler: byId('reading-ruler'),
    laserPointer: byId('laser-pointer'),
    dropZone: byId('drop-zone'),
    fileInput: byId('file-input'),
    pkgFileInput: byId('pkg-file-input'),
    readingListInput: byId('reading-list-input'),
    backupFileInput: byId('backup-file-input'),
    btnListAdd: byId('btn-list-add'),
    btnListExport: byId('btn-list-export'),
    btnListImport: byId('btn-list-import'),
    btnBrowse: byId('btn-browse'),
    btnContinueLast: byId('btn-continue-last'),
    btnLoadDemo: byId('btn-load-demo'),
    btnWelcomeSettings: byId('btn-welcome-settings'),
    btnWelcomeBackup: byId('btn-welcome-backup'),
    btnWelcomeRestore: byId('btn-welcome-restore'),
    controlBarWrapper: byId('control-bar-wrapper'),
    pageLeft: byId('page-left'),
    pageRight: byId('page-right'),
    canvasLeft: byId('canvas-left'),
    canvasRight: byId('canvas-right'),
    textLayerLeft: byId('text-layer-left'),
    textLayerRight: byId('text-layer-right'),
    linkLayerLeft: byId('link-layer-left'),
    linkLayerRight: byId('link-layer-right'),
    highlightLayerLeft: byId('highlight-layer-left'),
    highlightLayerRight: byId('highlight-layer-right'),
    footerLeft: byId('footer-left'),
    footerRight: byId('footer-right'),
    pageFlipper: byId('page-flipper'),
    canvasFlipperFront: byId('canvas-flipper-front'),
    canvasFlipperBack: byId('canvas-flipper-back'),
    footerFlipperFront: byId('footer-flipper-front'),
    footerFlipperBack: byId('footer-flipper-back'),
    progressTrack: byId('progress-track'),
    progressFill: byId('progress-fill'),
    progressTooltip: byId('progress-tooltip'),
    labelPageCounter: byId('label-page-counter'),
    labelPageCounterShort: byId('label-page-counter-short'),
    btnJumpDialog: byId('btn-jump-dialog'),
    quickJumpPopover: byId('quick-jump-popover'),
    inputJumpPage: byId('input-jump-page'),
    btnJumpGo: byId('btn-jump-go'),
    btnHome: byId('btn-home'),
    btnPrev: byId('btn-prev'),
    btnNext: byId('btn-next'),
    btnZoomIn: byId('btn-zoom-in'),
    btnZoomOut: byId('btn-zoom-out'),
    btnZoomFit: byId('btn-zoom-fit'),
    zoomLabel: byId('zoom-label'),
    btnBookmarkToggle: byId('btn-bookmark-toggle'),
    btnSearchToggle: byId('btn-search-toggle'),
    btnAreaHighlight: byId('btn-area-highlight'),
    btnViewMode: byId('btn-view-mode'),
    btnThemeToggle: byId('btn-theme-toggle'),
    btnRotate: byId('btn-rotate'),
    btnFocusMode: byId('btn-focus-mode'),
    btnFullscreen: byId('btn-fullscreen'),
    btnStudyTools: byId('btn-study-tools'),
    btnCommandPalette: byId('btn-command-palette'),
    btnOpenAnother: byId('btn-open-another'),
    btnThumbs: byId('btn-thumbs'),
    btnCloseThumbs: byId('btn-close-thumbs'),
    thumbnailsDrawer: byId('thumbnails-drawer'),
    drawerBackdrop: byId('drawer-backdrop'),
    thumbnailsGrid: byId('thumbnails-grid'),
    outlineContainer: byId('outline-container'),
    bookmarksList: byId('bookmarks-list'),
    annotationsList: byId('annotations-list'),
    searchPanel: byId('search-panel'),
    searchInput: byId('search-input'),
    searchPrev: byId('search-prev'),
    searchNext: byId('search-next'),
    searchStatus: byId('search-status'),
    searchResults: byId('search-results'),
    pomodoroMini: byId('pomodoro-mini'),
    selectionPopover: byId('selection-popover'),
    scratchpadDrawer: byId('scratchpad-drawer'),
    scratchpadText: byId('scratchpad-text'),
    btnCloseScratchpad: byId('btn-close-scratchpad'),
    btnTtsToggle: byId('btn-tts-toggle'),
    loadingOverlay: byId('loading-overlay'),
    loadingText: byId('loading-text'),
    toastAlert: byId('toast-alert'),
    resumeDialog: byId('resume-dialog'),
    resumeMessage: byId('resume-message'),
    btnResumeYes: byId('btn-resume-yes'),
    btnResumeNo: byId('btn-resume-no'),
    passwordDialog: byId('password-dialog'),
    passwordForm: byId('password-form'),
    passwordInput: byId('password-input'),
    passwordError: byId('password-error'),
    btnPasswordCancel: byId('btn-password-cancel'),
    updateBanner: byId('update-banner'),
    btnUpdateReload: byId('btn-update-reload'),
    btnUpdateDismiss: byId('btn-update-dismiss'),
    scannedBanner: byId('scanned-banner'),
    btnScannedDismiss: byId('btn-scanned-dismiss'),
    presenterBadge: byId('presenter-badge'),
    globalDropOverlay: byId('global-drop-overlay'),
    modalRoot: byId('modal-root')
  };

  const activeRenderTasks = new WeakMap();

  // Fila/cancelamento limpo para toasts
  let toastTimer = null;
  function showToast(message, typeOrDuration, maybeDuration) {
    let type = 'info';
    let duration = 3800;
    if (typeof typeOrDuration === 'number') {
      duration = typeOrDuration;
    } else if (typeof typeOrDuration === 'string') {
      type = typeOrDuration;
      if (typeof maybeDuration === 'number') duration = maybeDuration;
    }
    if (!dom.toastAlert) return;
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    dom.toastAlert.textContent = message;
    dom.toastAlert.className = 'toast-alert toast-' + type + ' show';
    toastTimer = setTimeout(function () {
      dom.toastAlert.classList.remove('show');
      toastTimer = null;
    }, duration);
  }

  function showLoading(text) {
    if (!dom.loadingOverlay) return;
    if (dom.loadingText) dom.loadingText.textContent = text || 'Abrindo seu livro...';
    dom.loadingOverlay.classList.add('active');
  }

  function hideLoading() {
    if (!dom.loadingOverlay) return;
    dom.loadingOverlay.classList.remove('active');
  }

  function applyTheme(themeName) {
    const valid = ['cream', 'light', 'sepia', 'night', 'contrast'];
    const theme = valid.indexOf(themeName) !== -1 ? themeName : 'cream';
    state.theme = theme;
    document.body.dataset.theme = theme;
    state.settings.theme = theme;
    emit('theme:changed', theme);
  }

  function savePreferences() {
    if (!state.currentFileHash || state.isDemoBook) {
      if (state.isDemoBook && state.currentFileHash) {
        try {
          localStorage.setItem('nocturna_doc_' + state.currentFileHash, JSON.stringify({
            page: state.currentPage,
            zoom: state.zoom,
            focus: state.isFocusMode,
            rotation: state.rotation,
            viewMode: state.viewMode
          }));
        } catch (e) {}
      }
      return Promise.resolve();
    }

    const pref = {
      page: state.currentPage,
      zoom: state.zoom,
      focus: state.isFocusMode,
      rotation: state.rotation,
      viewMode: state.viewMode,
      separateCover: state.separateCover,
      fitMode: state.fitMode,
      cropMargins: state.cropMargins
    };

    try {
      localStorage.setItem('nocturna_doc_' + state.currentFileHash, JSON.stringify(pref));
    } catch (e) {}

    if (NL.storage) {
      const hash = state.currentFileHash;
      const page = state.currentPage;
      const title = state.currentTitle || 'Documento';
      const fileSize = state.currentFileSize || 0;
      const totalPages = state.totalPages || 0;
      return NL.storage.getBook(hash).then(function (existing) {
        const record = Object.assign({
          hash: hash,
          title: title,
          fileSize: fileSize,
          totalPages: totalPages,
          tags: [],
          status: 'reading',
          readingSeconds: 0,
          createdAt: Date.now()
        }, existing || {}, {
          totalPages: totalPages || (existing && existing.totalPages) || 0,
          lastPage: page,
          lastReadAt: Date.now(),
          updatedAt: Date.now(),
          prefs: pref
        });
        return NL.storage.saveBook(record);
      });
    }
    return Promise.resolve();
  }

  function loadPreferences(hash) {
    try {
      const raw = localStorage.getItem('nocturna_doc_' + hash);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function downloadFile(content, fileName, mimeType) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  }

  async function copyToClipboard(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) {}
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) {
      return false;
    }
  }

  function makeButtonKeyboardAccessible(el, onActivate) {
    if (!el) return;
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        if (e.target !== el) return;
        e.preventDefault();
        onActivate(e);
      }
    });
  }

  // Modal reutilizável com focus trap e tecla Escape
  let currentModalClose = null;
  function openModal(options) {
    closeModal();
    if (!dom.modalRoot) return null;

    const prevFocus = document.activeElement;
    const backdrop = document.createElement('div');
    backdrop.className = 'nl-modal-backdrop';

    const dialog = document.createElement('div');
    dialog.className = 'nl-modal' + (options.wide ? ' nl-modal-wide' : '');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    if (options.title) {
      dialog.setAttribute('aria-label', options.title);
    }

    const header = document.createElement('div');
    header.className = 'nl-modal-header';
    const titleEl = document.createElement('h3');
    titleEl.textContent = options.title || '';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ctrl-btn';
    closeBtn.setAttribute('aria-label', 'Fechar');
    closeBtn.textContent = '×';
    closeBtn.style.fontSize = '1.4rem';
    header.appendChild(titleEl);
    header.appendChild(closeBtn);

    const body = document.createElement('div');
    body.className = 'nl-modal-body';
    if (typeof options.renderBody === 'function') {
      options.renderBody(body, closeModal);
    } else if (options.content instanceof Node) {
      body.appendChild(options.content);
    }

    dialog.appendChild(header);
    dialog.appendChild(body);
    backdrop.appendChild(dialog);
    dom.modalRoot.innerHTML = '';
    dom.modalRoot.appendChild(backdrop);
    dom.modalRoot.classList.add('open');

    function handleKey(e) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeModal();
        return;
      }
      if (e.key === 'Tab') {
        const focusable = dialog.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) closeModal();
    });
    closeBtn.addEventListener('click', closeModal);
    document.addEventListener('keydown', handleKey, true);

    currentModalClose = function () {
      document.removeEventListener('keydown', handleKey, true);
      dom.modalRoot.classList.remove('open');
      dom.modalRoot.innerHTML = '';
      currentModalClose = null;
      if (options.onClose) options.onClose();
      if (prevFocus && typeof prevFocus.focus === 'function') {
        try { prevFocus.focus(); } catch (e) {}
      }
    };

    const initialFocus = options.focusSelector
      ? dialog.querySelector(options.focusSelector)
      : dialog.querySelector('input, textarea, select, button');
    if (initialFocus) {
      setTimeout(function () { initialFocus.focus(); }, 20);
    }

    return { dialog: dialog, body: body, close: closeModal };
  }

  function closeModal() {
    if (currentModalClose) currentModalClose();
  }

  function isModalOpen() {
    return Boolean(currentModalClose) ||
      (dom.resumeDialog && dom.resumeDialog.classList.contains('show')) ||
      (dom.passwordDialog && dom.passwordDialog.classList.contains('show'));
  }

  function safeFilename(name) {
    return String(name || 'documento')
      .replace(/\.pdf$/i, '')
      .replace(/[^a-zA-Z0-9À-ÖØ-öø-ÿ_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60) || 'documento';
  }

  function formatBytes(bytes) {
    if (!bytes || bytes <= 0) return '0 KB';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  NL.state = state;
  NL.dom = dom;
  NL.on = on;
  NL.emit = emit;
  NL.activeRenderTasks = activeRenderTasks;
  NL.showToast = showToast;
  NL.showLoading = showLoading;
  NL.hideLoading = hideLoading;
  NL.applyTheme = applyTheme;
  NL.savePreferences = savePreferences;
  NL.loadPreferences = loadPreferences;
  NL.downloadFile = downloadFile;
  NL.copyToClipboard = copyToClipboard;
  NL.makeButtonKeyboardAccessible = makeButtonKeyboardAccessible;
  NL.openModal = openModal;
  NL.closeModal = closeModal;
  NL.isModalOpen = isModalOpen;
  NL.safeFilename = safeFilename;
  NL.formatBytes = formatBytes;
})();
