import assert from 'node:assert/strict';
import { test } from 'node:test';
import { multiSeason, upsertCredit } from '../src/lib/credits.js';
import type { Credit } from '../src/lib/schema.js';

const credit = (url: string, season?: number) =>
  ({ show: 'x', role: 'player', ...(season ? { season } : {}), sources: [{ tier: 'reference', url }] }) as Credit;
const urls = (c: Credit) => c.sources.map((s) => s.url);

test('only shows with several seasons keep series-level credits apart', () => {
  assert.deepEqual([...multiSeason([{ id: 'a', seasons: [1, 2] }, { id: 'b', seasons: [1] }, { id: 'c' }])], ['a']);
});

test('a kept series-level credit neither moves onto a season nor duplicates', () => {
  const keep = { keepSeriesLevel: true };
  const first = upsertCredit([credit('https://season.test', 2)], credit('https://series.test'), keep);
  assert.equal(first.outcome, 'added');
  assert.deepEqual(first.credits.map(urls), [['https://season.test'], ['https://series.test']]);

  const second = upsertCredit(first.credits, credit('https://other.test'), keep);
  assert.deepEqual(second.credits.map(urls), [['https://season.test'], ['https://series.test', 'https://other.test']]);

  // A season named later is its own credit.
  const later = upsertCredit([credit('https://series.test')], credit('https://season.test', 2), keep);
  assert.equal(later.credits.length, 2);
});

test('a series-level credit citing only pages a season already cites is not repeated', () => {
  const keep = { keepSeriesLevel: true };
  const held = [credit('https://page.test', 2), credit('https://other.test', 3)];
  const same = upsertCredit(held, credit('https://page.test'), keep);
  assert.equal(same.outcome, 'already-cited');
  assert.deepEqual(same.credits, held);

  // Anything new keeps the record, with all it cites.
  const more = credit('https://page.test');
  more.sources.push({ tier: 'reference', url: 'https://new.test' });
  assert.equal(upsertCredit(held, more, keep).credits.length, 3);
});

test('an import adds a series-level source to the series-level record, not a season', () => {
  const held = [credit('https://season.test', 2), credit('https://series.test')];
  const { credits } = upsertCredit(held, credit('https://other.test'), { keepSeriesLevel: false });
  assert.deepEqual(credits.map(urls), [['https://season.test'], ['https://series.test', 'https://other.test']]);
  // With no series-level record, a catalogue still corroborates the seasons.
  const spread = upsertCredit([credit('https://season.test', 2)], credit('https://series.test'), {
    keepSeriesLevel: false,
  });
  assert.deepEqual(spread.credits.map(urls), [['https://season.test', 'https://series.test']]);
});
