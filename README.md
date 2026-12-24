<div align="center">
  <img src="src/app/icon.svg" alt="gym logo" width="64" height="64" />
  <h1>gym</h1>
  <p>Mobile-first Metro workout tracker for Akash and Achini, built with Next.js, Convex, and Cloudflare Workers.</p>
</div>

## Overview

`gym` tracks a Monday through Saturday training schedule for two profiles, `akash` and `achini`. Each day holds up to seven exercise slots with per-exercise notes and cycle completion state. Days advance at 12:00 a.m. Sri Lankan time after at least one workout on a day is completed, and a daily Convex cron job at `18:30 UTC` clears finished cycles at 12:00 a.m. Sri Lankan time.

## Features

- **Profile switching.** Switch between `akash` and `achini` profiles from the home screen, persisted per device in IndexedDB via Dexie.
- **Weekly workout schedule.** View Monday through Saturday tiles, open a day to mark exercises complete or edit notes, and edit exercise names in the schedule carousel.
- **Real-time sync.** Workout slots, notes, and completion dates sync across devices through Convex queries and mutations.
- **Dark and light themes.** Toggle between dark and light Metro themes, saved locally in IndexedDB.
- **URL-driven navigation.** Screen state (`home`, `day`, `edit`) and active parameters stay synced with URL search params via `nuqs`.

## Tech stack

| Layer                  | Technology                                      |
| ---------------------- | ----------------------------------------------- |
| Framework              | Next.js 16 (React 19, React Compiler)           |
| Styling                | Tailwind CSS v4                                 |
| Backend                | Convex                                          |
| Local storage          | Dexie (IndexedDB)                               |
| URL state              | `nuqs`                                          |
| Hosting                | Cloudflare Workers via `@opennextjs/cloudflare` |
| Type checking          | `tsrs`                                          |
| Linting and formatting | Biome                                           |
| Package manager        | Bun                                             |

## Getting started

### Prerequisites

- [Bun](https://bun.sh/) (`1.4.3` or compatible)
- A [Convex](https://www.convex.dev/) project

### Setup

1. Install dependencies:

   ```bash
   bun install
   ```

2. Configure environment variables in `.env.local`:

   ```bash
   CONVEX_DEPLOYMENT=<your-convex-deployment>
   NEXT_PUBLIC_CONVEX_URL=<your-convex-url>
   NEXT_PUBLIC_CONVEX_SITE_URL=<your-convex-site-url>
   ```

3. Start the Convex dev backend in one terminal:

   ```bash
   bunx convex dev
   ```

4. Start the Next.js development server in another terminal:

   ```bash
   bun dev
   ```

5. Open `http://localhost:3000` in your browser.

> [!NOTE]
> `next.config.ts` initializes `@opennextjs/cloudflare` for local development automatically.

## Scripts

| Command              | Description                                                                 |
| -------------------- | --------------------------------------------------------------------------- |
| `bun dev`            | Start the Next.js development server                                        |
| `bun run typecheck`  | Generate Next.js route types and type-check app and Convex code with `tsrs` |
| `bun run build`      | Run `tsrs` type-checking and build the Next.js production bundle            |
| `bun run start`      | Start the Next.js production server                                         |
| `bun run lint`       | Run Biome checks (`biome check`)                                            |
| `bun run format`     | Format files with Biome (`biome format --write`)                            |
| `bun run preview`    | Build and preview locally with OpenNext and Wrangler                        |
| `bun run deploy`     | Build and deploy to Cloudflare Workers                                      |
| `bun run upload`     | Build and upload a Worker version to Cloudflare                             |
| `bun run cf-typegen` | Generate `cloudflare-env.d.ts` from `wrangler.jsonc`                        |

## Project structure

```text
convex/
  crons.ts             Daily cron job to clear completed workout cycles
  schema.ts            Convex schema for the workouts table
  workouts.ts          Queries and mutations for workout slots, notes, and completion
src/
  app/
    globals.css        Metro theme variables and layout styles
    icon.svg           2x2 Metro tile app icon
    layout.tsx         Root layout with Outfit font, NuqsAdapter, and ConvexClientProvider
    page.tsx           Entry page rendering GymApp
  components/
    ConvexClientProvider.tsx
    gym/
      constants.ts     Profiles, days, slot indices, and tile colors
      DayWorkoutScreen.tsx
      db.ts            Dexie database for device profile and theme preferences
      EditScheduleCarouselScreen.tsx
      GymApp.tsx       Main client shell and turnstile view transitions
      HomeScreen.tsx
      searchParams.ts  nuqs search-param parsers
```

## Deployment

The project deploys to Cloudflare Workers using `@opennextjs/cloudflare` and `wrangler.jsonc`, with an R2 bucket (`NEXT_INC_CACHE_R2_BUCKET`) for incremental cache storage and a custom domain route (`gym.akashdesilva.dev`).

> [!IMPORTANT]
> Make sure `NEXT_PUBLIC_CONVEX_URL` and any required Cloudflare bindings are configured in your deployment environment before running `bun run deploy`.

```bash
bun run deploy
```
