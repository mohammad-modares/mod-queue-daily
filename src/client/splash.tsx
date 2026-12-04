import './index.css';

import { requestExpandedMode, showToast } from '@devvit/web/client';
import { StrictMode, useEffect, useState, type MouseEvent } from 'react';
import { createRoot } from 'react-dom/client';
import type { TodayResponse } from '../shared/api';
import { formatDateLong } from '../shared/scoring';

export const Splash = () => {
  const [today, setToday] = useState<TodayResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch('/api/today');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: TodayResponse = await res.json();
        if (data.type !== 'today') throw new Error('Unexpected response');
        setToday(data);
      } catch (err) {
        console.error('Failed to load today', err);
        setError('Could not load today’s queue. Tap to try again.');
      }
    };
    void load();
  }, []);

  const openGame = (e: MouseEvent) => {
    void requestExpandedMode(e.nativeEvent, 'game');
  };

  const teaserSubs = today?.queue.slice(0, 3) ?? [];

  return (
    <div className="flex flex-col items-center justify-center min-h-screen gap-4 bg-[#fff8f0] px-5 py-6 text-[#1a1a1a]">
      <span className="rounded-full bg-[#d93900] px-3 py-1 text-[11px] font-bold tracking-widest text-white uppercase">
        Daily game
      </span>
      <h1 className="text-center text-[26px] leading-tight font-extrabold">
        Mod Queue Daily
      </h1>
      <p className="text-center text-sm text-[#5c554b]">
        {today ? formatDateLong(today.date) : 'Loading today’s queue…'}
      </p>

      {error ? (
        <button
          className="rounded-full bg-[#1a1a1a] px-5 py-2.5 text-sm font-semibold text-white"
          onClick={() => showToast(error)}
        >
          {error}
        </button>
      ) : today === null ? (
        <p className="text-sm text-[#5c554b]">Loading today’s queue…</p>
      ) : today.played && today.result ? (
        <div className="flex w-full max-w-[320px] flex-col items-center gap-3 rounded-2xl border border-[#e8e0d5] bg-white p-4 text-center shadow-sm">
          <p className="text-lg font-bold">Queue cleared!</p>
          <p className="text-3xl font-extrabold text-[#d93900]">
            {today.result.score}
            <span className="text-base font-semibold text-[#5c554b]"> / 100</span>
          </p>
          <p className="text-sm text-[#5c554b]">
            {today.streak > 1
              ? `You are on a ${today.streak}-day streak.`
              : 'First day in the books.'}
          </p>
          <p className="text-xs text-[#8a8175]">A fresh queue lands tomorrow.</p>
        </div>
      ) : (
        <div className="flex w-full max-w-[320px] flex-col items-center gap-3 rounded-2xl border border-[#e8e0d5] bg-white p-4 text-center shadow-sm">
          <p className="text-base font-semibold">
            10 posts are waiting for a verdict.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {teaserSubs.map((post) => (
              <span
                key={post.id}
                className="rounded-full bg-[#fdeee7] px-2.5 py-1 text-xs font-semibold text-[#b23400]"
              >
                {post.subreddit}
              </span>
            ))}
          </div>
          <p className="text-sm text-[#5c554b]">
            Approve, remove, or mark spam — then see how your calls match the mod
            team and the community.
          </p>
          {today.streak > 0 && (
            <p className="text-sm font-semibold text-[#b25e09]">
              {today.streak}-day streak on the line
            </p>
          )}
          <button
            className="mt-1 flex items-center justify-center rounded-full bg-[#d93900] px-6 py-3 text-base font-bold text-white transition-colors hover:bg-[#b23400]"
            onClick={openGame}
          >
            Play today’s queue
          </button>
        </div>
      )}

      <p className="text-center text-[11px] text-[#8a8175]">
        One queue a day • Your verdicts shape the community score
      </p>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>,
);
