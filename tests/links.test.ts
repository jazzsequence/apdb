import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isWatchable } from '../src/lib/links.js';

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
