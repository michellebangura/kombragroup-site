// Her decision 2026-12-27 (Q2230): Kombra Group is a public benefit corporation; priced consulting goes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const pages = ['index.html', 'ventures/index.html', 'contact/index.html', 'legal/terms.html'];

test('public benefit corporation on every main page, never C-Corp', () => {
  for (const p of pages) {
    assert.match(read(p), /public benefit corporation/i, p);
    assert.doesNotMatch(read(p), /C-Corp/i, p);
  }
});

test('no consulting offer, price or price sheet', () => {
  for (const p of [...pages, 'legal/privacy.html']) {
    assert.doesNotMatch(read(p).replace(/consultancy roles/g, ""), /consult|advisory|fractional|retainer|diagnostic sprint|\$\d/i, p);
  }
  for (const gone of ['services', 'blog', 'assets/Kombra_Services.pdf', 'assets/SymphonyAI_LeaveBehind.pdf']) {
    assert.equal(existsSync(new URL(`../${gone}`, import.meta.url)), false, gone);
  }
});

test('no figure or credential that has no record', () => {
  for (const p of pages) assert.doesNotMatch(read(p), /\$500M|shortlist|400,000|69:1|52 countries|rescue rate|50 disparate|Accredited/i, p);
});
