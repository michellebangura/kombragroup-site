// Michelle's 2026-12-22 words: the three sites align for board applications and speaking.
// No unsourced money or outcome claims, and the founder links to the board and speaking pages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const home = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const services = readFileSync(new URL('../services/index.html', import.meta.url), 'utf8');

test('no unsourced totals, outcome lines or return claims', () => {
  for (const page of [home, services]) assert.doesNotMatch(page, /\$500M\+ (in|<)|>\$500M\+<|\$40M|400,000|Result:|69:1/);
});

test('founder links to the board and speaking pages', () => {
  assert.match(home, /michellebglobal\.com\/boards/);
  assert.match(home, /michellebglobal\.com\/speaking/);
});
