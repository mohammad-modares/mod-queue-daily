import { POSTS, type ModPost, type Verdict } from './posts.ts';

export type { ModPost, Verdict };

export const QUEUE_SIZE = 10;
export const KEY_POINTS_PER_POST = 7;
export const COMMUNITY_POINTS_PER_POST = 3;
export const MAX_SCORE = QUEUE_SIZE * (KEY_POINTS_PER_POST + COMMUNITY_POINTS_PER_POST);
export const MIN_COMMUNITY_VOTES = 3;

export type PublicPost = Omit<ModPost, 'verdict'>;

export type PerPostResult = {
  postId: string;
  decision: Verdict;
  verdict: Verdict;
  majority: Verdict | null;
  keyPoints: number;
  communityPoints: number;
  usedFallback: boolean;
};

export type ScoreResult = {
  keyScore: number;
  communityScore: number;
  total: number;
  perPost: PerPostResult[];
};

export type CommunityVotes = {
  approve: number;
  remove: number;
  spam: number;
};

export type LeaderboardEntry = {
  username: string;
  score: number;
};

/** UTC date as YYYY-MM-DD. All daily logic keys off UTC so every player shares one day. */
export const getTodayDateStr = (now: Date = new Date()): string =>
  now.toISOString().slice(0, 10);

export const formatDateLong = (dateStr: string): string => {
  const [year, month, day] = dateStr.split('-').map(Number);
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const monthName = months[(month ?? 1) - 1] ?? 'Jan';
  return `${monthName} ${day}, ${year}`;
};

/** FNV-1a hash of a string — deterministic seed for the daily shuffle. */
export const hashString = (value: string): number => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
};

/** mulberry32 — small deterministic PRNG. Same seed always gives the same stream. */
export const mulberry32 = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** Deterministic shuffle: same input order + seed always gives the same output. */
export const seededShuffle = <T>(items: readonly T[], seed: number): T[] => {
  const out = [...items];
  const rand = mulberry32(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = out[i] as T;
    out[i] = out[j] as T;
    out[j] = tmp;
  }
  return out;
};

/** The 10 posts for a given UTC date — the same queue for every player that day. */
export const getDailyQueue = (dateStr: string): ModPost[] =>
  seededShuffle(POSTS, hashString(dateStr)).slice(0, QUEUE_SIZE);

/** The queue as the client sees it — verdicts stay on the server. */
export const toPublicPost = (post: ModPost): PublicPost => {
  const { verdict: _verdict, ...rest } = post;
  return rest;
};

/** Majority verdict from vote counts. Null on a tie or when there are no votes. */
export const majorityOf = (votes: CommunityVotes): Verdict | null => {
  const entries: [Verdict, number][] = [
    ['approve', votes.approve],
    ['remove', votes.remove],
    ['spam', votes.spam],
  ];
  const total = entries.reduce((sum, [, count]) => sum + count, 0);
  if (total === 0) return null;
  let best: Verdict | null = null;
  let bestCount = -1;
  let tied = false;
  for (const [verdict, count] of entries) {
    if (count > bestCount) {
      best = verdict;
      bestCount = count;
      tied = false;
    } else if (count === bestCount) {
      tied = true;
    }
  }
  return tied ? null : best;
};

/**
 * Score one day of decisions.
 *
 * Key component (70%): 7 points per decision matching the mod team's answer key.
 * Community component (30%): 3 points per decision matching the live community
 * majority for that post. When a post has fewer than MIN_COMMUNITY_VOTES total
 * votes (or the majority is tied), the community points fall back to the key
 * result for that post — so early players are never punished for an empty room.
 */
export const scoreDecisions = (
  decisions: { postId: string; verdict: Verdict }[],
  queue: ModPost[],
  majorities: Map<string, { majority: Verdict | null; totalVotes: number }>,
): ScoreResult => {
  const perPost: PerPostResult[] = queue.map((post) => {
    const decision = decisions.find((d) => d.postId === post.id);
    const chosen: Verdict = decision?.verdict ?? 'approve';
    const keyMatch = chosen === post.verdict;
    const keyPoints = keyMatch ? KEY_POINTS_PER_POST : 0;

    const info = majorities.get(post.id);
    const hasCommunity =
      info !== undefined && info.majority !== null && info.totalVotes >= MIN_COMMUNITY_VOTES;
    const usedFallback = !hasCommunity;
    const communityPoints = hasCommunity
      ? chosen === info.majority
        ? COMMUNITY_POINTS_PER_POST
        : 0
      : keyMatch
        ? COMMUNITY_POINTS_PER_POST
        : 0;

    return {
      postId: post.id,
      decision: chosen,
      verdict: post.verdict,
      majority: hasCommunity ? info.majority : null,
      keyPoints,
      communityPoints,
      usedFallback,
    };
  });

  const keyScore = perPost.reduce((sum, r) => sum + r.keyPoints, 0);
  const communityScore = perPost.reduce((sum, r) => sum + r.communityPoints, 0);
  return { keyScore, communityScore, total: keyScore + communityScore, perPost };
};

/** Shareable result grid, e.g. "Mod Queue Daily — Dec 4, 2026\n✅✅❌✅..." */
export const buildShareGrid = (
  dateStr: string,
  perPost: PerPostResult[],
  total: number,
  streak: number,
): string => {
  const rows: string[] = [];
  for (let i = 0; i < perPost.length; i += 5) {
    rows.push(
      perPost
        .slice(i, i + 5)
        .map((r) => (r.decision === r.verdict ? '✅' : '❌'))
        .join(''),
    );
  }
  const streakLine = streak > 1 ? `\n🔥 ${streak}-day streak` : '';
  return `Mod Queue Daily — ${formatDateLong(dateStr)}\n${rows.join('\n')}\nScore: ${total}/${MAX_SCORE}${streakLine}`;
};

/** UTC date string for yesterday, used for streak continuity. */
export const yesterdayDateStr = (dateStr: string): string => {
  const [year, month, day] = dateStr.split('-').map(Number);
  const d = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1));
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};
