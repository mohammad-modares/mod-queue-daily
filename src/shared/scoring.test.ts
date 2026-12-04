import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { POSTS } from './posts.ts';
import {
  buildShareGrid,
  getDailyQueue,
  hashString,
  majorityOf,
  mulberry32,
  scoreDecisions,
  seededShuffle,
  yesterdayDateStr,
  MAX_SCORE,
  type CommunityVotes,
  type PerPostResult,
  type Verdict,
} from './scoring.ts';

describe('seeded shuffle', () => {
  test('same seed gives the same order', () => {
    const a = seededShuffle(POSTS, 12345);
    const b = seededShuffle(POSTS, 12345);
    assert.deepEqual(
      a.map((p) => p.id),
      b.map((p) => p.id),
    );
  });

  test('different seeds give different orders', () => {
    const a = seededShuffle(POSTS, 111);
    const b = seededShuffle(POSTS, 222);
    assert.notDeepEqual(
      a.map((p) => p.id),
      b.map((p) => p.id),
    );
  });

  test('mulberry32 is deterministic', () => {
    const r1 = mulberry32(42);
    const r2 = mulberry32(42);
    assert.equal(r1(), r2());
    assert.equal(r1(), r2());
  });

  test('hashString is deterministic', () => {
    assert.equal(hashString('2026-12-05'), hashString('2026-12-05'));
    assert.notEqual(hashString('2026-12-05'), hashString('2026-12-06'));
  });
});

describe('daily queue', () => {
  test('same date gives the same queue, different date gives a different one', () => {
    const a = getDailyQueue('2026-12-05').map((p) => p.id);
    const b = getDailyQueue('2026-12-05').map((p) => p.id);
    const c = getDailyQueue('2026-12-06').map((p) => p.id);
    assert.deepEqual(a, b);
    assert.notDeepEqual(a, c);
  });

  test('queue has 10 unique posts from the bank', () => {
    const queue = getDailyQueue('2026-12-05');
    assert.equal(queue.length, 10);
    assert.equal(new Set(queue.map((p) => p.id)).size, 10);
    for (const post of queue) {
      assert.ok(POSTS.some((p) => p.id === post.id));
    }
  });

  test('every day of a week gets a full queue', () => {
    for (let day = 1; day <= 7; day++) {
      const queue = getDailyQueue(`2026-12-0${day}`);
      assert.equal(queue.length, 10);
    }
  });
});

