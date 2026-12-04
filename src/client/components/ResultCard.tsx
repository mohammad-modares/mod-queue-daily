import { showToast } from '@devvit/web/client';
import type { GameResult } from '../../shared/api';
import type { LeaderboardEntry, PublicPost, Verdict } from '../../shared/scoring';
import { formatDateLong, MAX_SCORE } from '../../shared/scoring';

const VERDICT_LABEL: Record<Verdict, string> = {
  approve: 'Approve',
  remove: 'Remove',
  spam: 'Spam',
};

const VERDICT_STYLE: Record<Verdict, string> = {
  approve: 'bg-[#e6f4ea] text-[#1a7f37]',
  remove: 'bg-[#fef3e2] text-[#9a6700]',
  spam: 'bg-[#fdecea] text-[#c62828]',
};

type ResultCardProps = {
  result: GameResult;
  queue: PublicPost[];
  leaderboard: LeaderboardEntry[];
};

export const ResultCard = ({ result, queue, leaderboard }: ResultCardProps) => {
  const postById = new Map(queue.map((p) => [p.id, p]));

  const copyGrid = async () => {
    try {
      await navigator.clipboard.writeText(result.shareGrid);
      showToast('Result copied — paste it as a comment!');
    } catch {
      showToast('Copy did not work — long-press the grid to copy it.');
    }
  };

  return (
    <div className="flex w-full max-w-[560px] flex-col gap-4">
      <div className="rounded-2xl border border-[#e8e0d5] bg-white p-5 text-center shadow-sm">
        <p className="text-xs font-bold tracking-widest text-[#8a8175] uppercase">
          {formatDateLong(result.date)} — queue cleared
        </p>
        <p className="mt-1 text-5xl font-extrabold text-[#d93900]">
          {result.score}
          <span className="text-xl font-semibold text-[#5c554b]"> / {MAX_SCORE}</span>
        </p>
        <p className="mt-1 text-sm text-[#5c554b]">
          {result.streak > 1 ? `${result.streak}-day streak — keep it alive tomorrow!` : 'Day one in the books.'}
        </p>

        <div className="mt-4 flex flex-col gap-2 text-left">
          <div>
            <div className="mb-1 flex justify-between text-xs font-semibold">
              <span>Mod team key</span>
              <span>
                {result.keyScore} / 70
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-[#f0e9df]">
              <div
                className="h-full rounded-full bg-[#1a7f37]"
                style={{ width: `${(result.keyScore / 70) * 100}%` }}
              />
            </div>
          </div>
          <div>
            <div className="mb-1 flex justify-between text-xs font-semibold">
              <span>Community majority</span>
              <span>
                {result.communityScore} / 30
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-[#f0e9df]">
              <div
                className="h-full rounded-full bg-[#d93900]"
                style={{ width: `${(result.communityScore / 30) * 100}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-[#e8e0d5] bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-base font-bold">Your calls</h2>
        <ul className="flex flex-col gap-2">
          {result.perPost.map((r) => {
            const post = postById.get(r.postId);
            const correct = r.decision === r.verdict;
            return (
              <li
                key={r.postId}
                className="flex items-start gap-2.5 rounded-xl bg-[#faf6ef] px-3 py-2.5"
              >
                <span className="mt-0.5 text-base leading-none" aria-label={correct ? 'correct' : 'wrong'}>
                  {correct ? '✅' : '❌'}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">
                    {post ? post.title : r.postId}
                  </p>
                  <p className="mt-0.5 text-xs text-[#5c554b]">
                    You said{' '}
                    <span className={`rounded px-1.5 py-0.5 font-semibold ${VERDICT_STYLE[r.decision]}`}>
                      {VERDICT_LABEL[r.decision]}
                    </span>{' '}
                    · Mod team said{' '}
                    <span className={`rounded px-1.5 py-0.5 font-semibold ${VERDICT_STYLE[r.verdict]}`}>
                      {VERDICT_LABEL[r.verdict]}
                    </span>
                    {r.majority !== null && (
                      <>
                        {' '}· Community: {VERDICT_LABEL[r.majority]}
                      </>
                    )}
                    {r.usedFallback && (
                      <> · Community too small yet — key counted double</>
                    )}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {leaderboard.length > 0 && (
        <div className="rounded-2xl border border-[#e8e0d5] bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-base font-bold">Top Mods today</h2>
          <ol className="flex flex-col gap-1.5">
            {leaderboard.map((entry, i) => (
              <li key={entry.username} className="flex items-center justify-between text-sm">
                <span className="font-semibold">
                  <span className="mr-2 inline-block w-5 text-[#8a8175]">{i + 1}.</span>
                  {entry.username === result.username ? (
                    <span className="text-[#d93900]">{entry.username} (you)</span>
                  ) : (
                    entry.username
                  )}
                </span>
                <span className="font-bold">{entry.score}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="rounded-2xl border border-[#e8e0d5] bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-base font-bold">Share your shift</h2>
        <pre className="overflow-x-auto rounded-xl bg-[#1a1a1a] p-3 font-mono text-[13px] leading-relaxed whitespace-pre-wrap text-[#f5f0e6]">
          {result.shareGrid}
        </pre>
        <button
          className="mt-3 w-full rounded-full bg-[#d93900] py-3 text-base font-bold text-white transition-colors hover:bg-[#b23400]"
          onClick={() => void copyGrid()}
        >
          Copy result to share
        </button>
        <p className="mt-2 text-center text-xs text-[#8a8175]">
          Paste it as a comment on the post and compare with other mods.
        </p>
      </div>
    </div>
  );
};
