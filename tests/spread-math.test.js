'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const NLMath = require('../js/logic/spread-math.js');

test('getSpread com capa isolada (modo livro)', () => {
  assert.deepEqual(NLMath.getSpread(1, 8, true, true), { left: 0, right: 1, primary: 1 });
  assert.deepEqual(NLMath.getSpread(2, 8, true, true), { left: 2, right: 3, primary: 2 });
  assert.deepEqual(NLMath.getSpread(3, 8, true, true), { left: 2, right: 3, primary: 2 });
  assert.deepEqual(NLMath.getSpread(8, 8, true, true), { left: 8, right: 0, primary: 8 });
});

test('getSpread sem capa isolada (modo slides/provas)', () => {
  assert.deepEqual(NLMath.getSpread(1, 8, true, false), { left: 1, right: 2, primary: 1 });
  assert.deepEqual(NLMath.getSpread(2, 8, true, false), { left: 1, right: 2, primary: 1 });
  assert.deepEqual(NLMath.getSpread(7, 8, true, false), { left: 7, right: 8, primary: 7 });
  assert.deepEqual(NLMath.getSpread(7, 7, true, false), { left: 7, right: 0, primary: 7 });
});

test('getNextPage e getPrevPage respeitam spreads e limites', () => {
  assert.equal(NLMath.getNextPage(1, 8, true, true), 2);
  assert.equal(NLMath.getNextPage(2, 8, true, true), 4);
  assert.equal(NLMath.getNextPage(3, 8, true, true), 4);
  assert.equal(NLMath.getNextPage(8, 8, true, true), 8);

  assert.equal(NLMath.getPrevPage(1, 8, true, true), 1);
  assert.equal(NLMath.getPrevPage(2, 8, true, true), 1);
  assert.equal(NLMath.getPrevPage(3, 8, true, true), 1);
  assert.equal(NLMath.getPrevPage(5, 8, true, true), 2);

  // Modo página única
  assert.equal(NLMath.getNextPage(2, 8, false, true), 3);
  assert.equal(NLMath.getPrevPage(2, 8, false, true), 1);
});

test('formatPageCounter mostra intervalo em página dupla', () => {
  assert.equal(NLMath.formatPageCounter(1, 8, true, true), 'Página 1 de 8');
  assert.equal(NLMath.formatPageCounter(2, 8, true, true), 'Páginas 2–3 de 8');
  assert.equal(NLMath.formatPageCounter(8, 8, true, true), 'Página 8 de 8');
  assert.equal(NLMath.formatPageCounter(2, 8, false, true), 'Página 2 de 8');
  assert.equal(NLMath.formatPageCounter(1, 0, true, true), 'Sem páginas');
});

test('computeFitDimensions suporta ajuste página e largura', () => {
  const fitPage = NLMath.computeFitDimensions(595, 842, 1200, 700, true, 'page');
  assert.ok(fitPage.totalWidth <= 1200);
  assert.ok(fitPage.height <= 700);
  assert.equal(fitPage.singleWidth, fitPage.totalWidth / 2);

  const fitWidth = NLMath.computeFitDimensions(595, 842, 900, 500, false, 'width');
  assert.equal(fitWidth.singleWidth, 900);
  assert.ok(fitWidth.height > 500);
});

test('normalizeRotation e getRotatedDimensions', () => {
  assert.equal(NLMath.normalizeRotation(-90), 270);
  assert.equal(NLMath.normalizeRotation(450), 90);
  assert.deepEqual(NLMath.getRotatedDimensions(595, 842, 90), { width: 842, height: 595 });
  assert.deepEqual(NLMath.getRotatedDimensions(595, 842, 180), { width: 595, height: 842 });
});

test('normalizeCopiedText junta palavras hifenizadas e limpa espaços', () => {
  const input = 'Um estu-\ndo dirigido   de\ncálculo.\n\nSegundo parágrafo.';
  assert.equal(NLMath.normalizeCopiedText(input), 'Um estudo dirigido de cálculo.\n\nSegundo parágrafo.');
});

test('findSearchMatches é insensível a acentos e caixa e gera snippets', () => {
  const pages = [
    { page: 1, text: 'Introdução à derivação e integração numérica.' },
    { page: 2, text: 'Outro capítulo sobre derivadas parciais.' }
  ];
  const res = NLMath.findSearchMatches(pages, 'derivacao');
  assert.equal(res.length, 1);
  assert.equal(res[0].page, 1);
  assert.equal(res[0].matchText, 'derivação');

  const res2 = NLMath.findSearchMatches(pages, 'deriv');
  assert.equal(res2.length, 2);
});

test('isSafeExternalUrl bloqueia javascript: e data:', () => {
  assert.equal(NLMath.isSafeExternalUrl('https://example.com/artigo'), true);
  assert.equal(NLMath.isSafeExternalUrl('http://example.com'), true);
  assert.equal(NLMath.isSafeExternalUrl('mailto:colega@example.com'), true);
  assert.equal(NLMath.isSafeExternalUrl('javascript:alert(1)'), false);
  assert.equal(NLMath.isSafeExternalUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(NLMath.isSafeExternalUrl('not-a-url'), false);
});
