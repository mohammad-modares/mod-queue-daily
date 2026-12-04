import type { LeaderboardEntry, PerPostResult, PublicPost, Verdict } from './scoring.ts';

export type GameResult = {
  date: string;
  username: string;
  score: number;
  keyScore: number;
  communityScore: number;
  streak: number;
  perPost: PerPostResult[];
  shareGrid: string;
};

export type TodayResponse = {
  type: 'today';
  date: string;
  username: string;
  streak: number;
  played: boolean;
  queue: PublicPost[];
  result: GameResult | null;
  leaderboard: LeaderboardEntry[];
};

export type SubmitRequest = {
  decisions: { postId: string; verdict: Verdict }[];
};

export type SubmitResponse = {
  type: 'submit';
  date: string;
  username: string;
  score: number;
  keyScore: number;
  communityScore: number;
  streak: number;
  perPost: PerPostResult[];
  shareGrid: string;
  leaderboard: LeaderboardEntry[];
};

export type LeaderboardResponse = {
  type: 'leaderboard';
  date: string;
  entries: LeaderboardEntry[];
  you: { username: string; score: number; rank: number } | null;
};

export type ErrorResponse = {
  status: 'error';
  message: string;
};
