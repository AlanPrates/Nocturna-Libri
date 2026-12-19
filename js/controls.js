/* ==========================================================================
   Nocturna Libri - Gestos, pan/pinch, atalhos, drag-and-drop e controles
   ========================================================================== */
(function () {
  'use strict';

  const NL = window.NL;
  const NLMath = window.NLMath;
  const state = NL.state;
  const dom = NL.dom;

  // -------------------- Touch: Swipe + Pinch-to-Zoom --------------------
  let touchStartX = 0;
  let touchStartY = 0;
  let touchStartTime = 0;
  let pinchStartDist = 0;
  let pinchStartZoom = 1;

  function touchDistance(t1, t2) {
    return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
  }

  dom.bookStage.addEventListener('touchstart', function (e) {
    if (e.touches.length === 2) {
      pinchStartDist = touchDistance(e.touches[0], e.touches[1]);
      pinchStartZoom = state.zoom;
      return;
    }
    if (e.touches.length === 1) {
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      touchStartTime = Date.now();
    }
  }, { passive: true });

  dom.bookStage.addEventListener('touchmove', function (e) {
    if (e.touches.length === 2 && pinchStartDist > 0) {
      const dist = touchDistance(e.touches[0], e.touches[1]);
      state.zoom = NLMath.clamp(pinchStartZoom * (dist / pinchStartDist), 0.5, 3.0);
      NL.applyZoom();
    }
  }, { passive: true });

  dom.bookStage.addEventListener('touchend', function (e) {
    if (e.touches.length < 2) {
      pinchStartDist = 0;
    }
    if (state.viewMode === 'continuous' || state.zoom > 1.05 || state.isAreaHighlightMode) return;
    if (e.changedTouches.length === 1) {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) return;
      const deltaX = e.changedTouches[0].clientX - touchStartX;
      const deltaY = e.changedTouches[0].clientY - touchStartY;
      const elapsed = Date.now() - touchStartTime;

      if (elapsed < 500 && Math.abs(deltaX) > 48 && Math.abs(deltaX) > Math.abs(deltaY) * 1.2) {
        if (deltaX < 0) NL.turnPageNext();
        else NL.turnPagePrev();
      }
    }
  }, { passive: true });

  // -------------------- Mouse Pan quando ampliado --------------------
  let panDrag = null;
  let movedDuringPointer = false;

  dom.bookStage.addEventListener('pointerdown', function (e) {
    movedDuringPointer = false;
    if (state.viewMode === 'continuous' || state.isAreaHighlightMode) return;
    if (state.zoom <= 1.03 && state.fitMode !== 'width') return;
    if (e.button !== 0) return;
    if (e.target.closest('a, button, .nl-highlight-rect')) return;
    panDrag = {
      startX: e.clientX,
      startY: e.clientY,
      basePanX: state.panX,
      basePanY: state.panY
    };
  });

  window.addEventListener('pointermove', function (e) {
    if (!panDrag) return;
    const dx = e.clientX - panDrag.startX;
    const dy = e.clientY - panDrag.startY;
    if (Math.hypot(dx, dy) > 5) {
      movedDuringPointer = true;
      state.panX = panDrag.basePanX + dx;
      state.panY = panDrag.basePanY + dy;
      NL.applyZoomTransform();
    }
  });

  window.addEventListener('pointerup', function () {
    panDrag = null;
  });

  function shouldIgnorePageTurnClick(e) {
    if (!state.pdfDoc || state.viewMode === 'continuous' || state.isAreaHighlightMode) return true;
    if (movedDuringPointer) return true;
    if (state.zoom > 1.05) return true; // No zoom, clique serve para selecionar/explorar
    if (e.target.closest('a, button, .nl-highlight-rect')) return true;
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) return true;
    return false;
  }

  dom.pageRight.addEventListener('click', function (e) {
    if (shouldIgnorePageTurnClick(e)) return;
    if (state.isDoublePage) {
      NL.turnPageNext();
    } else {
      const rect = dom.pageRight.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      if (clickX > rect.width * 0.45) {
        NL.turnPageNext();
      } else {
        NL.turnPagePrev();
      }
    }
  });

  dom.pageLeft.addEventListener('click', function (e) {
    if (shouldIgnorePageTurnClick(e)) return;
    NL.turnPagePrev();
  });

  NL.makeButtonKeyboardAccessible(dom.pageLeft, function () { NL.turnPagePrev(); });
  NL.makeButtonKeyboardAccessible(dom.pageRight, function () { NL.turnPageNext(); });

  // -------------------- Ações de Zoom, Tema, Rotação e Modos --------------------
  function zoomIn() {
    state.zoom = Math.min(3.0, Math.round((state.zoom + 0.15) * 100) / 100);
    NL.applyZoom();
  }

  function zoomOut() {
    state.zoom = Math.max(0.5, Math.round((state.zoom - 0.15) * 100) / 100);
    NL.applyZoom();
  }

  function zoomFit() {
    state.zoom = 1.0;
    state.fitMode = 'page';
    NL.resetPan();
    NL.fitBookToWindow();
    NL.applyZoom({ immediate: true });
  }

  function toggleFitMode() {
    state.fitMode = state.fitMode === 'width' ? 'page' : 'width';
    NL.resetPan();
    NL.fitBookToWindow();
    NL.updateStaticPages();
    NL.showToast(state.fitMode === 'width' ? 'Ajuste: largura da tela.' : 'Ajuste: página inteira.', 'info', 2000);
  }

  function cycleViewMode() {
    const order = ['double', 'single', 'continuous'];
    const idx = order.indexOf(state.viewMode);
    state.viewMode = order[(idx + 1) % order.length];
    NL.resetPan();
    NL.clearPageCache();
    NL.adjustLayoutMode({ rerender: true });
    NL.savePreferences();
    const names = { double: 'Página dupla', single: 'Página única', continuous: 'Rolagem contínua' };
    NL.showToast('Modo de leitura: ' + names[state.viewMode], 'info', 2200);
  }

  function toggleSeparateCover() {
    state.separateCover = !state.separateCover;
    NL.updateStaticPages();
    NL.showToast(state.separateCover ? 'Capa isolada ativada (pág. 1 à direita).' : 'Capa isolada desativada (pares 1–2, 3–4).', 'info', 2400);
  }

  function cycleTheme() {
    const order = ['cream', 'light', 'sepia', 'night', 'contrast'];
    const idx = order.indexOf(state.theme);
    const next = order[(idx + 1) % order.length];
    NL.applyTheme(next);
    if (NL.storage) NL.storage.saveSettings({ theme: next });
    const labels = { cream: 'Papel Creme', light: 'Claro Neutro', sepia: 'Sépia', night: 'Noturno', contrast: 'Alto Contraste' };
    NL.showToast('Tema: ' + labels[next], 'info', 1800);
  }

  function rotatePages() {
    state.rotation = NLMath.normalizeRotation(state.rotation + 90);
    state.pageDimsCache.clear();
    NL.clearPageCache();
    if (state.viewMode === 'continuous') {
      NL.buildContinuousView();
    } else {
      NL.fitBookToWindow();
      NL.updateStaticPages();
    }
    NL.showToast('Rotação: ' + state.rotation + '°', 'info', 1600);
  }

  function toggleCropMargins() {
    state.cropMargins = !state.cropMargins;
    document.body.classList.toggle('crop-margins', state.cropMargins);
    NL.savePreferences();
    NL.showToast(state.cropMargins ? 'Recorte de margens ativado.' : 'Margens originais restauradas.', 'info', 2000);
  }

  function toggleReadingRuler() {
    state.readingRuler = !state.readingRuler;
    document.body.classList.toggle('reading-ruler-on', state.readingRuler);
    if (NL.storage) NL.storage.saveSettings({ readingRuler: state.readingRuler });
    NL.showToast(state.readingRuler ? 'Régua de leitura ativada.' : 'Régua de leitura desativada.', 'info', 2000);
  }

  function toggleAreaHighlightMode() {
    state.isAreaHighlightMode = !state.isAreaHighlightMode;
    document.body.classList.toggle('area-highlight-mode', state.isAreaHighlightMode);
    if (dom.btnAreaHighlight) {
      dom.btnAreaHighlight.classList.toggle('is-active', state.isAreaHighlightMode);
      dom.btnAreaHighlight.setAttribute('aria-pressed', state.isAreaHighlightMode ? 'true' : 'false');
    }
    NL.showToast(state.isAreaHighlightMode ? 'Arraste sobre uma fórmula ou área para grifar.' : 'Modo de área desativado.', 'info', 2600);
  }

  let hideControlTimer = null;
  function toggleFocusMode() {
    state.isFocusMode = !state.isFocusMode;
    document.body.classList.toggle('focus-mode', state.isFocusMode);
    if (hideControlTimer) {
      clearTimeout(hideControlTimer);
      hideControlTimer = null;
    }
    // Corrige bug: limpa sempre o opacity inline ao alternar modo foco
    if (dom.controlBarWrapper) {
      dom.controlBarWrapper.style.removeProperty('opacity');
    }
    if (dom.btnFocusMode) {
      dom.btnFocusMode.classList.toggle('is-active', state.isFocusMode);
      dom.btnFocusMode.setAttribute('aria-pressed', state.isFocusMode ? 'true' : 'false');
    }
    NL.savePreferences();
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(function () {});
    } else {
      document.exitFullscreen().catch(function () {});
    }
  }

  document.addEventListener('fullscreenchange', function () {
    const active = Boolean(document.fullscreenElement);
    if (dom.btnFullscreen) {
      dom.btnFullscreen.classList.toggle('is-active', active);
      dom.btnFullscreen.setAttribute('aria-pressed', active ? 'true' : 'false');
      dom.btnFullscreen.title = active ? 'Sair da Tela Cheia' : 'Tela Cheia';
    }
  });

  window.addEventListener('mousemove', function () {
    if (!state.isFocusMode || !dom.controlBarWrapper) return;
    dom.controlBarWrapper.style.opacity = '1';
    if (hideControlTimer) clearTimeout(hideControlTimer);
    hideControlTimer = setTimeout(function () {
      if (state.isFocusMode && dom.controlBarWrapper) {
        dom.controlBarWrapper.style.removeProperty('opacity');
      }
      hideControlTimer = null;
    }, 2400);
  });

  // -------------------- Atalhos de Teclado --------------------
  function isTypingTarget(el) {
    if (!el) return false;
    const tag = (el.tagName || '').toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
  }

  window.addEventListener('keydown', function (e) {
    // Atalhos globais com Ctrl/Cmd
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      if (state.pdfDoc) {
        e.preventDefault();
        if (NL.study) NL.study.openCommandPalette();
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      if (state.pdfDoc) {
        e.preventDefault();
        NL.openThumbnails('search');
      }
      return;
    }

    // Popover de ir para página
    if (document.activeElement === dom.inputJumpPage) {
      if (e.key === 'Enter') {
        const val = parseInt(dom.inputJumpPage.value, 10);
        if (!isNaN(val)) NL.goToPage(val);
        dom.quickJumpPopover.classList.remove('active');
      } else if (e.key === 'Escape') {
        dom.quickJumpPopover.classList.remove('active');
      }
      return;
    }

    if (e.key === 'Escape') {
      if (dom.quickJumpPopover && dom.quickJumpPopover.classList.contains('active')) {
        dom.quickJumpPopover.classList.remove('active');
      } else if (dom.resumeDialog && dom.resumeDialog.classList.contains('show')) {
        dom.resumeDialog.classList.remove('show');
      } else if (dom.thumbnailsDrawer && dom.thumbnailsDrawer.classList.contains('open')) {
        NL.closeThumbnails();
      } else if (dom.scratchpadDrawer && dom.scratchpadDrawer.classList.contains('open')) {
        dom.scratchpadDrawer.classList.remove('open');
      } else if (state.isAreaHighlightMode) {
        toggleAreaHighlightMode();
      } else if (state.isFocusMode) {
        toggleFocusMode();
      }
      return;
    }

    if (!state.pdfDoc || isTypingTarget(document.activeElement) || NL.isModalOpen()) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const key = e.key;
    const lower = key.toLowerCase();

    if (key === 'ArrowRight' || key === 'PageDown' || (key === ' ' && state.viewMode !== 'continuous')) {
      e.preventDefault();
      NL.turnPageNext();
    } else if (key === 'ArrowLeft' || key === 'PageUp') {
      e.preventDefault();
      NL.turnPagePrev();
    } else if (key === 'Home') {
      e.preventDefault();
      NL.goToPage(1);
    } else if (key === 'End') {
      e.preventDefault();
      NL.goToPage(state.totalPages);
    } else if (lower === 'f') {
      toggleFocusMode();
    } else if (lower === 'g') {
      e.preventDefault();
      dom.btnJumpDialog.click();
    } else if (lower === 'b') {
      if (NL.study) NL.study.toggleBookmark(state.currentPage);
    } else if (lower === 'm') {
      cycleViewMode();
    } else if (lower === 't') {
      cycleTheme();
    } else if (lower === 'r') {
      rotatePages();
    } else if (lower === 'p') {
      if (NL.collab) NL.collab.toggleHidePrivate();
    } else if (lower === 'l') {
      if (NL.collab) NL.collab.toggleLaser();
    } else if (key === '+' || key === '=') {
      zoomIn();
    } else if (key === '-') {
      zoomOut();
    } else if (key === '0') {
      zoomFit();
    }
  });

  window.addEventListener('wheel', function (e) {
    if (e.ctrlKey && state.pdfDoc) {
      e.preventDefault();
      if (e.deltaY < 0) zoomIn();
      else zoomOut();
    }
  }, { passive: false });

  // -------------------- Bindings da Barra de Controles --------------------
  if (dom.btnHome) dom.btnHome.onclick = function () { NL.goToWelcomeHome(); };
  dom.btnPrev.onclick = function () { NL.turnPagePrev(); };
  dom.btnNext.onclick = function () { NL.turnPageNext(); };
  dom.btnZoomIn.onclick = zoomIn;
  dom.btnZoomOut.onclick = zoomOut;
  dom.btnZoomFit.onclick = zoomFit;
  if (dom.btnBookmarkToggle) dom.btnBookmarkToggle.onclick = function () { if (NL.study) NL.study.toggleBookmark(state.currentPage); };
  if (dom.btnSearchToggle) dom.btnSearchToggle.onclick = function () { NL.openThumbnails('search'); };
  if (dom.btnAreaHighlight) dom.btnAreaHighlight.onclick = toggleAreaHighlightMode;
  if (dom.btnViewMode) dom.btnViewMode.onclick = cycleViewMode;
  if (dom.btnThemeToggle) dom.btnThemeToggle.onclick = cycleTheme;
  if (dom.btnRotate) dom.btnRotate.onclick = rotatePages;
  if (dom.btnTtsToggle) dom.btnTtsToggle.onclick = function () { if (NL.tts) NL.tts.toggle(); };
  dom.btnFocusMode.onclick = toggleFocusMode;
  dom.btnFullscreen.onclick = toggleFullscreen;
  if (dom.btnStudyTools) dom.btnStudyTools.onclick = function () { if (NL.study) NL.study.openStudyToolsMenu(); };
  if (dom.btnCommandPalette) dom.btnCommandPalette.onclick = function () { if (NL.study) NL.study.openCommandPalette(); };
  dom.btnThumbs.onclick = function () { NL.openThumbnails(); };
  dom.btnCloseThumbs.onclick = NL.closeThumbnails;
  dom.drawerBackdrop.onclick = NL.closeThumbnails;

  function toggleJumpPopover(e) {
    if (e) e.stopPropagation();
    dom.quickJumpPopover.classList.toggle('active');
    if (dom.quickJumpPopover.classList.contains('active')) {
      dom.inputJumpPage.focus();
      dom.inputJumpPage.select();
    }
  }
  dom.btnJumpDialog.onclick = toggleJumpPopover;
  NL.makeButtonKeyboardAccessible(dom.btnJumpDialog, toggleJumpPopover);

  dom.btnJumpGo.onclick = function () {
    const val = parseInt(dom.inputJumpPage.value, 10);
    if (!isNaN(val)) NL.goToPage(val);
    dom.quickJumpPopover.classList.remove('active');
  };

  document.addEventListener('click', function (e) {
    if (dom.quickJumpPopover && !dom.btnJumpDialog.contains(e.target) && !dom.quickJumpPopover.contains(e.target)) {
      dom.quickJumpPopover.classList.remove('active');
    }
  });

  // Barra de progresso clicável, arrastável e com tooltip
  function pageFromProgressEvent(e) {
    const rect = dom.progressTrack.getBoundingClientRect();
    const ratio = NLMath.clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    return {
      ratio: ratio,
      page: Math.max(1, Math.ceil(ratio * Math.max(1, state.totalPages)))
    };
  }
  dom.progressTrack.onclick = function (e) {
    if (!state.totalPages) return;
    const info = pageFromProgressEvent(e);
    NL.goToPage(info.page);
  };
  dom.progressTrack.addEventListener('mousemove', function (e) {
    if (!dom.progressTooltip || !state.totalPages) return;
    const info = pageFromProgressEvent(e);
    dom.progressTooltip.hidden = false;
    dom.progressTooltip.textContent = 'Pág. ' + info.page;
    dom.progressTooltip.style.left = (info.ratio * 100) + '%';
  });
  dom.progressTrack.addEventListener('mouseleave', function () {
    if (dom.progressTooltip) dom.progressTooltip.hidden = true;
  });

  dom.btnOpenAnother.onclick = function () {
    dom.fileInput.value = '';
    dom.fileInput.click();
  };
  dom.btnBrowse.onclick = function (e) {
    e.stopPropagation();
    dom.fileInput.value = '';
    dom.fileInput.click();
  };
  dom.btnLoadDemo.onclick = function (e) {
    e.stopPropagation();
    NL.loadDemoBook();
  };
  if (dom.btnWelcomeSettings) dom.btnWelcomeSettings.onclick = function () { if (NL.study) NL.study.openSettingsModal(); };
  if (dom.btnWelcomeBackup) dom.btnWelcomeBackup.onclick = function () { if (NL.study) NL.study.exportFullBackupFile(); };
  if (dom.btnWelcomeRestore) dom.btnWelcomeRestore.onclick = function () { if (NL.study) NL.study.triggerRestoreBackup(); };
  if (dom.btnScannedDismiss) dom.btnScannedDismiss.onclick = function () { if (dom.scannedBanner) dom.scannedBanner.hidden = true; };

  dom.fileInput.onchange = function (e) {
    if (e.target.files && e.target.files[0]) {
      NL.handleFileSelected(e.target.files[0]);
    }
  };

  // Drag-and-drop global (suporta PDF e pacote .nocturna.json em qualquer tela!)
  let dragCounter = 0;
  window.addEventListener('dragenter', function (e) {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
    e.preventDefault();
    dragCounter++;
    if (dom.dropZone) dom.dropZone.classList.add('dragover');
    if (dom.globalDropOverlay) dom.globalDropOverlay.classList.add('active');
  });
  window.addEventListener('dragover', function (e) {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
    e.preventDefault();
  });
  window.addEventListener('dragleave', function () {
    dragCounter = Math.max(0, dragCounter - 1);
    if (dragCounter === 0) {
      if (dom.dropZone) dom.dropZone.classList.remove('dragover');
      if (dom.globalDropOverlay) dom.globalDropOverlay.classList.remove('active');
    }
  });
  window.addEventListener('dragend', function () {
    dragCounter = 0;
    if (dom.dropZone) dom.dropZone.classList.remove('dragover');
    if (dom.globalDropOverlay) dom.globalDropOverlay.classList.remove('active');
  });
  window.addEventListener('dragend', function () {
    dragCounter = 0;
    if (dom.dropZone) dom.dropZone.classList.remove('dragover');
    if (dom.globalDropOverlay) dom.globalDropOverlay.classList.remove('active');
  });
  window.addEventListener('drop', function (e) {
    if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
    e.preventDefault();
    dragCounter = 0;
    if (dom.dropZone) dom.dropZone.classList.remove('dragover');
    if (dom.globalDropOverlay) dom.globalDropOverlay.classList.remove('active');
    NL.handleFileSelected(e.dataTransfer.files[0]);
  });

  // Resize com debounce e re-renderização HiDPI
  let resizeTimer = null;
  window.addEventListener('resize', function () {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      NL.adjustLayoutMode({ rerender: true });
    }, 150);
  });

  NL.zoomIn = zoomIn;
  NL.zoomOut = zoomOut;
  NL.zoomFit = zoomFit;
  NL.toggleFitMode = toggleFitMode;
  NL.cycleViewMode = cycleViewMode;
  NL.toggleSeparateCover = toggleSeparateCover;
  NL.cycleTheme = cycleTheme;
  NL.rotatePages = rotatePages;
  NL.toggleCropMargins = toggleCropMargins;
  NL.toggleReadingRuler = toggleReadingRuler;
  NL.toggleAreaHighlightMode = toggleAreaHighlightMode;
  NL.toggleFocusMode = toggleFocusMode;
  NL.toggleFullscreen = toggleFullscreen;
})();
