import './index.css';

import { showToast } from '@devvit/web/client';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type {
  ErrorResponse,
  GameResult,
  SubmitResponse,
  TodayResponse,
} from '../shared/api';
import type { PublicPost, Verdict } from '../shared/scoring';
import { formatDateLong, MAX_SCORE, QUEUE_SIZE } from '../shared/scoring';
import { ResultCard } from './components/ResultCard';

const VERDICTS: {
  value: Verdict;
  label: string;
  hint: string;
  active: string;
  base: string;
}[] = [
  {
    value: 'approve',
    label: 'Approve',
    hint: 'Fits the rules — let it stay',
    active: 'border-[#1a7f37] bg-[#e6f4ea]',
    base: 'border-[#d8cfc2] bg-white hover:border-[#1a7f37]',
  },
  {
    value: 'remove',
    label: 'Remove',
    hint: 'Breaks a rule — take it down',
    active: 'border-[#9a6700] bg-[#fef3e2]',
    base: 'border-[#d8cfc2] bg-white hover:border-[#9a6700]',
  },
  {
    value: 'spam',
    label: 'Spam',
    hint: 'Scam, ad, or link-spam',
    active: 'border-[#c62828] bg-[#fdecea]',
    base: 'border-[#d8cfc2] bg-white hover:border-[#c62828]',
  },
];

type Phase = 'playing' | 'review' | 'submitting' | 'done';

