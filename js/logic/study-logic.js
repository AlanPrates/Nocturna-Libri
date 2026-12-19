/* ==========================================================================
   Nocturna Libri - Lógica de estudo (SM-2, sanitização e exportação) - UMD
   ========================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.NLStudyLogic = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const HIGHLIGHT_COLORS = {
    concept: { id: 'concept', label: 'Conceito', hex: '#f4d35e', bg: 'rgba(244, 211, 94, 0.34)' },
    formula: { id: 'formula', label: 'Fórmula / Exemplo', hex: '#63b3ed', bg: 'rgba(99, 179, 237, 0.30)' },
    doubt: { id: 'doubt', label: 'Dúvida', hex: '#f687b3', bg: 'rgba(246, 135, 179, 0.32)' },
    important: { id: 'important', label: 'Importante / Prova', hex: '#fc8181', bg: 'rgba(252, 129, 129, 0.30)' },
    quote: { id: 'quote', label: 'Citação', hex: '#68d391', bg: 'rgba(104, 211, 145, 0.30)' }
  };

  const ANNOTATION_STATUSES = ['open', 'answered', 'summary', 'exam'];

  const DAY_MS = 24 * 60 * 60 * 1000;

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Converte Markdown simples em HTML seguro (escape total antes de aplicar tags permitidas).
   */
  function renderSafeMarkdown(text) {
    const escaped = escapeHtml(text || '');
    const lines = escaped.split(/\r?\n/);
    const out = [];
    let inList = false;

    for (let i = 0; i < lines.length; i++) {
      let line = lines[i];
      if (/^\s*[-*]\s+/.test(line)) {
        if (!inList) {
          out.push('<ul>');
          inList = true;
        }
        line = line.replace(/^\s*[-*]\s+/, '');
        out.push('<li>' + applyInlineMarkdown(line) + '</li>');
      } else {
        if (inList) {
          out.push('</ul>');
          inList = false;
        }
        if (line.trim() === '') {
          out.push('<br>');
        } else {
          out.push('<p>' + applyInlineMarkdown(line) + '</p>');
        }
      }
    }
    if (inList) out.push('</ul>');
    return out.join('');
  }

  function applyInlineMarkdown(escapedLine) {
    return escapedLine
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>');
  }

  /**
   * Algoritmo SM-2 de revisão espaçada.
   * quality: 0 (Errei), 1 (Difícil), 2 (Bom), 3 (Fácil)
   */
  function reviewFlashcardSM2(card, quality, nowMs) {
    const now = typeof nowMs === 'number' ? nowMs : Date.now();
    const prev = card || {};
    let reps = Number.isFinite(prev.repetitions) ? prev.repetitions : 0;
    let interval = Number.isFinite(prev.intervalDays) ? prev.intervalDays : 0;
    let ease = Number.isFinite(prev.easeFactor) ? prev.easeFactor : 2.5;
    const q = Math.max(0, Math.min(3, Math.floor(quality)));
    // Mapeia 0..3 -> escala SM-2 (1, 3, 4, 5)
    const smQuality = q === 0 ? 1 : q === 1 ? 3 : q === 2 ? 4 : 5;

    if (smQuality < 3) {
      reps = 0;
      interval = 1;
    } else {
      if (reps === 0) {
        interval = 1;
      } else if (reps === 1) {
        interval = 6;
      } else {
        interval = Math.round(interval * ease);
      }
      if (q === 3) {
        interval = Math.round(interval * 1.3);
      } else if (q === 1) {
        interval = Math.max(1, Math.round(interval * 0.8));
      }
      reps += 1;
    }

    ease = ease + (0.1 - (5 - smQuality) * (0.08 + (5 - smQuality) * 0.02));
    ease = Math.max(1.3, Math.round(ease * 100) / 100);

    return Object.assign({}, prev, {
      repetitions: reps,
      intervalDays: Math.max(1, interval),
      easeFactor: ease,
      dueAt: now + Math.max(1, interval) * DAY_MS,
      lastReviewedAt: now,
      updatedAt: now
    });
  }

  function isCardDue(card, nowMs) {
    const now = typeof nowMs === 'number' ? nowMs : Date.now();
    if (!card || card.deleted) return false;
    return !card.dueAt || card.dueAt <= now;
  }

  function formatCitation(quote, title, page, style) {
    const cleanQuote = String(quote || '').trim();
    const cleanTitle = String(title || 'Documento').replace(/\.pdf$/i, '').trim();
    const p = Math.max(1, Math.floor(page || 1));
    if (style === 'abnt') {
      return '“' + cleanQuote + '” (' + cleanTitle.toUpperCase() + ', p. ' + p + ').';
    }
    return '“' + cleanQuote + '” — ' + cleanTitle + ', p. ' + p;
  }

  function sanitizeTsvCell(val) {
    return String(val == null ? '' : val)
      .replace(/\t/g, ' ')
      .replace(/\r?\n/g, '<br>');
  }

  function exportFlashcardsToAnkiTsv(cards, docTitle) {
    const active = (cards || []).filter(function (c) { return c && !c.deleted; });
    const lines = [
      '#separator:tab',
      '#html:true',
      '#tags column:3'
    ];
    const baseTag = String(docTitle || 'nocturna')
      .replace(/\.pdf$/i, '')
      .replace(/[^a-zA-Z0-9À-ÖØ-öø-ÿ_-]+/g, '_');

    for (let i = 0; i < active.length; i++) {
      const c = active[i];
      const front = sanitizeTsvCell(c.front || '');
      const backRaw = (c.back || '') + (c.page ? '\n\n(Fonte: p. ' + c.page + ')' : '');
      const back = sanitizeTsvCell(backRaw);
      const tags = ['nocturna', baseTag].concat(Array.isArray(c.tags) ? c.tags : [])
        .map(function (t) { return String(t).replace(/\s+/g, '_'); })
        .filter(Boolean)
        .join(' ');
      lines.push(front + '\t' + back + '\t' + tags);
    }
    return lines.join('\n');
  }

  function exportAnnotationsToMarkdown(meta, annotations, bookmarks, checklist) {
    const title = (meta && meta.title) ? meta.title.replace(/\.pdf$/i, '') : 'Documento';
    const lines = [];
    lines.push('# Caderno de Estudo — ' + title);
    lines.push('');
    lines.push('- **Exportado em:** ' + new Date().toLocaleDateString('pt-BR'));
    if (meta && meta.totalPages) lines.push('- **Páginas:** ' + meta.totalPages);
    if (meta && meta.hash) lines.push('- **ID (SHA-256 curto):** `' + String(meta.hash).slice(0, 12) + '`');
    lines.push('');

    const activeChecklist = (checklist || []).filter(function (item) { return item && !item.deleted; });
    if (activeChecklist.length > 0) {
      lines.push('## Roteiro de Leitura');
      lines.push('');
      for (let i = 0; i < activeChecklist.length; i++) {
        const item = activeChecklist[i];
        lines.push('- [' + (item.done ? 'x' : ' ') + '] ' + item.text + (item.pageRange ? ' (' + item.pageRange + ')' : ''));
      }
      lines.push('');
    }

    const activeBookmarks = (bookmarks || []).filter(function (b) { return b && !b.deleted; })
      .sort(function (a, b) { return a.page - b.page; });
    if (activeBookmarks.length > 0) {
      lines.push('## Marcadores');
      lines.push('');
      for (let i = 0; i < activeBookmarks.length; i++) {
        const bm = activeBookmarks[i];
        lines.push('- **Pág. ' + bm.page + '**' + (bm.label ? ': ' + bm.label : ''));
      }
      lines.push('');
    }

    const activeAnn = (annotations || []).filter(function (a) { return a && !a.deleted; })
      .sort(function (a, b) {
        if (a.page !== b.page) return a.page - b.page;
        return (a.createdAt || 0) - (b.createdAt || 0);
      });

    lines.push('## Grifos e Anotações (' + activeAnn.length + ')');
    lines.push('');

    let lastPage = -1;
    const statusLabel = {
      open: 'Dúvida em aberto',
      answered: 'Respondida',
      summary: 'Resumo',
      exam: 'Cai na prova'
    };

    for (let i = 0; i < activeAnn.length; i++) {
      const a = activeAnn[i];
      if (a.page !== lastPage) {
        lines.push('### Página ' + a.page);
        lines.push('');
        lastPage = a.page;
      }
      const colorInfo = HIGHLIGHT_COLORS[a.color] || HIGHLIGHT_COLORS.concept;
      const metaParts = [colorInfo.label];
      if (a.author) metaParts.push(a.author);
      if (a.status && statusLabel[a.status]) metaParts.push(statusLabel[a.status]);
      if (a.isPrivate) metaParts.push('Privada');
      lines.push('**[' + metaParts.join(' · ') + ']**');
      if (a.quote) {
        lines.push('> ' + String(a.quote).replace(/\n+/g, '\n> '));
      }
      if (a.note) {
        lines.push('');
        lines.push(a.note);
      }
      if (Array.isArray(a.replies) && a.replies.length > 0) {
        lines.push('');
        for (let r = 0; r < a.replies.length; r++) {
          const rep = a.replies[r];
          if (rep && !rep.deleted) {
            lines.push('- **' + (rep.author || 'Colega') + ':** ' + rep.text);
          }
        }
      }
      lines.push('');
    }

    return lines.join('\n');
  }

  function exportPrintableHtml(meta, annotations, bookmarks, checklist) {
    const title = (meta && meta.title) ? meta.title.replace(/\.pdf$/i, '') : 'Documento';
    const activeAnn = (annotations || []).filter(function (a) { return a && !a.deleted; })
      .sort(function (a, b) { return a.page - b.page || (a.createdAt || 0) - (b.createdAt || 0); });
    const activeBookmarks = (bookmarks || []).filter(function (b) { return b && !b.deleted; })
      .sort(function (a, b) { return a.page - b.page; });
    const activeChecklist = (checklist || []).filter(function (item) { return item && !item.deleted; });

    const cardsHtml = activeAnn.map(function (a) {
      const color = HIGHLIGHT_COLORS[a.color] || HIGHLIGHT_COLORS.concept;
      const repliesHtml = (a.replies || []).filter(function (r) { return r && !r.deleted; }).map(function (r) {
        return '<div class="reply"><strong>' + escapeHtml(r.author || 'Colega') + ':</strong> ' + escapeHtml(r.text || '') + '</div>';
      }).join('');
      return (
        '<article class="ann" style="border-left-color:' + color.hex + '">' +
        '<div class="meta">Pág. ' + escapeHtml(a.page) + ' · ' + escapeHtml(color.label) +
        (a.author ? ' · ' + escapeHtml(a.author) : '') +
        (a.status ? ' · ' + escapeHtml(a.status) : '') + '</div>' +
        (a.quote ? '<blockquote>' + escapeHtml(a.quote) + '</blockquote>' : '') +
        (a.note ? '<div class="note">' + renderSafeMarkdown(a.note) + '</div>' : '') +
        repliesHtml +
        '</article>'
      );
    }).join('');

    const bmHtml = activeBookmarks.length
      ? '<h2>Marcadores</h2><ul>' + activeBookmarks.map(function (b) {
        return '<li><strong>Pág. ' + escapeHtml(b.page) + '</strong>' + (b.label ? ': ' + escapeHtml(b.label) : '') + '</li>';
      }).join('') + '</ul>'
      : '';

    const checkHtml = activeChecklist.length
      ? '<h2>Roteiro de Leitura</h2><ul>' + activeChecklist.map(function (c) {
        return '<li>' + (c.done ? '☑ ' : '☐ ') + escapeHtml(c.text) + (c.pageRange ? ' (' + escapeHtml(c.pageRange) + ')' : '') + '</li>';
      }).join('') + '</ul>'
      : '';

    return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8">' +
      '<title>Guia de Estudo - ' + escapeHtml(title) + '</title>' +
      '<style>' +
      'body{font-family:Georgia,serif;max-width:820px;margin:32px auto;padding:0 20px;color:#221610;line-height:1.55}' +
      'h1{border-bottom:2px solid #cfa863;padding-bottom:8px}h2{margin-top:28px;color:#4a2b1d}' +
      '.ann{border-left:4px solid #cfa863;padding:8px 14px;margin:14px 0;background:#faf6ee;page-break-inside:avoid}' +
      '.meta{font-family:system-ui,sans-serif;font-size:.8rem;color:#6a5342;margin-bottom:4px}' +
      'blockquote{margin:6px 0;padding-left:10px;border-left:2px solid #d8cbb5;font-style:italic}' +
      '.note p{margin:4px 0}.reply{margin-top:6px;padding-top:6px;border-top:1px dashed #d8cbb5;font-size:.92rem}' +
      '@media print{body{margin:0}.ann{background:#fff}}' +
      '</style></head><body>' +
      '<h1>Guia de Estudo — ' + escapeHtml(title) + '</h1>' +
      '<p>Exportado em ' + escapeHtml(new Date().toLocaleDateString('pt-BR')) +
      (meta && meta.totalPages ? ' · ' + escapeHtml(meta.totalPages) + ' páginas' : '') + '</p>' +
      checkHtml + bmHtml +
      '<h2>Grifos e Anotações (' + activeAnn.length + ')</h2>' +
      (cardsHtml || '<p>Sem anotações registradas.</p>') +
      '</body></html>';
  }

  return {
    HIGHLIGHT_COLORS: HIGHLIGHT_COLORS,
    ANNOTATION_STATUSES: ANNOTATION_STATUSES,
    DAY_MS: DAY_MS,
    escapeHtml: escapeHtml,
    renderSafeMarkdown: renderSafeMarkdown,
    reviewFlashcardSM2: reviewFlashcardSM2,
    isCardDue: isCardDue,
    formatCitation: formatCitation,
    exportFlashcardsToAnkiTsv: exportFlashcardsToAnkiTsv,
    exportAnnotationsToMarkdown: exportAnnotationsToMarkdown,
    exportPrintableHtml: exportPrintableHtml
  };
});
