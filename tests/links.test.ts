import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isWatchable, seasonLinks } from '../src/lib/links.js';

test('a playlist, a video or a feed is somewhere to watch or listen', () => {
  assert.equal(isWatchable({ website: 'https://www.youtube.com/playlist?list=PL123' }), true);
  assert.equal(isWatchable({ website: 'https://www.youtube.com/watch?v=abc&list=PL123' }), true);
  assert.equal(isWatchable({ podcast: 'https://open.spotify.com/show/abc' }), true);
});

test('a wiki, a home page or a channel listing is not', () => {
  assert.equal(isWatchable({ website: 'https://en.wikipedia.org/wiki/L.A._by_Night' }), false);
  assert.equal(isWatchable({ website: 'https://example.com', youtube: 'https://www.youtube.com/@example' }), false);
  assert.equal(isWatchable({}), false);
  assert.equal(isWatchable(undefined), false);
});

test('a podcast link is somewhere to listen, whatever its host', () => {
  assert.equal(isWatchable({ podcast: 'https://feeds.example.com/show.xml' }), true);
  assert.equal(isWatchable({ website: 'https://example.com/show' }), false);
});

const playlist = 'https://www.youtube.com/playlist?list=PL123';
const apple = 'https://podcasts.apple.com/us/podcast/show/id1';
const wiki = 'https://show.fandom.com/wiki/Season_2';

test('a season with its own playlist uses only that', () => {
  const { links, wholeShow } = seasonLinks({ podcast: apple }, { website: playlist });
  assert.deepEqual(links.map((l) => l.url), [playlist]);
  assert.equal(wholeShow, false);
});

test('a season with nothing to play falls back to the show, audio included', () => {
  const { links, wholeShow } = seasonLinks({ website: wiki, podcast: apple }, undefined);
  assert.deepEqual(links.map((l) => [l.url, l.kind]), [[apple, 'listen']]);
  assert.equal(wholeShow, true);
});

test("a season's own wiki page does not hide the show's playlist", () => {
  const { links, wholeShow } = seasonLinks({ website: playlist }, { website: wiki });
  assert.deepEqual(links.map((l) => l.url), [playlist, wiki]);
  assert.equal(wholeShow, true);
});

test('a show with nowhere to watch gives a season nothing to claim', () => {
  assert.deepEqual(seasonLinks({ wikipedia: 'https://en.wikipedia.org/wiki/Show' }, undefined), {
    links: [],
    wholeShow: false,
  });
});
