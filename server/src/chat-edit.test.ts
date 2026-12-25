import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canEditChatMessage, canDeleteChatMessage, cleanChatEdit } from './chat-edit';

const admin = { id: 'a1', is_admin: 1 };
const user = { id: 'u1', is_admin: 0 };
const other = { id: 'u2', is_admin: 0 };
const mine = { user_id: 'u1', kind: 'chat' };
const theirs = { user_id: 'u2', kind: 'chat' };
const system = { user_id: null, kind: 'system' };
const tip = { user_id: null, kind: 'tip' };

test('admin edits and deletes any message, including system/tip', () => {
  for (const m of [mine, theirs, system, tip]) {
    assert.equal(canEditChatMessage(admin, m), true);
    assert.equal(canDeleteChatMessage(admin, m), true);
  }
});
test('manager and moderator edit/delete any message like admin', () => {
  for (const staff of [{ id: 'm1', role: 'manager', is_admin: 0 },
                       { id: 'mod1', role: 'moderator', is_admin: 0 }])
    for (const m of [mine, theirs, system, tip]) {
      assert.equal(canEditChatMessage(staff, m), true);
      assert.equal(canDeleteChatMessage(staff, m), true);
    }
});
test('regular user edits/deletes only their own chat messages', () => {
  assert.equal(canEditChatMessage(user, mine), true);
  assert.equal(canDeleteChatMessage(user, mine), true);
  assert.equal(canEditChatMessage(user, theirs), false);
  assert.equal(canDeleteChatMessage(user, theirs), false);
  assert.equal(canEditChatMessage(other, mine), false);
});
test('regular user cannot touch system/tip messages', () => {
  for (const m of [system, tip]) {
    assert.equal(canEditChatMessage(user, m), false);
    assert.equal(canDeleteChatMessage(user, m), false);
  }
});
test('muted user cannot edit (no mute bypass) but can delete own', () => {
  const muted = { id: 'u1', is_admin: 0, muted_until: 2000 };
  assert.equal(canEditChatMessage(muted, mine, 1000), false);
  assert.equal(canEditChatMessage(muted, mine, 3000), true);
  assert.equal(canDeleteChatMessage(muted, mine), true);
  const mutedAdmin = { id: 'a1', is_admin: 1, muted_until: 2000 };
  assert.equal(canEditChatMessage(mutedAdmin, theirs, 1000), true);
});
test('missing actor/message is denied', () => {
  assert.equal(canEditChatMessage(null, mine), false);
  assert.equal(canDeleteChatMessage(user, null), false);
  assert.equal(canEditChatMessage({ id: null }, { user_id: null, kind: 'chat' }), false);
});
test('cleanChatEdit trims, caps at 300, rejects empty', () => {
  assert.equal(cleanChatEdit('  שלום  '), 'שלום');
  assert.equal(cleanChatEdit('   '), '');
  assert.equal(cleanChatEdit('x'.repeat(400)).length, 300);
  assert.equal(cleanChatEdit(undefined), '');
});
