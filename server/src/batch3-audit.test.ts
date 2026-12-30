import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');
const index = read('server/src/index.ts');
const game = read('server/src/game.ts');
const main = read('client/src/views-main.tsx');
const world = read('client/src/views-world.tsx');

test('batch3: heal reports alreadyFull instead of fake +0 heal', () => {
  assert.match(index, /alreadyFull: true/);
  assert.match(main, /הצוות מלא ✓ אין מה לרפא/);
  assert.match(main, /disabled=\{healing \|\| teamFull\}/);
});

test('batch3: fainted pokemon cannot be petted for happiness', () => {
  assert.match(index, /הפוקימון מעולף — רפא אותו בפוקי־סנטר לפני ליטוף/);
  assert.match(main, /disabled=\{p\.hp <= 0\}/);
});

test('batch3: win log hides +0 silver, EXP stops at level 100', () => {
  assert.doesNotMatch(index, /b\.log\.push\(`ניצחת! \+/);
  assert.match(index, /rewardSilver > 0 \? `ניצחת! \+/);
  assert.match(game, /level\) \|\| 1\) >= 100\) return events/);
  // EXP-by-damage: pool is split by damage share; a level-100
  // member's share does not accumulate (grantXp cap above).
  assert.match(index, /awardFoeXp\(opp, xpGain/);
  assert.match(index, /ברמה 100 — EXP לא מצטבר/);
  assert.match(main, /EXP MAX/);
});

test('batch3: evolution chain is topological, single arrow direction', () => {
  assert.match(index, /depthOf\(a\.id\) - depthOf\(b\.id\)/);
  assert.doesNotMatch(main, /→ \{evoText\(e, boot\.items\)\}/);
  assert.doesNotMatch(world, /→ \{evoText\(e, boot\.items\)\}/);
});

test('batch3: disabled switch cards and tabs are visibly disabled', () => {
  assert.match(main, /battle-switch-tag wait-tag/);
  assert.match(read('client/src/styles/05-community-shell.css'),
    /\.battle-tabs button:disabled \{\s*\n\s*opacity: \.42; filter: grayscale/);
});

test('batch3: streak cycle, blessing clock and PP labels exist', () => {
  assert.match(main, /מסלול 7 ימים חוזר/);
  assert.match(main, /לפי השעה אצלך/);
  assert.match(main, /בקרבות שדה ה־PP אינסופי/);
  assert.match(main, /PP סופי ונשמר בין קרבות/);
});

test('batch3: small leftovers (zone lock, max range, shop, slider)', () => {
  assert.match(main, /יש לך <bdi dir="ltr">\{badges\}<\/bdi> תגים/);
  assert.match(main, /טווח הרמות פתוח עד המקסימום/);
  assert.match(world, /אין פריטים שמתאימים לחיפוש/);
  assert.match(world, /sliderMax > 10/);
});
