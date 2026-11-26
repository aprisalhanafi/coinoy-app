import test from 'node:test';
import assert from 'node:assert/strict';
import { guessAccountKind } from '../domain/preview/ledger.js';

test('a new account type is guessed from its everyday name', () => {
  assert.equal(guessAccountKind('BCA'), 'Bank');
  assert.equal(guessAccountKind('GoPay'), 'Dompet digital');
  assert.equal(guessAccountKind('Shopee Pay'), 'Dompet digital');
  assert.equal(guessAccountKind('Dompet'), 'Kas');
  assert.equal(guessAccountKind('Uang tunai'), 'Kas');
  assert.equal(guessAccountKind('Tabungan Mandiri'), 'Tabungan');
  assert.equal(guessAccountKind('Kartu kredit BNI'), 'Kartu kredit');
  assert.equal(guessAccountKind('Danamon'), 'Bank');
});

test('short names inside longer words do not change the guess', () => {
  assert.equal(guessAccountKind('Dana darurat BCA'), 'Dompet digital');
  assert.equal(guessAccountKind('Kasbank'), 'Bank');
  assert.equal(guessAccountKind('Rekening CC'), 'Kartu kredit');
});
