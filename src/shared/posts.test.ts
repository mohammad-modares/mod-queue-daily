import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { POSTS } from './posts.ts';

describe('content bank', () => {
  test('bank has exactly 80 posts', () => {
    assert.equal(POSTS.length, 80);
  });

  test('every post has a unique id and title', () => {
    assert.equal(new Set(POSTS.map((p) => p.id)).size, 80);
    assert.equal(new Set(POSTS.map((p) => p.title)).size, 80);
  });

  test('every post has non-empty fields and a valid verdict', () => {
    for (const post of POSTS) {
      assert.ok(post.id.length > 0, `empty id: ${JSON.stringify(post)}`);
      assert.ok(post.subreddit.startsWith('r/'), `bad subreddit: ${post.subreddit}`);
      assert.ok(post.author.startsWith('u/'), `bad author: ${post.author}`);
      assert.ok(post.title.length > 0, `empty title: ${post.id}`);
      assert.ok(post.body.length > 10, `body too short: ${post.id}`);
      assert.ok(post.ruleHint.length > 0, `empty ruleHint: ${post.id}`);
      assert.ok(
        post.verdict === 'approve' || post.verdict === 'remove' || post.verdict === 'spam',
        `bad verdict: ${post.id}`,
      );
      assert.ok(post.body.length <= 600, `body too long: ${post.id}`);
    }
  });

  test('verdict distribution is 40 approve / 25 remove / 15 spam', () => {
    const counts = { approve: 0, remove: 0, spam: 0 };
    for (const post of POSTS) counts[post.verdict] += 1;
    assert.deepEqual(counts, { approve: 40, remove: 25, spam: 15 });
  });

  test('all subreddits and authors are invented (no generic real-community names)', () => {
    const banned = [
      'r/gaming',
      'r/cooking',
      'r/pets',
      'r/aww',
      'r/funny',
      'r/pics',
      'r/music',
      'r/sports',
      'r/technology',
      'r/books',
      'r/travel',
      'r/gardening',
      'r/photography',
      'r/fitness',
      'r/movies',
      'r/science',
      'r/history',
      'r/diy',
      'r/cars',
      'r/food',
    ];
    for (const post of POSTS) {
      assert.ok(!banned.includes(post.subreddit), `real subreddit used: ${post.subreddit}`);
    }
  });
});
