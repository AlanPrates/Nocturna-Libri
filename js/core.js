/* ==========================================================================
   Nocturna Libri - Núcleo (estado, DOM e utilitários)
   ========================================================================== */
(function () {
  'use strict';

  const state = {
    pdfDoc: null,
    totalPages: 0,
    currentPage: 1,
    zoom: 1.0,
    isDoublePage: true,
    isFlipping: false,
    isFocusMode: false,
    currentFileHash: '',
    pageWidth: 595,
    pageHeight: 842,
    isDemoBook: false
  };

  const dom = {
    welcomeScreen: document.getElementById('welcome-screen'),
    bookStage: document.getElementById('book-stage'),
    bookViewport: document.getElementById('book-viewport'),
    bookWrapper: document.getElementById('book-wrapper'),
    dropZone: document.getElementById('drop-zone'),
    fileInput: document.getElementById('file-input'),
    btnBrowse: document.getElementById('btn-browse'),
    btnLoadDemo: document.getElementById('btn-load-demo'),
    controlBarWrapper: document.getElementById('control-bar-wrapper'),
    pageLeft: document.getElementById('page-left'),
    pageRight: document.getElementById('page-right'),
    canvasLeft: document.getElementById('canvas-left'),
    canvasRight: document.getElementById('canvas-right'),
    footerLeft: document.getElementById('footer-left'),
    footerRight: document.getElementById('footer-right'),
    pageFlipper: document.getElementById('page-flipper'),
    canvasFlipperFront: document.getElementById('canvas-flipper-front'),
    canvasFlipperBack: document.getElementById('canvas-flipper-back'),
    footerFlipperFront: document.getElementById('footer-flipper-front'),
    footerFlipperBack: document.getElementById('footer-flipper-back'),
    progressTrack: document.getElementById('progress-track'),
    progressFill: document.getElementById('progress-fill'),
    labelPageCounter: document.getElementById('label-page-counter'),
    btnJumpDialog: document.getElementById('btn-jump-dialog'),
    quickJumpPopover: document.getElementById('quick-jump-popover'),
    inputJumpPage: document.getElementById('input-jump-page'),
    btnJumpGo: document.getElementById('btn-jump-go'),
    btnPrev: document.getElementById('btn-prev'),
    btnNext: document.getElementById('btn-next'),
    btnZoomIn: document.getElementById('btn-zoom-in'),
    btnZoomOut: document.getElementById('btn-zoom-out'),
    btnZoomFit: document.getElementById('btn-zoom-fit'),
    btnFocusMode: document.getElementById('btn-focus-mode'),
    btnFullscreen: document.getElementById('btn-fullscreen'),
    btnOpenAnother: document.getElementById('btn-open-another'),
    btnThumbs: document.getElementById('btn-thumbs'),
    btnCloseThumbs: document.getElementById('btn-close-thumbs'),
    thumbnailsDrawer: document.getElementById('thumbnails-drawer'),
    drawerBackdrop: document.getElementById('drawer-backdrop'),
    thumbnailsGrid: document.getElementById('thumbnails-grid'),
    loadingOverlay: document.getElementById('loading-overlay'),
    loadingText: document.getElementById('loading-text'),
    toastAlert: document.getElementById('toast-alert'),
    resumeDialog: document.getElementById('resume-dialog'),
    resumeMessage: document.getElementById('resume-message'),
    btnResumeYes: document.getElementById('btn-resume-yes'),
    btnResumeNo: document.getElementById('btn-resume-no')
  };

  const activeRenderTasks = new WeakMap();

  function showToast(message, duration) {
    duration = duration || 4000;
    dom.toastAlert.textContent = message;
    dom.toastAlert.classList.add('show');
    setTimeout(() => {
      dom.toastAlert.classList.remove('show');
    }, duration);
  }

  function showLoading(text) {
    dom.loadingText.textContent = text || 'Abrindo seu livro...';
    dom.loadingOverlay.classList.add('active');
  }

  function hideLoading() {
    dom.loadingOverlay.classList.remove('active');
  }

  function savePreferences() {
    if (!state.currentFileHash) return;
    const data = {
      page: state.currentPage,
      zoom: state.zoom,
      focus: state.isFocusMode
    };
    try {
      localStorage.setItem('nocturna_doc_' + state.currentFileHash, JSON.stringify(data));
    } catch (e) {}
  }

  function loadPreferences(hash) {
    try {
      const raw = localStorage.getItem('nocturna_doc_' + hash);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  window.NL = {
    state: state,
    dom: dom,
    activeRenderTasks: activeRenderTasks,
    showToast: showToast,
    showLoading: showLoading,
    hideLoading: hideLoading,
    savePreferences: savePreferences,
    loadPreferences: loadPreferences
  };
})();
