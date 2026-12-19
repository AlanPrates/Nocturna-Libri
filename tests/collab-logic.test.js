'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Collab = require('../js/logic/collab-logic.js');

test('createStudyPackage oculta notas privadas por padrão', () => {
  const pkg = Collab.createStudyPackage({
    author: { name: 'Ana', color: '#63b3ed' },
    document: { hash: 'sha256_abc', title: 'Calc.pdf', totalPages: 100 },
    annotations: [
      { id: '1', page: 4, color: 'concept', quote: 'Pública', isPrivate: false, rects: [{ x: 0.1, y: 0.2, w: 0.5, h: 0.05 }] },
      { id: '2', page: 5, color: 'doubt', quote: 'Segredo', isPrivate: true }
    ]
  });
  assert.equal(pkg.format, 'nocturna-study-package');
  assert.equal(pkg.schemaVersion, 1);
  assert.equal(pkg.annotations.length, 1);
  assert.equal(pkg.annotations[0].id, '1');
});

test('parseAndValidatePackage rejeita arquivos inválidos e sanitiza campos', () => {
  assert.equal(Collab.parseAndValidatePackage('não é json').ok, false);
  assert.equal(Collab.parseAndValidatePackage(JSON.stringify({ format: 'outro', schemaVersion: 1 })).ok, false);
  assert.equal(Collab.parseAndValidatePackage(JSON.stringify({ format: 'nocturna-study-package', schemaVersion: 99 })).ok, false);

  const valid = Collab.parseAndValidatePackage(JSON.stringify({
    format: 'nocturna-study-package',
    schemaVersion: 1,
    author: { name: 'João', color: 'not-a-hex' },
    document: { hash: 'sha256_abc', title: 'Calc.pdf', totalPages: 50 },
    annotations: [
      { id: 'ok', page: 2, color: 'invalida', rects: [{ x: -2, y: 0.2, w: 0.4, h: 0.1 }, { x: 0, y: 0, w: 0, h: 0.1 }] },
      { id: 'badpage', page: -5 }
    ]
  }));

  assert.equal(valid.ok, true);
  assert.equal(valid.data.author.color, '#63b3ed');
  assert.equal(valid.data.annotations.length, 1);
  assert.equal(valid.data.annotations[0].color, 'concept');
  assert.equal(valid.data.annotations[0].rects.length, 1);
  assert.equal(valid.data.annotations[0].rects[0].x, 0);
});

test('mergeStudyData mescla autores, replies e preserva agendamento local de flashcard', () => {
  const local = {
    annotations: [
      {
        id: 'a1',
        page: 10,
        note: 'Nota antiga',
        updatedAt: 100,
        replies: [{ id: 'r1', author: 'Ana', text: 'Primeira', createdAt: 10, updatedAt: 10 }]
      }
    ],
    bookmarks: [{ id: 'b1', page: 3, updatedAt: 100 }],
    flashcards: [{
      id: 'f1',
      front: 'Q antiga',
      back: 'A',
      repetitions: 3,
      intervalDays: 14,
      easeFactor: 2.6,
      dueAt: 999999,
      lastReviewedAt: 500,
      updatedAt: 100
    }],
    checklist: []
  };

  const incoming = {
    annotations: [
      {
        id: 'a1',
        page: 10,
        note: 'Nota atualizada',
        updatedAt: 200,
        replies: [
          { id: 'r1', author: 'Ana', text: 'Primeira', createdAt: 10, updatedAt: 10 },
          { id: 'r2', author: 'João', text: 'Resposta!', createdAt: 20, updatedAt: 20 }
        ]
      },
      { id: 'a2', page: 12, note: 'Nova dúvida', updatedAt: 150, replies: [] }
    ],
    bookmarks: [{ id: 'b2', page: 7, updatedAt: 150 }],
    flashcards: [{
      id: 'f1',
      front: 'Q revisada pelo colega',
      back: 'A revisada',
      repetitions: 0,
      intervalDays: 1,
      easeFactor: 2.5,
      dueAt: 100,
      lastReviewedAt: 200,
      updatedAt: 300
    }],
    checklist: [{ id: 'c1', text: 'Cap. 2', done: false, updatedAt: 100 }]
  };

  const res = Collab.mergeStudyData(local, incoming);
  assert.equal(res.stats.annotationsAdded, 1);
  assert.equal(res.stats.annotationsUpdated, 1);
  assert.equal(res.stats.bookmarksAdded, 1);
  assert.equal(res.stats.checklistAdded, 1);

  const mergedA1 = res.data.annotations.find((a) => a.id === 'a1');
  assert.equal(mergedA1.note, 'Nota atualizada');
  assert.equal(mergedA1.replies.length, 2);

  // Mantém progresso SM-2 local do usuário mesmo quando colega atualizou o texto do card
  const mergedF1 = res.data.flashcards.find((c) => c.id === 'f1');
  assert.equal(mergedF1.front, 'Q revisada pelo colega');
  assert.equal(mergedF1.repetitions, 3);
  assert.equal(mergedF1.intervalDays, 14);
});

test('encodeDeepLink e parseDeepLink fazem round-trip seguro', () => {
  const hash = Collab.encodeDeepLink({ doc: 'abcdef12345678901234', page: 42, tag: 'duvida', quote: 'Teorema de Stokes' });
  const parsed = Collab.parseDeepLink(hash);
  assert.deepEqual(parsed, {
    doc: 'abcdef1234567890',
    page: 42,
    tag: 'duvida',
    quote: 'Teorema de Stokes'
  });
  assert.equal(Collab.parseDeepLink('#'), null);
  assert.equal(Collab.parseDeepLink('#secao-simples'), null);
});