export const App = () => {
  const [today, setToday] = useState<TodayResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [decisions, setDecisions] = useState<Record<string, Verdict>>({});
  const [phase, setPhase] = useState<Phase>('playing');
  const [result, setResult] = useState<GameResult | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch('/api/today');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: TodayResponse = await res.json();
        if (data.type !== 'today') throw new Error('Unexpected response');
        setToday(data);
        if (data.played && data.result) {
          setResult(data.result);
          setPhase('done');
        }
      } catch (err) {
        console.error('Failed to load today', err);
        setLoadError('Could not load today’s queue. Check your connection and reopen the post.');
      }
    };
    void load();
  }, []);

  const queue: PublicPost[] = today?.queue ?? [];
  const current: PublicPost | undefined = queue[index];
  const decidedCount = Object.keys(decisions).length;

  const choose = (verdict: Verdict) => {
    if (!current) return;
    const next = { ...decisions, [current.id]: verdict };
    setDecisions(next);
    if (index + 1 < queue.length) {
      setIndex(index + 1);
    } else {
      setPhase('review');
    }
  };

  const submit = async () => {
    if (!today) return;
    setPhase('submitting');
    try {
      const res = await fetch('/api/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decisions: queue.map((p) => ({
            postId: p.id,
            verdict: decisions[p.id] ?? 'approve',
          })),
        }),
      });
      const data: SubmitResponse | ErrorResponse = await res.json();
      if (!res.ok || !('type' in data) || data.type !== 'submit') {
        const message =
          'message' in data && typeof data.message === 'string'
            ? data.message
            : 'Something went wrong while submitting.';
        showToast(message);
        setPhase('review');
        return;
      }
      setResult({
        date: data.date,
        username: data.username,
        score: data.score,
        keyScore: data.keyScore,
        communityScore: data.communityScore,
        streak: data.streak,
        perPost: data.perPost,
        shareGrid: data.shareGrid,
      });
      setToday((prev) =>
        prev ? { ...prev, played: true, leaderboard: data.leaderboard } : prev,
      );
      setPhase('done');
    } catch (err) {
      console.error('Failed to submit', err);
      showToast('Could not submit — check your connection and try again.');
      setPhase('review');
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center bg-[#fff8f0] px-4 py-5 text-[#1a1a1a]">
      <header className="mb-4 flex w-full max-w-[560px] items-center justify-between">
        <div>
          <p className="text-[11px] font-bold tracking-widest text-[#d93900] uppercase">
            Mod Queue Daily
          </p>
          <p className="text-sm text-[#5c554b]">
            {today ? formatDateLong(today.date) : 'Today'}
          </p>
        </div>
        {today && today.streak > 0 && (
          <span className="rounded-full bg-[#fef3e2] px-3 py-1 text-sm font-bold text-[#9a6700]">
            {today.streak}-day streak
          </span>
        )}
      </header>

      {loadError ? (
        <p className="rounded-2xl border border-[#e8e0d5] bg-white p-5 text-center text-sm text-[#5c554b] shadow-sm">
          {loadError}
        </p>
      ) : today === null ? (
        <p className="py-10 text-sm text-[#5c554b]">Loading today’s queue…</p>
      ) : phase === 'done' && result ? (
        <ResultCard
          result={result}
          queue={queue}
          leaderboard={today.leaderboard}
        />
      ) : phase === 'review' ? (
        <div className="flex w-full max-w-[560px] flex-col gap-3">
          <h1 className="text-xl font-extrabold">Review your calls</h1>
          <p className="text-sm text-[#5c554b]">
            Tap any post to change your call, then submit the queue. You get one
            play a day, so make it count.
          </p>
          <ul className="flex flex-col gap-2">
            {queue.map((post, i) => {
              const chosen = decisions[post.id];
              return (
                <li key={post.id}>
                  <button
                    className="flex w-full items-center gap-3 rounded-2xl border border-[#e8e0d5] bg-white p-3 text-left shadow-sm"
                    onClick={() => {
                      setIndex(i);
                      setPhase('playing');
                    }}
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#f0e9df] text-xs font-bold">
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">
                        {post.title}
                      </span>
                      <span className="block text-xs text-[#5c554b]">
                        {post.subreddit}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${
                        chosen === 'approve'
                          ? 'bg-[#e6f4ea] text-[#1a7f37]'
                          : chosen === 'remove'
                            ? 'bg-[#fef3e2] text-[#9a6700]'
                            : 'bg-[#fdecea] text-[#c62828]'
                      }`}
                    >
                      {chosen === 'approve'
                        ? 'Approve'
                        : chosen === 'remove'
                          ? 'Remove'
                          : 'Spam'}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <button
            className="mt-1 w-full rounded-full bg-[#d93900] py-3 text-base font-bold text-white transition-colors hover:bg-[#b23400]"
            onClick={() => void submit()}
          >
            Submit my queue
          </button>
        </div>
      ) : phase === 'submitting' ? (
        <p className="py-10 text-sm text-[#5c554b]">Submitting your queue…</p>
      ) : current ? (
        <div className="flex w-full max-w-[560px] flex-col gap-3">
          <div className="flex items-center justify-between text-xs font-semibold text-[#5c554b]">
            <span>
              Post {index + 1} of {QUEUE_SIZE}
            </span>
            <span>
              {decidedCount} decided
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-[#f0e9df]">
            <div
              className="h-full rounded-full bg-[#d93900] transition-all"
              style={{ width: `${(decidedCount / QUEUE_SIZE) * 100}%` }}
            />
          </div>

          <article
            key={current.id}
            className="animate-[fadein_0.25s_ease-out] rounded-2xl border border-[#e8e0d5] bg-white p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#fdeee7] px-2.5 py-1 text-xs font-bold text-[#b23400]">
                {current.subreddit}
              </span>
              <span className="text-xs text-[#8a8175]">posted by {current.author}</span>
            </div>
            <h1 className="mt-3 text-lg leading-snug font-extrabold">{current.title}</h1>
            <p className="mt-2 text-sm leading-relaxed text-[#3d3831]">{current.body}</p>
            <p className="mt-4 rounded-xl bg-[#fef9e7] px-3 py-2 text-xs font-medium text-[#7a5c00]">
              {current.ruleHint}
            </p>
          </article>

          <div className="flex flex-col gap-2">
            {VERDICTS.map((v) => {
              const selected = decisions[current.id] === v.value;
              return (
                <button
                  key={v.value}
                  className={`flex items-center justify-between rounded-2xl border-2 px-4 py-3 text-left transition-colors ${
                    selected ? v.active : v.base
                  }`}
                  onClick={() => choose(v.value)}
                >
                  <span>
                    <span className="block text-base font-bold">{v.label}</span>
                    <span className="block text-xs text-[#5c554b]">{v.hint}</span>
                  </span>
                  <span className="text-lg font-bold">{selected ? '✓' : '›'}</span>
                </button>
              );
            })}
          </div>

          <div className="flex justify-between">
            <button
              className="rounded-full px-3 py-2 text-sm font-semibold text-[#5c554b] disabled:opacity-40"
              disabled={index === 0}
              onClick={() => setIndex(index - 1)}
            >
              ← Back
            </button>
            <button
              className="rounded-full px-3 py-2 text-sm font-semibold text-[#5c554b]"
              onClick={() => {
                if (decidedCount === QUEUE_SIZE) setPhase('review');
              }}
            >
              {decidedCount === QUEUE_SIZE ? 'Review queue →' : ''}
            </button>
          </div>

          <p className="text-center text-[11px] text-[#8a8175]">
            Score: 70% mod-team key + 30% community majority · One play a day
          </p>
        </div>
      ) : (
        <p className="py-10 text-sm text-[#5c554b]">No posts in today’s queue.</p>
      )}

      <footer className="mt-6 text-center text-[11px] text-[#8a8175]">
        Mod Queue Daily · {today ? `Score to beat: ${MAX_SCORE}` : ''} · A new queue
        lands every day
      </footer>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
