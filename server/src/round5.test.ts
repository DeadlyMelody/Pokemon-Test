import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyBoard, dailyCycleDay, dailyRewardForStreak, forumUnreadCount,
  trainerShareText, searchScore, rankSearch } from './round5.js';

test('daily board: fresh trainer, today available -> day 1 is next', () => {
  const b = dailyBoard(0, true, 500, 100);
  assert.equal(b.nextDay, 1);
  assert.equal(b.nextReward, 600);
  assert.deepEqual(b.days.map(d => d.state),
    ['next', 'locked', 'locked', 'locked', 'locked', 'locked', 'locked']);
  assert.equal(b.days[6].crown, true);
  assert.equal(b.days[6].reward, 1200);
});

test('daily board: claimed today marks through current day done', () => {
  const b = dailyBoard(3, false, 500, 100);
  assert.equal(b.nextDay, 3);
  assert.deepEqual(b.days.slice(0, 4).map(d => d.state),
    ['done', 'done', 'done', 'locked']);
});

test('daily board cycles after day 7 and payout matches the board', () => {
  const b = dailyBoard(7, true, 500, 100);
  assert.equal(b.nextDay, 1);
  assert.equal(b.nextReward, 600);
  // Payout for the streak that lands on each board day equals its reward.
  for (let streak = 1; streak <= 21; streak++) {
    const board = dailyBoard(streak - 1, true, 500, 100);
    assert.equal(dailyRewardForStreak(streak, 500, 100), board.nextReward,
      `streak ${streak}`);
    assert.equal(dailyCycleDay(streak), board.nextDay, `streak ${streak}`);
  }
});

test('forum unread: activity after read, own reply-less thread excluded', () => {
  const rows = [
    { user_id: 'me', created_at: 100, last_post_at: 0, read_at: 0 },     // own, no replies
    { user_id: 'me', created_at: 100, last_post_at: 200, read_at: 150 }, // reply after read
    { user_id: 'x', created_at: 100, last_post_at: 0, read_at: 100 },    // read
    { user_id: 'x', created_at: 300, last_post_at: 0, read_at: 0 },      // new
  ];
  assert.equal(forumUnreadCount(rows, 'me'), 2);
  assert.equal(forumUnreadCount([], 'me'), 0);
});

test('trainer share text carries the real stats and profile url', () => {
  const t = trainerShareText({ trainerName: 'מלודי', username: 'Melody', level: 12,
    region: 'Kanto', badges: 8, title: 'אלוף', caught: 150, wins: 40,
    guildName: 'האגדות', url: 'https://example.com/?profile=Melody' });
  assert.match(t, /מלודי/);
  assert.match(t, /תגים 8\/72/);
  assert.match(t, /פוקידקס 150\/1025/);
  assert.match(t, /profile=Melody/);
});

test('global search ranking: exact > prefix > word > substring, he+en', () => {
  assert.equal(searchScore('pikachu', 'Pikachu'), 100);
  assert.ok(searchScore('pika', 'Pikachu') > searchScore('kach', 'Pikachu'));
  assert.ok(searchScore('ball', 'poke ball') > searchScore('all', 'poke ball'));
  assert.equal(searchScore('xyz', 'Pikachu'), 0);
  const ranked = rankSearch('מכון', [
    { he: 'מכונים וליגה' }, { he: 'מסוף טיסות' }, { he: 'מכון' },
  ], x => [x.he]);
  assert.deepEqual(ranked.map(x => x.he), ['מכון', 'מכונים וליגה']);
});
