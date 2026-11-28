import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clipLog } from '../src/lib/clip-log.js';
import { showMatcher, showsAwaitingCast } from '../src/lib/known.js';
import { systemFor } from '../src/lib/sources/archive-systems.js';
import { parseWorks } from '../src/lib/sources/wikipedia.js';
import { creditsFromDescription, parseCast } from '../src/lib/sources/youtube.js';
import { systemDescription } from '../src/lib/youtube-series.js';

const matcher = showMatcher({
  shows: ['Dungeon Masters', 'Shattered Sea', 'Dimension', 'Delta Green', 'Honey Heist', 'One Shots'].map((title) => ({ title })),
  games: [{ name: 'Honey Heist' }],
});

test('a channel or tag naming a catalogued show is recognised', () => {
  assert.equal(matcher.within('Dungeons & Dragons: Dungeon Masters'), 'Dungeon Masters');
  assert.equal(matcher.tagged(['d&d', 'shattered sea']), 'Shattered Sea');
});

test('one-word, generic and game-name titles identify nothing', () => {
  for (const name of ['Dimension Door Games', 'Delta Green Radio', 'Honey Heist Hour', 'One Shots Club', 'Dungeon Mastersons']) {
    assert.equal(matcher.within(name), undefined, name);
  }
  assert.equal(matcher.tagged(['delta green', 'actual play', 'shattered sea stories']), undefined);
});

const series = (subjects: string[], date?: string, published?: string) =>
  ({ title: 'Our Campaign', subjects, items: [{ date, published }] });

test('a D&D edition is read from tags, and not assumed before fifth edition', () => {
  assert.equal(systemFor(series(['d&d', '4th ed. actual play'], '2010-01-01'))?.id, 'dnd-4e');
  assert.equal(systemFor(series(['dungeons and dragons', '4e'], '2020-01-01'))?.id, 'dnd-4e');
  assert.equal(systemFor(series(['d&d'], '2010-06-15')), undefined);
  assert.equal(systemFor(series(['d&d'], undefined, '2010-06-15T00:00:00Z')), undefined);
  assert.equal(systemFor(series(['d&d', '3.5'], '2020-01-01')), undefined);
  assert.equal(systemFor(series(['d&d'], '2020-01-01'))?.id, 'dnd-5e');
  assert.equal(systemFor(series(['d&d 5e'], '2013-01-01'))?.id, 'dnd-5e');
  assert.equal(systemFor(series(['pathfinder'], '2010-01-01'))?.id, 'pathfinder-1e');
  assert.equal(systemFor(series(['comedy'], '2020-01-01')), undefined);
});

test('a swept show does not claim an edition its title leaves out', () => {
  const game = { id: 'dnd-5e', name: 'Dungeons & Dragons', edition: '5th Edition (2014)' };
  const bare = systemDescription(game, 'Ravenloft D&D Campaign');
  assert.match(bare, /title names no edition/);
  assert.match(systemDescription(game, 'A 5e Campaign'), /5th Edition \(2014\)/);
  // The sweep finds shows still awaiting a cast by this ending.
  for (const description of [bare, systemDescription(game, 'A 5e Campaign')]) {
    const shows = [{ id: 's', description, links: { website: 'https://www.youtube.com/playlist?list=PL1' }, seasons: [1] }];
    assert.equal(showsAwaitingCast({ shows, people: [] }).length, 1, description);
  }
});

test('store links are not held as cast rows, and performers with links still are', () => {
  const description = [
    'Cast:',
    'Jasmine Example as The Dungeon Master',
    'Pre-order Ravenloft: https://example.com/book',
    'Discover more about Ravenloft: https://example.com/more',
    'Angela Example - https://example.com/angela',
  ].join('\n');
  assert.deepEqual(parseCast(description).held, ['Angela Example - https://example.com/angela']);
  const alone = 'Cast:\nJasmine Example as The Dungeon Master\nBuy dice: https://example.com/dice';
  assert.deepEqual(creditsFromDescription(alone), []);
});

test('unfilled table cells and filmography links are not works or roles', () => {
  const works = parseWorks([
    '== Filmography ==',
    '{| class="wikitable"',
    '! Year !! Title !! Role',
    '|-',
    '| 2024 || [[Critical Role]] || {{TableTBA}}',
    '|-',
    '| 2024 || [[Example Person filmography|Filmography]] || Herself',
    '|}',
  ].join('\n'));
  assert.deepEqual(works.map((w) => [w.title, w.role, w.character]), [['Critical Role', undefined, undefined]]);
});

test('a long log keeps whole lines from both ends and says what it dropped', () => {
  const lines = Array.from({ length: 2000 }, (_, i) => `line ${i} ${'x'.repeat(20)}`);
  const clipped = clipLog(lines.join('\n'), 2000).split('\n');
  assert.equal(clipped[0], lines[0]);
  assert.equal(clipped.at(-1), lines.at(-1));
  assert.ok(clipped.every((l) => lines.includes(l) || l.startsWith('[…')));
  const omitted = Number(clipped.join('\n').match(/(\d+) line\(s\) omitted/)![1]);
  assert.equal(omitted + clipped.length - 1, lines.length);
  assert.equal(clipLog('short'), 'short');
});
