/* ==========================================================================
   Nocturna Libri - Gestos, interações e controles
   ========================================================================== */
(function () {
  'use strict';

  const NL = window.NL;
  const state = NL.state;
  const dom = NL.dom;

  let touchStartX = 0;
  let touchStartY = 0;
  let touchStartTime = 0;

  dom.bookStage.addEventListener('touchstart', (e) => {
    if (e.touches.length === 1) {
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      touchStartTime = Date.now();
    }
  }, { passive: true });

  dom.bookStage.addEventListener('touchend', (e) => {
    if (e.changedTouches.length === 1) {
      const deltaX = e.changedTouches[0].clientX - touchStartX;
      const deltaY = e.changedTouches[0].clientY - touchStartY;
      const elapsed = Date.now() - touchStartTime;

      if (elapsed < 500 && Math.abs(deltaX) > 40 && Math.abs(deltaX) > Math.abs(deltaY)) {
        if (deltaX < 0) {
          NL.turnPageNext();
        } else {
          NL.turnPagePrev();
        }
      }
    }
  }, { passive: true });

  dom.pageRight.addEventListener('click', (e) => {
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

  dom.pageLeft.addEventListener('click', () => {
    NL.turnPagePrev();
  });

  window.addEventListener('keydown', (e) => {
    if (document.activeElement === dom.inputJumpPage) {
      if (e.key === 'Enter') {
        const val = parseInt(dom.inputJumpPage.value, 10);
        if (!isNaN(val)) NL.goToPage(val);
        dom.quickJumpPopover.classList.remove('active');
      }
      return;
    }

    if (e.key === 'ArrowRight' || e.key === 'PageDown') {
      NL.turnPageNext();
    } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
      NL.turnPagePrev();
    } else if (e.key === 'Escape') {
      if (dom.resumeDialog.classList.contains('show')) {
        dom.resumeDialog.classList.remove('show');
      } else if (dom.thumbnailsDrawer.classList.contains('open')) {
        NL.closeThumbnails();
      } else if (state.isFocusMode) {
        toggleFocusMode();
      }
    }
  });

  window.addEventListener('wheel', (e) => {
    if (e.ctrlKey) {
      e.preventDefault();
      if (e.deltaY < 0) {
        zoomIn();
      } else {
        zoomOut();
      }
    }
  }, { passive: false });

  let hideControlTimer;
  window.addEventListener('mousemove', () => {
    if (state.isFocusMode) {
      dom.controlBarWrapper.style.opacity = '1';
      clearTimeout(hideControlTimer);
      hideControlTimer = setTimeout(() => {
        if (state.isFocusMode) dom.controlBarWrapper.style.opacity = '0.15';
      }, 2500);
    }
  });

  function zoomIn() {
    state.zoom = Math.min(2.2, state.zoom + 0.15);
    NL.applyZoom();
  }

  function zoomOut() {
    state.zoom = Math.max(0.6, state.zoom - 0.15);
    NL.applyZoom();
  }

  function zoomFit() {
    state.zoom = 1.0;
    NL.fitBookToWindow();
  }

  function toggleFocusMode() {
    state.isFocusMode = !state.isFocusMode;
    document.body.classList.toggle('focus-mode', state.isFocusMode);
    NL.savePreferences();
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }

  dom.btnPrev.onclick = NL.turnPagePrev;
  dom.btnNext.onclick = NL.turnPageNext;
  dom.btnZoomIn.onclick = zoomIn;
  dom.btnZoomOut.onclick = zoomOut;
  dom.btnZoomFit.onclick = zoomFit;
  dom.btnFocusMode.onclick = toggleFocusMode;
  dom.btnFullscreen.onclick = toggleFullscreen;
  dom.btnThumbs.onclick = NL.openThumbnails;
  dom.btnCloseThumbs.onclick = NL.closeThumbnails;
  dom.drawerBackdrop.onclick = NL.closeThumbnails;

  dom.btnJumpDialog.onclick = (e) => {
    e.stopPropagation();
    dom.quickJumpPopover.classList.toggle('active');
    if (dom.quickJumpPopover.classList.contains('active')) {
      dom.inputJumpPage.focus();
      dom.inputJumpPage.select();
    }
  };

  dom.btnJumpGo.onclick = () => {
    const val = parseInt(dom.inputJumpPage.value, 10);
    if (!isNaN(val)) NL.goToPage(val);
    dom.quickJumpPopover.classList.remove('active');
  };

  document.addEventListener('click', (e) => {
    if (!dom.btnJumpDialog.contains(e.target) && !dom.quickJumpPopover.contains(e.target)) {
      dom.quickJumpPopover.classList.remove('active');
    }
  });

  dom.progressTrack.onclick = (e) => {
    const rect = dom.progressTrack.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    const target = Math.ceil(ratio * state.totalPages);
    NL.goToPage(target);
  };

  dom.btnOpenAnother.onclick = () => {
    dom.fileInput.value = '';
    dom.fileInput.click();
  };

  dom.btnBrowse.onclick = (e) => {
    e.stopPropagation();
    dom.fileInput.click();
  };

  dom.btnLoadDemo.onclick = (e) => {
    e.stopPropagation();
    NL.loadDemoBook();
  };

  dom.dropZone.onclick = () => {
    dom.fileInput.click();
  };

  dom.fileInput.onchange = (e) => {
    if (e.target.files && e.target.files[0]) {
      NL.handleFileSelected(e.target.files[0]);
    }
  };

  ['dragenter', 'dragover'].forEach((eventName) => {
    dom.dropZone.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dom.dropZone.classList.add('dragover');
    });
  });

  ['dragleave', 'drop'].forEach((eventName) => {
    dom.dropZone.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dom.dropZone.classList.remove('dragover');
    });
  });

  dom.dropZone.addEventListener('drop', (e) => {
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      NL.handleFileSelected(e.dataTransfer.files[0]);
    }
  });

  window.addEventListener('resize', () => {
    NL.adjustLayoutMode();
  });
})();
