import test from 'node:test';
import assert from 'node:assert/strict';
import { censorText } from './moderation.js';
import { censorRichText } from './richtext.js';

const WORDS = ['זין', 'בן זונה', 'זונה', 'כוס', 'תמות', 'אני אהרוג', 'fuck', 'shit'];

test('plain banned words are censored', () => {
  assert.equal(censorText('זין', WORDS).body, '***');
  assert.equal(censorText('תמות כבר', WORDS).body, '*** כבר');
  assert.equal(censorText('אני אהרוג אותך', WORDS).body, '*** אותך');
  assert.deepEqual(censorText('בן זונה', WORDS).matched, ['בן זונה']);
});

test('spacing, punctuation and repeat evasions are caught', () => {
  for (const t of ['ז י ן', 'ז.י.ן', 'זייין', 'זַיִן', 'זינ', 'ת מ ו ת',
    'F.U.C.K', 'f u c k', 'fuuuck', 'f4ck', '$hit']) {
    const r = censorText(t, WORDS);
    assert.equal(r.body, '***', t);
    assert.equal(r.matched.length, 1, t);
  }
});

test('glued Hebrew prefixes and suffixes still censor the stem', () => {
  assert.equal(censorText('והזין', WORDS).body, 'וה***');
  assert.equal(censorText('זיונים', WORDS).body, '***ים');
  assert.equal(censorText('fucking', WORDS).body, '***ing');
});

test('innocent words containing a banned stem stay intact', () => {
  for (const t of ['מזין את החתול', 'כוסות מים', 'כוסית יין', 'shitake mushrooms',
    'שלום לכולם, מה נשמע?']) {
    assert.deepEqual(censorText(t, WORDS), { body: t, matched: [], spans: [] }, t);
  }
});

test('multiple matches in one message', () => {
  const r = censorText('זין ותמות', WORDS);
  assert.equal(r.body, '*** ו***');
  assert.deepEqual(r.matched.sort(), ['זין', 'תמות'].sort());
});

test('rich text: word split across tags is censored, attributes untouched', () => {
  const r = censorRichText('<p><b>ז</b>ין</p>', WORDS);
  assert.equal(r.matched.length, 1);
  assert.ok(!r.html.includes('זין') && r.html.includes('***'));
  const link = censorRichText('<p><a href="https://example.com/fuck">קישור</a></p>', WORDS);
  assert.deepEqual(link.matched, []);
  assert.ok(link.html.includes('https://example.com/fuck'));
});
