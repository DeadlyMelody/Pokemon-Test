import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isNearBottom, lastMessageId, unseenMessages, messageIdSet, chatScrollAction,
} from './chat-scroll';

test('near bottom threshold', () => {
  assert.equal(isNearBottom({ scrollHeight: 1000, scrollTop: 700, clientHeight: 300 }), true);
  assert.equal(isNearBottom({ scrollHeight: 1000, scrollTop: 500, clientHeight: 300 }), false);
});

test('full 80-message window: same length, new id is still detected', () => {
  const before = Array.from({ length: 80 }, (_, i) => ({ id: 'm' + i }));
  const after = [...before.slice(1), { id: 'm80' }];
  assert.equal(after.length, before.length);
  assert.notEqual(lastMessageId(after), lastMessageId(before));
  assert.deepEqual(unseenMessages(messageIdSet(before), after).map(m => m.id), ['m80']);
});

test('first load counts nothing as new', () => {
  assert.deepEqual(unseenMessages(null, [{ id: 'a' }]), []);
});

test('own message always scrolls, even scrolled up', () => {
  assert.equal(chatScrollAction({
    freshCount: 1, hasOwnFresh: true, forceScroll: false, nearBottom: false, viewing: true,
  }), 'scroll');
});

test('new message near bottom scrolls; scrolled up counts instead', () => {
  assert.equal(chatScrollAction({
    freshCount: 2, hasOwnFresh: false, forceScroll: false, nearBottom: true, viewing: true,
  }), 'scroll');
  assert.equal(chatScrollAction({
    freshCount: 2, hasOwnFresh: false, forceScroll: false, nearBottom: false, viewing: true,
  }), 'count-new');
  assert.equal(chatScrollAction({
    freshCount: 2, hasOwnFresh: false, forceScroll: false, nearBottom: true, viewing: false,
  }), 'count-new');
  assert.equal(chatScrollAction({
    freshCount: 0, hasOwnFresh: false, forceScroll: false, nearBottom: true, viewing: true,
  }), 'none');
});
