import assert from 'node:assert/strict';
import test from 'node:test';
import { formatCurrency, formatJalaaliDate } from '../src/lib/utils.ts';

test('transaction cards display absolute toman amounts and handle missing dates', () => {
  assert.equal(formatCurrency(-12_000), '۱۲٬۰۰۰ تومان');
  assert.equal(formatCurrency(0), '۰ تومان');
  assert.equal(formatJalaaliDate(), '');
  assert.equal(formatJalaaliDate('unrecognized date'), 'unrecognized date');
  assert.match(formatJalaaliDate('2024-03-20T12:00:00Z'), /فروردین/);
});
