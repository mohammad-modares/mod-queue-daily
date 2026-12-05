# Mod Queue Daily

A daily game for Reddit, built with [Devvit Web](https://developers.reddit.com/).
You are the mod on duty: every day a fresh queue of 10 fictional posts lands
in your mod queue. For each one you call **Approve**, **Remove**, or **Spam** —
then see how your calls match the mod team's answer key and the live
community majority.

Built for **Reddit's Game of the Day Hackathon** (Dec 2026).

## How to play

1. Open the daily post and tap **Play today's queue**.
2. Read each post. The rule hint under it tells you which community rule it
   touches.
3. Call it: **Approve** (fits the rules), **Remove** (breaks a rule), or
   **Spam** (scam, ad, or link-spam).
4. After all 10, review your calls and submit. You get **one play a day**.

## Scoring (out of 100)

- **70 points — the mod team key:** 7 points for every call that matches the
  fictional mod team's answer key.
- **30 points — the community majority:** 3 points for every call that matches
  what most players chose for that post. While a post has fewer than 3
  community votes, this part falls back to the key, so early players are never
  punished for an empty room.

Your **streak** grows by one for every consecutive day you play. The **Top
Mods** leaderboard shows the day's best scores. The result card gives you a
shareable emoji grid (✅/❌ per case) to paste as a comment.

## How it works

- **Daily queue:** the 10 posts for a day are picked by a deterministic
  seeded shuffle (mulberry32, seeded by the UTC date) from a bank of 80
  hand-written fictional posts. Everyone plays the same queue on the same day.
- **One play per day:** enforced in Devvit-hosted Redis (`hSetNX` claim per
  user per day).
- **Community majority:** vote counters in Redis, read before your votes land
  so your own votes never tilt the majority you are scored against.
- **Stack:** React 19 + TypeScript + Tailwind 4 on the client, Hono on the
  Devvit server, Redis for state. No external services, no keys, no payments.

## Project layout

```
devvit.json                 App config (name, entrypoints, menu, trigger)
src/shared/posts.ts         80 fictional posts (the content bank)
src/shared/scoring.ts       Seeded shuffle, daily queue, scoring, share grid
src/shared/api.ts           API request/response types
src/client/splash.tsx       Inline feed card: teaser + streak + Play
src/client/game.tsx         Expanded view: queue, review, submit
src/client/components/ResultCard.tsx
                            Score breakdown, calls, leaderboard, share grid
src/server/routes/api.ts    GET /api/today, POST /api/submit, GET /api/leaderboard
src/server/core/post.ts     Creates the daily post
```

## Development

Prerequisites: Node 24+ (the template pins 24.18.0 in `.nvmrc`).

```bash
npm install
npx devvit login          # connect your Reddit account (browser OAuth)
npm run dev               # playtest on Reddit (npm run dev = devvit playtest)
```

Useful commands:

```bash
npm run build             # vite build (client + server)
npm run test:types        # tsc --build
npm run test:unit         # node --test on src/**/*.test.ts
npm run lint              # eslint
npm run deploy            # typecheck + lint + devvit upload (NOT public)
```

Do **not** run `devvit publish` — the hackathon rules ask that the app stay
unpublished until the hackathon ends. Upload + playtest only.

## Demo

- App listing: https://developers.reddit.com/apps/daily-mod-queue
- Demo post: https://www.reddit.com/r/daily_mod_queue/comments/1ydflv1/mod_queue_daily_dec_5_2026/
- Demo video: https://www.youtube.com/watch?v=uyOa6gqfOYw

## License

MIT — see [LICENSE](LICENSE).
