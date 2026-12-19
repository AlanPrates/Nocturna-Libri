'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Study = require('../js/logic/study-logic.js');

test('renderSafeMarkdown escapa XSS e mantém formatação básica', () => {
  const out = Study.renderSafeMarkdown('<img src=x onerror=alert(1)> **forte** *italico* `x^2`\n- item 1\n- item 2');
  assert.equal(out.includes('<img'), false);
  assert.equal(out.includes('&lt;img'), true);
  assert.equal(out.includes('<strong>forte</strong>'), true);
  assert.equal(out.includes('<em>italico</em>'), true);
  assert.equal(out.includes('<code>x^2</code>'), true);
  assert.equal(out.includes('<ul><li>item 1</li><li>item 2</li></ul>'), true);
});

test('reviewFlashcardSM2 agenda revisões e reseta ao errar', () => {
  const t0 = 1_700_000_000_000;
  const c1 = Study.reviewFlashcardSM2({ repetitions: 0, intervalDays: 0, easeFactor: 2.5 }, 2, t0);
  assert.equal(c1.repetitions, 1);
  assert.equal(c1.intervalDays, 1);
  assert.equal(c1.dueAt, t0 + Study.DAY_MS);

  const c2 = Study.reviewFlashcardSM2(c1, 2, t0);
  assert.equal(c2.repetitions, 2);
  assert.equal(c2.intervalDays, 6);

  const c3 = Study.reviewFlashcardSM2(c2, 3, t0);
  assert.ok(c3.intervalDays > 6);
  assert.equal(c3.repetitions, 3);

  const cFail = Study.reviewFlashcardSM2(c3, 0, t0);
  assert.equal(cFail.repetitions, 0);
  assert.equal(cFail.intervalDays, 1);
  assert.ok(cFail.easeFactor >= 1.3);
});

test('isCardDue identifica cards pendentes e ignora deletados', () => {
  const now = 1_700_000_000_000;
  assert.equal(Study.isCardDue({ dueAt: now - 1000, deleted: false }, now), true);
  assert.equal(Study.isCardDue({ dueAt: now + 5000, deleted: false }, now), false);
  assert.equal(Study.isCardDue({ dueAt: now - 1000, deleted: true }, now), false);
});

test('formatCitation suporta estilo padrão e ABNT', () => {
  assert.equal(Study.formatCitation('Penso, logo existo.', 'Meditacoes.pdf', 12, 'default'), '“Penso, logo existo.” — Meditacoes, p. 12');
  assert.equal(Study.formatCitation('Penso, logo existo.', 'Meditacoes.pdf', 12, 'abnt'), '“Penso, logo existo.” (MEDITACOES, p. 12).');
});

test('exportFlashcardsToAnkiTsv sanitiza tabs/quebras e ignora deletados', () => {
  const tsv = Study.exportFlashcardsToAnkiTsv([
    { front: 'Q1\tA', back: 'Linha 1\nLinha 2', page: 5, tags: ['prova 1'], deleted: false },
    { front: 'Removido', back: 'x', deleted: true }
  ], 'Cálculo I.pdf');

  assert.equal(tsv.includes('Removido'), false);
  const rows = tsv.split('\n');
  assert.equal(rows[0], '#separator:tab');
  assert.equal(rows.length, 4);
  const cols = rows[3].split('\t');
  assert.equal(cols.length, 3);
  assert.equal(cols[0], 'Q1 A');
  assert.ok(cols[1].includes('Linha 1<br>Linha 2'));
  assert.ok(cols[2].includes('prova_1'));
});

test('exportAnnotationsToMarkdown e exportPrintableHtml escapam HTML corretamente', () => {
  const meta = { title: 'Apostila.pdf', totalPages: 20, hash: 'sha256_1234567890abcdef' };
  const anns = [{
    id: 'a1',
    page: 3,
    color: 'doubt',
    status: 'open',
    author: 'Ana',
    quote: 'Trecho <script>alert(1)</script>',
    note: 'Revisar **antes** da prova',
    replies: [{ author: 'João', text: 'Explicação', deleted: false }],
    deleted: false
  }];
  const bms = [{ id: 'b1', page: 2, label: 'Definição', deleted: false }];
  const chk = [{ id: 'c1', text: 'Cap. 1', pageRange: '1–10', done: true, deleted: false }];

  const md = Study.exportAnnotationsToMarkdown(meta, anns, bms, chk);
  assert.ok(md.includes('# Caderno de Estudo — Apostila'));
  assert.ok(md.includes('- [x] Cap. 1 (1–10)'));
  assert.ok(md.includes('**Pág. 2**: Definição'));
  assert.ok(md.includes('**João:** Explicação'));

  const html = Study.exportPrintableHtml(meta, anns, bms, chk);
  assert.equal(html.includes('<script>'), false);
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('<strong>antes</strong>'));
});
