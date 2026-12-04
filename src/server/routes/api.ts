import { Hono } from 'hono';
import { context, reddit, redis } from '@devvit/web/server';
import { getDailyQueue, majorityOf, scoreDecisions, toPublicPost } from '../../shared/scoring';
import type {
  CommunityVotes,
  LeaderboardEntry,
  PublicPost,
  Verdict,
} from '../../shared/scoring';
import type {
  ErrorResponse,
  GameResult,
  LeaderboardResponse,
  SubmitRequest,
  SubmitResponse,
  TodayResponse,
} from '../../shared/api';
import { getTodayDateStr, yesterdayDateStr, buildShareGrid } from '../../shared/scoring';

const DAY_TTL_SECONDS = 3 * 24 * 60 * 60;

const playedKey = (date: string) => `mqd:played:${date}`;
const votesKey = (date: string, postId: string) => `mqd:votes:${date}:${postId}`;
const boardKey = (date: string) => `mqd:board:${date}`;
const streakKey = (username: string) => `mqd:streak:${username}`;
const lastPlayedKey = (username: string) => `mqd:lastplayed:${username}`;

const parseCount = (value: string | undefined): number => {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
};

const readLeaderboard = async (date: string): Promise<LeaderboardEntry[]> => {
  const raw = await redis.hGetAll(boardKey(date));
  const entries: LeaderboardEntry[] = Object.entries(raw).map(([username, score]) => ({
    username,
    score: parseCount(score),
  }));
  entries.sort((a, b) => b.score - a.score || a.username.localeCompare(b.username));
  return entries.slice(0, 10);
};

const readVotes = async (date: string, postId: string): Promise<CommunityVotes> => {
  const raw = await redis.hGetAll(votesKey(date, postId));
  return {
    approve: parseCount(raw['approve']),
    remove: parseCount(raw['remove']),
    spam: parseCount(raw['spam']),
  };
};

export const api = new Hono();

/** Today's queue + player state (streak, already played, leaderboard). */
api.get('/today', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'postId is required but missing from context' },
      400,
    );
  }

  try {
    const date = getTodayDateStr();
    const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
    const queue = getDailyQueue(date);
    const publicQueue: PublicPost[] = queue.map(toPublicPost);

    const [playedJson, streakRaw, leaderboard] = await Promise.all([
      redis.hGet(playedKey(date), username),
      redis.get(streakKey(username)),
      readLeaderboard(date),
    ]);

    let result: GameResult | null = null;
    if (playedJson) {
      try {
        result = JSON.parse(playedJson) as GameResult;
      } catch {
        result = null;
      }
    }

    return c.json<TodayResponse>({
      type: 'today',
      date,
      username,
      streak: parseCount(streakRaw),
      played: result !== null,
      queue: publicQueue,
      result,
      leaderboard,
    });
  } catch (error) {
    console.error(`API today error for post ${postId}:`, error);
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Failed to load today’s queue' },
      500,
    );
  }
});

