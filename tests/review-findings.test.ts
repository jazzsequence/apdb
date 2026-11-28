import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clipLog } from '../src/lib/clip-log.js';
import { showMatcher, showsAwaitingCast } from '../src/lib/known.js';
import { systemFor } from '../src/lib/sources/archive-systems.js';
import { parseWorks } from '../src/lib/sources/wikipedia.js';
import { creditsFromDescription, parseCast } from '../src/lib/sources/youtube.js';
import { withImage } from '../src/lib/show-image.js';
import { playlistSystem, systemComment, systemDescription } from '../src/lib/youtube-series.js';

const matcher = showMatcher({
  shows: ['Dungeon Masters', 'Shattered Sea', 'Dimension', 'Delta Green', 'Honey Heist', 'One Shots', 'Cyberpunk Red', 'Strange Aeons']
    .map((title) => ({ title })),
  games: [{ name: 'Honey Heist' }, { name: 'Cyberpunk', edition: 'Red' }],
});

test('a channel or tag naming a catalogued show is recognised', () => {
  assert.equal(matcher.within('Dungeons & Dragons: Dungeon Masters'), 'Dungeon Masters');
  assert.equal(matcher.tagged(['d&d', 'shattered sea']), 'Shattered Sea');
});

test('one-word, generic and game-name titles identify nothing', () => {
  for (const name of ['Dimension Door Games', 'Delta Green Radio', 'Honey Heist Hour', 'One Shots Club', 'Dungeon Mastersons']) {
    assert.equal(matcher.within(name), undefined, name);
  }
  assert.equal(matcher.tagged(['delta green', 'cyberpunk red', 'strange aeons', 'shattered sea stories']), undefined);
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

test('only a plainly written edition is filed', () => {
  const read = (tags: string[]) => systemFor(series(tags, '2020-01-01'))?.id;
  for (const [id, cases] of [
    ['dnd-4e', [['d&d', '4e'], ['d&d', '4th ed.'], ['d&d 4th edition'], ['d&d', 'fourth edition'], ['dnd 4e']]],
    ['dnd-5e', [['d&d 5e'], ['dnd5e'], ['d&d', '5th edition'], ['d&d', 'fifth edition'], ['d&d', '5e', '2024'],
      ['d&d'], ['dungeons and dragons', 'season 2'], ['d&d 5e: the 3rd eden'], ['arc 3.5 of our d&d game'],
      ['d&d 1-shot'], ['d&d', 'comedy', '2024'],
      ['d&d 5e - 12 sessions'], ['curse of strahd live play d&d (2021)'], ['d&d 2019 campaign'], ['5th edition d&d'], ['dungeons & dragons (5e)']]],
    ['dnd-5e-2024', [['d&d', '5.5e'], ['d&d 5.5'], ['d&d', '2024 rules'], ['d&d 2024 edition']]],
  ] as const) {
    for (const tags of cases) assert.equal(read([...tags]), id, tags.join());
  }
  for (const tags of [
    ['d&d', '3.5e'], ['d&d 3.5'], ['d&d', 'comedy', '3.5'], ['d&d', '3.0'], ['d&d 3.0'], ['d&d', '3e'], ['ad&d', '2e'],
    ['advanced dungeons and dragons'], ['d&d', '2nd edition'], ['d&d', 'third edition'], ['d&d', 'second ed'],
    ['d&d 4'], ['d&d 4th campaign'], ['d&d 4.0'], ['dnd 4 campaign'], ['dungeons & dragons: 3.5 campaign'],
    ['d&d v3.5'], ['d&d edition 3.5'], ['d&d (3.5)'], ['d&d 2024'], ['d&d 5e (2024)'], ['d&d 5th edition 2024'],
    ['d&d', '3.5e', '5e'], ['d&d', '4e', '5e'], ['d&d', 'level up advanced 5th edition'], ['d&d a5e'],
    // Not D&D at all.
    ['dnd'], ['dnd', '1 shot'], ['dnd', '2020'], ['comedy', '4th edition'],
  ]) {
    assert.equal(read(tags), undefined, tags.join());
  }
});

const other = (text: string) =>
  /pathfinder/i.test(text) ? { id: 'pathfinder-2e', name: 'Pathfinder', edition: '2nd Edition', publisher: 'Paizo' } : undefined;
const pick = (title: string, channel = 'Some Channel') => playlistSystem(title, channel, other);

test('a playlist gets the edition stated, and none it does not', () => {
  assert.equal(pick('D&D 3.5e Campaign'), undefined);
  assert.equal(pick('3.5e Campaign', 'D&D Heroes'), undefined);
  assert.equal(pick('Dungeons & Dragons 2024 Campaign'), undefined);
  assert.equal(pick('A5E Dragonlance Campaign', 'D&D Heroes'), undefined);
  assert.equal(pick('Arc 3.5 of our D&D Campaign')?.game.id, 'dnd-5e');
  assert.equal(pick('D&D 5.5 Campaign')?.game.id, 'dnd-5e-2024');
  assert.equal(pick('Pathfinder 2e Campaign', 'D&D Heroes')?.game.id, 'pathfinder-2e');
  assert.equal(pick('Our Campaign'), undefined);
  // Another game's edition is not D&D's, and does not hide the channel's system.
  assert.equal(pick('Legend of the Five Rings 4th Edition'), undefined);
  assert.equal(pick('Our 2nd Edition Campaign', 'Pathfinder Pals')?.game.id, 'pathfinder-2e');
  assert.equal(pick('5.5e Campaign')?.game.id, 'dnd-5e-2024');
  // A title that names D&D is settled by the title.
  assert.equal(pick('D&D 3.5e Campaign', 'Pathfinder Pals'), undefined);
  assert.equal(pick('D&D Fourth Campaign 4', 'Pathfinder Pals')?.game.id, 'dnd-5e');
  assert.equal(pick('D&D 4 Campaign', 'Pathfinder Pals'), undefined);
  // A fifth edition in the title and D&D in the channel name go together.
  assert.equal(pick('Strahd 5th Edition', 'D&D Heroes')?.game.id, 'dnd-5e');
  assert.equal(pick('Strahd 2024 Rules', 'D&D Heroes')?.game.id, 'dnd-5e-2024');
  assert.equal(pick('Legend of the Five Rings 4th Edition', 'D&D Heroes'), undefined);
  assert.equal(pick('Strahd 3rd Edition', 'D&D Heroes'), undefined);
  assert.equal(pick('Strahd 5th Edition', 'D&D 3.5e Heroes'), undefined);

  for (const [title, channel, description, comment] of [
    ['DnD5e Campaign', 'x', 'System per source: Dungeons & Dragons 5th Edition (2014) (per the series title).', ''],
    ['Our Campaign', '5e Heroes', 'System per source: Dungeons & Dragons 5th Edition (2014) (per the channel name).', ''],
    ['Ravenloft D&D Campaign', 'x', 'System: Dungeons & Dragons (per the series title).',
      '# Filed as Dungeons & Dragons 5th Edition (2014): the series title names no edition.\n'],
    ['Our Campaign', 'D&D Heroes', 'System: Dungeons & Dragons (per the channel name).',
      '# Filed as Dungeons & Dragons 5th Edition (2014): the channel name names no edition.\n'],
  ] as const) {
    const system = pick(title, channel)!;
    assert.equal(systemDescription(system), description, title);
    assert.equal(systemComment(system), comment, title);
    // The sweep finds shows still awaiting a cast by this ending.
    const shows = [{ id: 's', description, links: { website: 'https://www.youtube.com/playlist?list=PL1' }, seasons: [1] }];
    assert.equal(showsAwaitingCast({ shows, people: [] }).length, 1, description);
  }
});

test('adding show art keeps the comments on the record', () => {
  const source = '# Filed as 5th Edition.\nid: s\ntitle: S\nseasons:\n  # Why.\n  - ordinal: 1\n';
  const written = withImage(source, { url: 'https://example.com/a.jpg', licence: 'fair use' });
  assert.ok(written.startsWith(source), written);
  assert.match(written, /image:\n  url: https:\/\/example\.com\/a\.jpg\n  licence: fair use\n$/);
});

test('episode numbers and dates in a title are not read as editions', () => {
  const episode = (title: string, tags = ['d&d']) =>
    systemFor({ title, subjects: tags, items: [{ date: '2020-01-01' }], episode: true })?.id;
  for (const title of [
    'D&D - 3 The Cave', 'Dungeons and Dragons 01', 'D&D (2024-03-01)', 'D&D 2024', 'D&D #12', 'D&D 4: The Return',
    'D&D 5e 2024-03-01',
  ]) {
    assert.equal(episode(title), 'dnd-5e', title);
  }
  assert.equal(episode('Session 4', ['d&d', '4th ed']), 'dnd-4e');
  for (const title of ['D&D 3.5 Session', 'D&D 2nd Edition: Part 1', 'AD&D Night', 'Our 3e Game', 'D&D 4e Session']) {
    assert.notEqual(episode(title), 'dnd-5e', title);
  }
  // Tags are still read in full.
  assert.equal(episode('The Cave', ['d&d 4']), undefined);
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
  for (const body of [`head\n${'x'.repeat(30000)}`, `a\n${'x'.repeat(30000)}\nz`]) {
    const kept = clipLog(body);
    assert.match(kept, /x{1000}/);
    assert.ok(kept.length < 20000);
    assert.doesNotMatch(kept, /omitted/);
  }
});
