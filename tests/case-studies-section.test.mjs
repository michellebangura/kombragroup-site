import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');

const credSectionMatch = html.match(/<section class="cred-section"[\s\S]*?<\/section>/);
const credSection = credSectionMatch ? credSectionMatch[0] : '';

test('Kombra Group homepage includes the public-sector credentials section', () => {
  assert.ok(credSection.length > 0, 'missing .cred-section in index.html');
  assert.match(credSection, /Public-Sector Credentials &amp; Capabilities/);
  // Her words 2026-12-17: "no outcome for the case study, the design the approach thats sufficient
  // i dont need to volunteer it was never built". No delivered/proposed or won/lost counts.
  assert.doesNotMatch(html, /proposed design|Delivered \/ Proposed|shortlisted\)|pursuit record/i);
});

test('credentials section and track record link to https://michellebglobal.com/case-studies', () => {
  const links = [...html.matchAll(/href="https:\/\/michellebglobal\.com\/case-studies"/g)];
  assert.ok(links.length >= 2, `expected >= 2 links to michellebglobal.com/case-studies, got ${links.length}`);
});

test('Q1273 self-service rule: credentials section presents experience/credentials with zero consulting or hire-us CTAs', () => {
  assert.doesNotMatch(
    credSection,
    /\b(hire us|book a call|book a consultation|schedule a briefing|request a quote|consulting services|contact us to hire|retainer)\b/i,
    'credentials section must not pitch consulting or hire-us CTAs'
  );
});
