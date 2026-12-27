// Michelle's 2026-12-22 words: the three sites align for board applications and speaking.
// No unsourced money or outcome claims, and the founder links to the board and speaking pages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const home = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('no unsourced totals, outcome lines or return claims', () => {
  for (const page of [home]) assert.doesNotMatch(page, /\$500M\+ (in|<)|>\$500M\+<|\$40M|400,000|Result:|69:1/);
});

// 2026-12-27: this site goes out alone. The links return when michellebglobal.com/boards and /speaking are live.
test('no link to the board and speaking pages until they are live', () => {
  assert.doesNotMatch(home, /michellebglobal\.com\/(boards|speaking)/);
});
