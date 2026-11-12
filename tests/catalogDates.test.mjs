import test from 'node:test';
import assert from 'node:assert/strict';
import { dateRangeErrors } from '../src/utils/catalogDates.js';

test('date ranges accept empty boundaries and real leap days', () => {
  for (const [from, to] of [['', ''], ['2024-02-29', ''], ['', '2025-01-01'], ['2000-02-29', '2000-02-29']])
    assert.deepEqual(dateRangeErrors(from, to), {from: '', to: ''});
});
test('invalid dates and abbreviated input are rejected without rollover', () => {
  for (const value of ['2025', '2025-02-29', '1900-02-29', '2025-13-01', '2025-04-31', '2025-1-01', '0000-01-01']) {
    assert.equal(dateRangeErrors(value, '').from, 'Invalid date');
    assert.equal(dateRangeErrors('', value).to, 'Invalid date');
  }
});
test('reversed ranges have a distinct error', () => {
  assert.equal(dateRangeErrors('2025-02-01', '2025-01-01').to, 'Reversed dates');
});
