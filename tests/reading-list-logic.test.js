'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const RL = require('../js/logic/reading-list-logic.js');

test('createReadingListPackage filtra inválidos e remove coverDataUrl pesado', () => {
  const pkg = RL.createReadingListPackage([
    {
      hash: 'sha256_111',
      title: 'Cálculo I.pdf',
      author: 'Guidorizzi',
      status: 'later',
      lastPage: 42,
      totalPages: 400,
      tags: ['Matemática', 'Prova 1'],
      notes: 'Parei nos limites laterais',
      coverDataUrl: 'data:image/jpeg;base64,AAAA'
    },
    { hash: '', title: 'Sem hash' }
  ], 'Semestre 1');

  assert.equal(pkg.format, 'nocturna-reading-list');
  assert.equal(pkg.schemaVersion, 1);
  assert.equal(pkg.name, 'Semestre 1');
  assert.equal(pkg.books.length, 1);
  assert.equal(pkg.books[0].status, 'later');
  assert.equal(pkg.books[0].coverDataUrl, undefined);
});

test('parseAndValidateReadingList rejeita inválidos e normaliza status/páginas', () => {
  assert.equal(RL.parseAndValidateReadingList('inválido').ok, false);
  assert.equal(RL.parseAndValidateReadingList(JSON.stringify({ format: 'outro', schemaVersion: 1, books: [] })).ok, false);
  assert.equal(RL.parseAndValidateReadingList(JSON.stringify({ format: 'nocturna-reading-list', schemaVersion: 2, books: [] })).ok, false);

  const ok = RL.parseAndValidateReadingList(JSON.stringify({
    format: 'nocturna-reading-list',
    schemaVersion: 1,
    books: [
      { hash: 'plan_1', title: 'Álgebra Linear', status: 'inexistente', lastPage: 500, totalPages: 200, isPlanned: true }
    ]
  }));
  assert.equal(ok.ok, true);
  assert.equal(ok.data.books[0].status, 'reading');
  assert.equal(ok.data.books[0].lastPage, 200);
  assert.equal(ok.data.books[0].isPlanned, true);
});

test('mergeReadingLists preserva capa local, une tags e mantém maior progresso', () => {
  const local = [
    {
      hash: 'sha256_a',
      title: 'Física I',
      status: 'reading',
      lastPage: 35,
      totalPages: 300,
      tags: ['Física'],
      coverDataUrl: 'data:image/jpeg;base64,CAPA',
      updatedAt: 100
    }
  ];
  const incoming = [
    {
      hash: 'sha256_a',
      title: 'Física I',
      status: 'review',
      lastPage: 20,
      totalPages: 300,
      tags: ['Prova 1'],
      updatedAt: 200
    },
    {
      hash: 'plan_b',
      title: 'Sistemas Operacionais',
      status: 'later',
      lastPage: 1,
      totalPages: 500,
      tags: ['CC'],
      isPlanned: true,
      updatedAt: 150
    }
  ];

  const res = RL.mergeReadingLists(local, incoming);
  assert.equal(res.added, 1);
  assert.equal(res.updated, 1);
  assert.equal(res.books.length, 2);

  const fisica = res.books.find((b) => b.hash === 'sha256_a');
  assert.equal(fisica.status, 'review');
  assert.equal(fisica.lastPage, 35);
  assert.equal(fisica.coverDataUrl, 'data:image/jpeg;base64,CAPA');
  assert.deepEqual(fisica.tags, ['Física', 'Prova 1']);
});