/** Submit one day of mod calls. One play per day per user, enforced atomically. */
api.post('/submit', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'postId is required but missing from context' },
      400,
    );
  }

  try {
    const date = getTodayDateStr();
    const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
    const queue = getDailyQueue(date);
    const queueIds = new Set(queue.map((p) => p.id));

    const body = await c.req.json<SubmitRequest>();
    const decisions = Array.isArray(body?.decisions) ? body.decisions : [];
    const validVerdicts: Verdict[] = ['approve', 'remove', 'spam'];
    const seen = new Set<string>();
    const clean: { postId: string; verdict: Verdict }[] = [];
    for (const d of decisions) {
      if (
        typeof d?.postId !== 'string' ||
        !queueIds.has(d.postId) ||
        !validVerdicts.includes(d.verdict) ||
        seen.has(d.postId)
      ) {
        return c.json<ErrorResponse>(
          { status: 'error', message: 'Decisions must cover today’s queue exactly once each' },
          400,
        );
      }
      seen.add(d.postId);
      clean.push({ postId: d.postId, verdict: d.verdict });
    }
    if (clean.length !== queue.length) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'Decisions must cover today’s queue exactly once each' },
        400,
      );
    }

    // Already played? The claim below is atomic, but check first for a clean error.
    const already = await redis.hGet(playedKey(date), username);
    if (already) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'You already played today — come back tomorrow!' },
        409,
      );
    }

    // Community majorities as they stand BEFORE this player's votes land.
    const majorities = new Map<string, { majority: Verdict | null; totalVotes: number }>();
    for (const post of queue) {
      const votes = await readVotes(date, post.id);
      const totalVotes = votes.approve + votes.remove + votes.spam;
      majorities.set(post.id, { majority: majorityOf(votes), totalVotes });
    }

    const scored = scoreDecisions(clean, queue, majorities);

    // Streak: +1 if yesterday was played, otherwise a fresh streak of 1.
    const lastPlayed = await redis.get(lastPlayedKey(username));
    const prevStreak = parseCount(await redis.get(streakKey(username)));
    const streak = lastPlayed === yesterdayDateStr(date) ? prevStreak + 1 : 1;

    const shareGrid = buildShareGrid(date, scored.perPost, scored.total, streak);
    const result: GameResult = {
      date,
      username,
      score: scored.total,
      keyScore: scored.keyScore,
      communityScore: scored.communityScore,
      streak,
      perPost: scored.perPost,
      shareGrid,
    };

    // Atomic one-play claim: only the first submit for this user/day wins.
    const claimed = await redis.hSetNX(playedKey(date), username, JSON.stringify(result));
    if (claimed === 0) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'You already played today — come back tomorrow!' },
        409,
      );
    }

    // Record this player's votes, leaderboard score and streak.
    for (const d of clean) {
      await redis.hIncrBy(votesKey(date, d.postId), d.verdict, 1);
    }
    await redis.hSet(boardKey(date), { [username]: String(scored.total) });
    await redis.set(streakKey(username), String(streak));
    await redis.set(lastPlayedKey(username), date);
    await redis.expire(playedKey(date), DAY_TTL_SECONDS);
    await redis.expire(boardKey(date), DAY_TTL_SECONDS);
    for (const post of queue) {
      await redis.expire(votesKey(date, post.id), DAY_TTL_SECONDS);
    }

    const leaderboard = await readLeaderboard(date);
    return c.json<SubmitResponse>({
      type: 'submit',
      date,
      username,
      score: scored.total,
      keyScore: scored.keyScore,
      communityScore: scored.communityScore,
      streak,
      perPost: scored.perPost,
      shareGrid,
      leaderboard,
    });
  } catch (error) {
    console.error(`API submit error for post ${postId}:`, error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Failed to submit your queue' }, 500);
  }
});

/** Today's leaderboard (top 10) + the requesting player's rank, if they played. */
api.get('/leaderboard', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'postId is required but missing from context' },
      400,
    );
  }

  try {
    const date = getTodayDateStr();
    const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
    const raw = await redis.hGetAll(boardKey(date));
    const all: LeaderboardEntry[] = Object.entries(raw).map(([name, score]) => ({
      username: name,
      score: parseCount(score),
    }));
    all.sort((a, b) => b.score - a.score || a.username.localeCompare(b.username));
    const rank = all.findIndex((e) => e.username === username);
    const you =
      rank >= 0 && all[rank] !== undefined
        ? { username, score: all[rank].score, rank: rank + 1 }
        : null;
    return c.json<LeaderboardResponse>({
      type: 'leaderboard',
      date,
      entries: all.slice(0, 10),
      you,
    });
  } catch (error) {
    console.error(`API leaderboard error for post ${postId}:`, error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Failed to load the leaderboard' }, 500);
  }
});
