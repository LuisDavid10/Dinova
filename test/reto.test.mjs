import test from 'node:test';
import assert from 'node:assert/strict';
import { numeros, totalLado, juntado } from '../js/reto.js';

test('el reto suma lo de la hoja y no repite números', () => {
  const r = { paso: 2, dias: 367 };
  assert.equal(totalLado(r), 135056);
  assert.equal(new Set(numeros(r)).size, 367);
  assert.equal(numeros(r).at(-1), 734);
  assert.equal(totalLado({ paso: 1, dias: 367 }) * 2, 135056);
  assert.equal(juntado({ m0: [2, 734] }, 'm0'), 736);
});
