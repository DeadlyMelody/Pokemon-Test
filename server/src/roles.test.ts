import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roleOf, sanitizeRoleInput, canRole, can, canMute, maxMuteMinutes,
  canManageUser, hasPanel, isStaff } from './roles';

const admin = { id: 'a', role: 'admin', is_admin: 1 };
const legacyAdmin = { id: 'a2', role: '', is_admin: 1 }; // pre-roles row
const manager = { id: 'm', role: 'manager', is_admin: 0 };
const moderator = { id: 'mod', role: 'moderator', is_admin: 0 };
const player = { id: 'p', role: '', is_admin: 0 };

test('roleOf resolves stored role and legacy is_admin', () => {
  assert.equal(roleOf(admin), 'admin');
  assert.equal(roleOf(legacyAdmin), 'admin');
  assert.equal(roleOf({ role: 'admin', is_admin: 0 }), 'admin');
  assert.equal(roleOf(manager), 'manager');
  assert.equal(roleOf(moderator), 'moderator');
  assert.equal(roleOf(player), 'player');
  assert.equal(roleOf({ role: 'superuser' }), 'player');
  assert.equal(roleOf(null), 'player');
  assert.equal(roleOf(undefined), 'player');
});

test('capability matrix: admin all, manager panel+moderation, moderator moderation only', () => {
  for (const cap of ['panel', 'critical', 'moderation'] as const)
    assert.equal(canRole('admin', cap), true, `admin ${cap}`);
  assert.equal(canRole('manager', 'panel'), true);
  assert.equal(canRole('manager', 'moderation'), true);
  // Critical settings (rates/drops/config/catalog/roles) stay admin-only.
  assert.equal(canRole('manager', 'critical'), false);
  // Moderator: no panel in any form, moderation yes.
  assert.equal(canRole('moderator', 'panel'), false);
  assert.equal(canRole('moderator', 'critical'), false);
  assert.equal(canRole('moderator', 'moderation'), true);
  for (const cap of ['panel', 'critical', 'moderation'] as const)
    assert.equal(canRole('player', cap), false, `player ${cap}`);
  assert.equal(can(manager, 'critical'), false);
  assert.equal(can(moderator, 'panel'), false);
  assert.equal(hasPanel(manager), true);
  assert.equal(hasPanel(moderator), false);
  assert.equal(isStaff(moderator), true);
  assert.equal(isStaff(player), false);
});

test('sanitizeRoleInput accepts the three roles + player, rejects junk', () => {
  assert.equal(sanitizeRoleInput('admin'), 'admin');
  assert.equal(sanitizeRoleInput('manager'), 'manager');
  assert.equal(sanitizeRoleInput('moderator'), 'moderator');
  assert.equal(sanitizeRoleInput('player'), 'player');
  assert.equal(sanitizeRoleInput(''), 'player');
  assert.equal(sanitizeRoleInput('owner'), null);
  assert.equal(sanitizeRoleInput(1), null);
  assert.equal(sanitizeRoleInput(undefined), null);
});

test('canMute: only strictly lower ranks, never self or peers', () => {
  assert.equal(canMute(admin, manager), true);
  assert.equal(canMute(admin, moderator), true);
  assert.equal(canMute(admin, player), true);
  assert.equal(canMute(admin, legacyAdmin), false); // peer admin
  assert.equal(canMute(admin, admin), false); // self
  assert.equal(canMute(manager, moderator), true);
  assert.equal(canMute(manager, player), true);
  assert.equal(canMute(manager, admin), false);
  assert.equal(canMute(manager, { id: 'm2', role: 'manager' }), false);
  assert.equal(canMute(moderator, player), true);
  assert.equal(canMute(moderator, manager), false);
  assert.equal(canMute(moderator, admin), false);
  assert.equal(canMute(moderator, { id: 'mod2', role: 'moderator' }), false);
  assert.equal(canMute(player, player), false);
  assert.equal(canMute(null, player), false);
});

test('maxMuteMinutes grows with rank', () => {
  assert.equal(maxMuteMinutes('player'), 0);
  assert.ok(maxMuteMinutes('moderator') > 0);
  assert.ok(maxMuteMinutes('manager') > maxMuteMinutes('moderator'));
  assert.ok(maxMuteMinutes('admin') > maxMuteMinutes('manager'));
});

test('canManageUser: manager cannot touch admin or peer manager', () => {
  assert.equal(canManageUser(admin, manager), true);
  assert.equal(canManageUser(manager, player), true);
  assert.equal(canManageUser(manager, moderator), true);
  assert.equal(canManageUser(manager, manager), true); // self
  assert.equal(canManageUser(manager, { id: 'm2', role: 'manager' }), false);
  assert.equal(canManageUser(manager, admin), false);
  assert.equal(canManageUser(moderator, player), false);
  assert.equal(canManageUser(player, player), false);
});
