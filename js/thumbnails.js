/* ==========================================================================
   Nocturna Libri - Painel lateral: Miniaturas lazy (IntersectionObserver) + Sumário
   ========================================================================== */
(function () {
  'use strict';

  const NL = window.NL;
  const NLMath = window.NLMath;
  const state = NL.state;
  const dom = NL.dom;

  let thumbObserver = null;
  const thumbQueue = [];
  let activeThumbRenders = 0;
  const MAX_CONCURRENT_THUMBS = 2;
  const renderedThumbPages = new Set();

  function stopThumbnailsWork() {
    if (thumbObserver) {
      thumbObserver.disconnect();
      thumbObserver = null;
    }
    thumbQueue.length = 0;
    renderedThumbPages.clear();
  }

  function pumpThumbQueue() {
    while (activeThumbRenders < MAX_CONCURRENT_THUMBS && thumbQueue.length > 0) {
      const job = thumbQueue.shift();
      if (!state.pdfDoc || state.docGeneration !== job.docGen) continue;
      if (renderedThumbPages.has(job.page)) continue;
      renderedThumbPages.add(job.page);
      activeThumbRenders++;

      (async function (item) {
        try {
          const page = await state.pdfDoc.getPage(item.page);
          if (!state.pdfDoc || state.docGeneration !== item.docGen) return;
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const targetCssW = 112;
          const baseVp = page.getViewport({ scale: 1.0 });
          const scale = (targetCssW / baseVp.width) * dpr;
          const vp = page.getViewport({ scale: scale });
          item.canvas.width = Math.max(1, Math.round(vp.width));
          item.canvas.height = Math.max(1, Math.round(vp.height));
          const ctx = item.canvas.getContext('2d');
          ctx.clearRect(0, 0, item.canvas.width, item.canvas.height);
          const task = page.render({ canvasContext: ctx, viewport: vp });
          await task.promise;
        } catch (e) {
          renderedThumbPages.delete(item.page);
        } finally {
          activeThumbRenders--;
          pumpThumbQueue();
        }
      })(job);
    }
  }

  function generateThumbnails() {
    stopThumbnailsWork();
    if (!dom.thumbnailsGrid) return;
    dom.thumbnailsGrid.innerHTML = '';
    if (!state.pdfDoc) return;

    const docGen = state.docGeneration;
    const frag = document.createDocumentFragment();
    const cards = [];

    for (let i = 1; i <= state.totalPages; i++) {
      const card = document.createElement('div');
      card.className = 'thumbnail-card' + (i === state.currentPage ? ' active' : '');
      card.dataset.page = String(i);
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');
      card.setAttribute('aria-label', 'Ir para a página ' + i);

      const canvas = document.createElement('canvas');
      canvas.className = 'thumb-canvas';
      canvas.width = 112;
      canvas.height = 152;

      const num = document.createElement('span');
      num.className = 'thumb-page-num';
      num.textContent = 'Pág. ' + i;

      card.appendChild(canvas);
      card.appendChild(num);

      const go = (function (pageIdx) {
        return function () {
          NL.goToPage(pageIdx);
          if (window.innerWidth <= 820) {
            closeThumbnails();
          }
        };
      })(i);

      card.addEventListener('click', go);
      NL.makeButtonKeyboardAccessible(card, go);

      frag.appendChild(card);
      cards.push({ card: card, canvas: canvas, page: i });
    }

    dom.thumbnailsGrid.appendChild(frag);

    if (typeof IntersectionObserver !== 'undefined') {
      thumbObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          const p = parseInt(entry.target.dataset.page, 10);
          const canvas = entry.target.querySelector('canvas');
          if (canvas && !renderedThumbPages.has(p)) {
            thumbQueue.push({ page: p, canvas: canvas, docGen: docGen });
          }
          thumbObserver.unobserve(entry.target);
        });
        pumpThumbQueue();
      }, {
        root: dom.thumbnailsGrid,
        rootMargin: '250px 0px 250px 0px'
      });

      cards.forEach(function (c) {
        thumbObserver.observe(c.card);
      });
    } else {
      // Fallback para ambientes sem IntersectionObserver: apenas primeiras 24 páginas
      cards.slice(0, 24).forEach(function (c) {
        thumbQueue.push({ page: c.page, canvas: c.canvas, docGen: docGen });
      });
      pumpThumbQueue();
    }
  }

  async function renderOutline() {
    if (!dom.outlineContainer) return;
    dom.outlineContainer.innerHTML = '';
    if (!state.pdfDoc || typeof state.pdfDoc.getOutline !== 'function') {
      dom.outlineContainer.innerHTML = '<p class="sidebar-empty">Este documento não possui sumário embutido.</p>';
      return;
    }

    const docGen = state.docGeneration;
    try {
      const outline = await state.pdfDoc.getOutline();
      if (state.docGeneration !== docGen) return;
      if (!outline || !outline.length) {
        dom.outlineContainer.innerHTML = '<p class="sidebar-empty">Este documento não possui sumário embutido.</p>';
        return;
      }

      const ul = buildOutlineList(outline, 0);
      dom.outlineContainer.appendChild(ul);
    } catch (e) {
      dom.outlineContainer.innerHTML = '<p class="sidebar-empty">Não foi possível ler o sumário deste PDF.</p>';
    }
  }

  function buildOutlineList(items, depth) {
    const ul = document.createElement('ul');
    ul.className = 'outline-list' + (depth > 0 ? ' outline-nested' : '');

    items.forEach(function (item) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'outline-item-btn';
      btn.style.paddingLeft = (12 + Math.min(depth, 5) * 14) + 'px';
      btn.textContent = item.title || 'Seção sem título';
      btn.addEventListener('click', function () {
        if (item.dest && NL.layers) {
          NL.layers.navigateToDestination(item.dest);
          if (window.innerWidth <= 820) closeThumbnails();
        } else if (item.url && NLMath.isSafeExternalUrl(item.url)) {
          window.open(item.url, '_blank', 'noopener,noreferrer');
        }
      });
      li.appendChild(btn);

      if (Array.isArray(item.items) && item.items.length > 0) {
        li.appendChild(buildOutlineList(item.items, depth + 1));
      }
      ul.appendChild(li);
    });

    return ul;
  }

  function switchSidebarTab(tabName) {
    const valid = ['thumbs', 'outline', 'search', 'bookmarks', 'notes'];
    const tab = valid.indexOf(tabName) !== -1 ? tabName : 'thumbs';
    state.activeSidebarTab = tab;

    const buttons = document.querySelectorAll('.sidebar-tab-btn');
    buttons.forEach(function (b) {
      const active = b.dataset.tab === tab;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    const panes = document.querySelectorAll('.sidebar-pane');
    panes.forEach(function (p) {
      const active = p.dataset.pane === tab;
      p.classList.toggle('active', active);
      p.hidden = !active;
    });

    if (tab === 'search' && dom.searchInput) {
      setTimeout(function () { dom.searchInput.focus(); }, 30);
    } else if (tab === 'notes' && NL.study && NL.study.renderAnnotationsPanel) {
      NL.study.renderAnnotationsPanel();
    } else if (tab === 'bookmarks' && NL.study && NL.study.renderBookmarksPanel) {
      NL.study.renderBookmarksPanel();
    }
  }

  function openThumbnails(tabName) {
    if (tabName) switchSidebarTab(tabName);
    dom.thumbnailsDrawer.classList.add('open');
    dom.drawerBackdrop.classList.add('active');
    if (dom.btnThumbs) dom.btnThumbs.setAttribute('aria-expanded', 'true');
    const active = dom.thumbnailsGrid.querySelector('.thumbnail-card.active');
    if (active && state.activeSidebarTab === 'thumbs') {
      setTimeout(function () {
        active.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }, 120);
    }
  }

  function closeThumbnails() {
    dom.thumbnailsDrawer.classList.remove('open');
    dom.drawerBackdrop.classList.remove('active');
    if (dom.btnThumbs) dom.btnThumbs.setAttribute('aria-expanded', 'false');
  }

  document.querySelectorAll('.sidebar-tab-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      switchSidebarTab(btn.dataset.tab);
    });
  });

  NL.generateThumbnails = generateThumbnails;
  NL.stopThumbnailsWork = stopThumbnailsWork;
  NL.renderOutline = renderOutline;
  NL.switchSidebarTab = switchSidebarTab;
  NL.openThumbnails = openThumbnails;
  NL.closeThumbnails = closeThumbnails;
})();
