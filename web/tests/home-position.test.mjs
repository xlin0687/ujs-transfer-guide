import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeHomePosition } from '../src/home-position.js';

test('invalid saved positions cannot trigger arbitrary scrolling or break home', () => {
  for (const value of [null, {}, { y: -1 }, { y: Infinity }, { y: '300' }, { y: 1e10 }]) assert.equal(normalizeHomePosition(value), null);
  assert.deepEqual(normalizeHomePosition({ y: 300, expanded: ['false'], details: [null, { id: '[broken', open: true }], anchor: { kind: 999, index: 0, top: 0 } }), { y: 300, expanded: null, details: [], anchor: null });
});

test('home position retains collapsed phases, expanded categories and the visible anchor', () => {
  const value = { y: 2400, expanded: [false, true, true, false, true], details: [{ id: 'transfer-categories', open: true }], anchor: { kind: 0, index: 5, top: 110 } };
  assert.deepEqual(normalizeHomePosition(value), value);
});
