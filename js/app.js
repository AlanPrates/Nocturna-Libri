/* ==========================================================================
   Nocturna Libri - Bootstrap principal e registro do Service Worker (PWA)
   Ordem de carregamento em index.html:
     1. js/vendor/pdf.min.js       -> PDF.js (worker carregado sob demanda)
     2. js/logic/spread-math.js    -> Matemática de spreads, zoom e busca (UMD)
     3. js/logic/study-logic.js    -> SM-2, markdown seguro e exportações (UMD)
     4. js/logic/collab-logic.js   -> .nocturna.json, merge e deep links (UMD)
     5. js/fingerprint.js          -> Fingerprint SHA-256
     6. js/storage.js              -> IndexedDB + backup + migração localStorage
     7. js/core.js                 -> Estado, eventos, DOM, modais e toasts
     8. js/layers.js               -> textLayer, links seguros, grifos e área
     9. js/render.js               -> Renderizador HiDPI + cache LRU
    10. js/layout.js               -> Modos dupla/única/contínuo, zoom e pan
    11. js/page-turn.js            -> Animação 3D sincronizada via animationend
    12. js/thumbnails.js           -> Miniaturas lazy (IntersectionObserver) + Sumário
    13. js/search.js               -> Busca full-text e detecção de PDF escaneado
    14. js/study.js                -> Biblioteca, notas, flashcards, Pomodoro e TTS
    15. js/collab.js               -> Pacotes .nocturna.json, filtros e monitoria
    16. js/loader.js               -> Carregamento de PDFs, senha e demo
    17. js/controls.js             -> Atalhos, gestos, drag-and-drop e controles
    18. js/app.js                  -> Inicialização da aplicação e PWA
   ========================================================================== */
(function () {
  'use strict';

  const NL = window.NL;
  const state = NL.state;
  const dom = NL.dom;

  async function init() {
    if (NL.storage) {
      const settings = await NL.storage.getSettings();
      state.settings = settings;
      state.viewMode = settings.viewMode || 'double';
      state.separateCover = typeof settings.separateCover === 'boolean' ? settings.separateCover : true;
      state.fitMode = settings.fitMode || 'page';
      state.cropMargins = Boolean(settings.cropMargins);
      state.readingRuler = Boolean(settings.readingRuler);
      NL.applyTheme(settings.theme || 'cream');
      document.body.classList.toggle('reading-ruler-on', state.readingRuler);
    } else {
      NL.applyTheme('cream');
    }

    if (NL.study && NL.study.renderLibrary) {
      await NL.study.renderLibrary();
    }

    if (state.pendingDeepLink && state.pendingDeepLink.page) {
      NL.showToast('Link de estudo detectado (pág. ' + state.pendingDeepLink.page + '). Abra o PDF correspondente para ir direto!', 'info', 6000);
    }

    registerServiceWorker();
  }

  function registerServiceWorker() {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const isHttp = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (!isHttp) return;

    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').then(function (reg) {
        reg.addEventListener('updatefound', function () {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', function () {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              showUpdateBanner(installing);
            }
          });
        });
      }).catch(function () {});
    });
  }

  function showUpdateBanner(waitingWorker) {
    if (!dom.updateBanner) return;
    dom.updateBanner.hidden = false;
    if (dom.btnUpdateReload) {
      dom.btnUpdateReload.onclick = function () {
        waitingWorker.postMessage({ type: 'SKIP_WAITING' });
        navigator.serviceWorker.addEventListener('controllerchange', function () {
          window.location.reload();
        }, { once: true });
      };
    }
    if (dom.btnUpdateDismiss) {
      dom.btnUpdateDismiss.onclick = function () {
        dom.updateBanner.hidden = true;
      };
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