describe('scoring', () => {
  const queue = getDailyQueue('2026-12-05');
  const emptyMajorities = new Map<string, { majority: 'approve' | 'remove' | 'spam' | null; totalVotes: number }>();

  test('all correct with no community votes scores 100 via fallback', () => {
    const decisions = queue.map((p) => ({ postId: p.id, verdict: p.verdict }));
    const result = scoreDecisions(decisions, queue, emptyMajorities);
    assert.equal(result.keyScore, 70);
    assert.equal(result.communityScore, 30);
    assert.equal(result.total, 100);
    assert.ok(result.perPost.every((r) => r.usedFallback));
  });

  test('all wrong scores 0', () => {
    const wrong = { approve: 'remove', remove: 'spam', spam: 'approve' } as const;
    const decisions = queue.map((p) => ({ postId: p.id, verdict: wrong[p.verdict] }));
    const result = scoreDecisions(decisions, queue, emptyMajorities);
    assert.equal(result.total, 0);
    assert.equal(result.keyScore, 0);
    assert.equal(result.communityScore, 0);
  });

  test('70/30 split: key right + community wrong gives 7, key wrong + community right gives 3', () => {
    const first = queue[0];
    if (first === undefined) throw new Error('test setup: empty queue');
    const second = queue[1];
    if (second === undefined) throw new Error('test setup: short queue');

    // Post 1: player matches the key, but the community majority says otherwise.
    const oppositeOfFirst = first.verdict === 'approve' ? 'remove' : 'approve';
    // Post 2: player disagrees with the key, but matches the community majority.
    const oppositeOfSecond = second.verdict === 'approve' ? 'remove' : 'approve';
    const majorities = new Map<string, { majority: Verdict | null; totalVotes: number }>([
      [first.id, { majority: oppositeOfFirst, totalVotes: 10 }],
      [second.id, { majority: oppositeOfSecond, totalVotes: 10 }],
    ]);
    const decisions = queue.map((p) => ({ postId: p.id, verdict: p.verdict }));
    decisions[1] = { postId: second.id, verdict: oppositeOfSecond };
    const result = scoreDecisions(decisions, queue, majorities);
    const r1 = result.perPost[0] as PerPostResult;
    const r2 = result.perPost[1] as PerPostResult;
    assert.equal(r1.keyPoints, 7);
    assert.equal(r1.communityPoints, 0);
    assert.equal(r2.keyPoints, 0);
    assert.equal(r2.communityPoints, 3);
  });

  test('community points follow the majority when votes are plentiful', () => {
    const first = queue[0];
    if (first === undefined) throw new Error('test setup: empty queue');
    const votes: CommunityVotes = { approve: 8, remove: 2, spam: 0 };
    const majorities = new Map([[first.id, { majority: majorityOf(votes), totalVotes: 10 }]]);
    assert.equal(majorityOf(votes), 'approve');
    const decisions = queue.map((p) => ({
      postId: p.id,
      verdict: p.id === first.id ? 'approve' : p.verdict,
    }));
    const result = scoreDecisions(decisions, queue, majorities);
    const r1 = result.perPost[0] as PerPostResult;
    assert.equal(r1.usedFallback, false);
    assert.equal(r1.communityPoints, 3);
  });

  test('fewer than 3 votes falls back to the key', () => {
    const first = queue[0];
    if (first === undefined) throw new Error('test setup: empty queue');
    const majorities = new Map<string, { majority: Verdict | null; totalVotes: number }>([
      [first.id, { majority: 'approve', totalVotes: 2 }],
    ]);
    const decisions = queue.map((p) => ({ postId: p.id, verdict: p.verdict }));
    const result = scoreDecisions(decisions, queue, majorities);
    const r1 = result.perPost[0] as PerPostResult;
    assert.equal(r1.usedFallback, true);
    assert.equal(r1.communityPoints, 3);
  });
});

describe('majority', () => {
  test('tie returns null', () => {
    assert.equal(majorityOf({ approve: 5, remove: 5, spam: 0 }), null);
  });

  test('no votes returns null', () => {
    assert.equal(majorityOf({ approve: 0, remove: 0, spam: 0 }), null);
  });

  test('clear winner wins', () => {
    assert.equal(majorityOf({ approve: 1, remove: 9, spam: 2 }), 'remove');
  });
});

describe('share grid', () => {
  test('grid has two rows of five plus score and streak lines', () => {
    const queue = getDailyQueue('2026-12-05');
    const decisions = queue.map((p) => ({ postId: p.id, verdict: p.verdict }));
    const result = scoreDecisions(decisions, queue, new Map());
    const grid = buildShareGrid('2026-12-05', result.perPost, result.total, 3);
    assert.ok(grid.includes('Mod Queue Daily'));
    assert.ok(grid.includes(`Score: ${MAX_SCORE}/${MAX_SCORE}`));
    assert.ok(grid.includes('3-day streak'));
    assert.equal((grid.match(/✅/g) ?? []).length, 10);
  });
});

describe('dates', () => {
  test('yesterday handles month boundaries', () => {
    assert.equal(yesterdayDateStr('2026-12-05'), '2026-12-04');
    assert.equal(yesterdayDateStr('2026-03-01'), '2026-02-28');
    assert.equal(yesterdayDateStr('2026-01-01'), '2025-12-31');
  });
});
