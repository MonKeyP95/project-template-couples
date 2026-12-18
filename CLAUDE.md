# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Status

**Phases 1–3 complete; Phase 4 (Dream-Trip Pipeline), 4.5 (Trip Notes), and 4.6 (Itinerary Editing) shipped.** Foundation, auth + pairing, and the trip workspace are done: sand-and-sea design system, `/home`, `/trips/[slug]` with trips/packing/expenses/itinerary + RLS, Realtime packing, a settle-up budget (partial/overpay), per-trip notes, dark mode, and the desktop 3-col layout.

The itinerary is now a full **location-organized planner**: days grouped under editable locations that can carry an optional **date span**. **Every day is a real `itinerary_days` row**; an empty day is a blank row kept in sync by the `sync_trip_days` triggers, and it edits, selects and drags like any day ("planned" = `isPlannedRow`). **Gap-aware confirm-and-push** runs when an add lands on a taken date — single days, multi-day "added together" blocks (with names), and whole location spans all shift consistently (later planned days + later location spans move; blanks stay gaps; `end_date` follows). A **travel day** is the arrival location's first day, titled "Travel to X", never a location-less day (currently made only when accepting a home trip idea). Trips and dreams share one model: a dream is a trip without dates, its days numbered instead of dated, and it promotes to a dated trip.

**Phase 5 (AI assistant) is shipped.** The agents run against the real Anthropic API (`chat`, `discover`, `suggestion`, `budget-planner`, `itinerary-planner`, `summarize-trip` and others), one editable descriptor file each under `src/lib/ai/agents/`, all executed by the shared `runAgent` in `src/lib/ai/runtime.ts`, with `src/lib/ai/claude.ts` kept as the import seam. No mocks remain. The MCP seam exists in `runAgent` but no server is wired (every descriptor ships `mcpServers: []`).

**There is no "current phase" left.** Phase 6 (integrations) is optional and unstarted; work is now feature slices and backlog items rather than phases. Live punch list in `docs/TODO.md`.

### Commands
- `pnpm dev` — start dev server (Turbopack) on http://localhost:3000
- `pnpm build` — production build
- `pnpm start` — run production build
- `pnpm lint` — ESLint (flat config in `eslint.config.mjs`)
- `pnpm install` — install/refresh deps

There are no tests yet; do not invent a test command until one exists.

## What This Project Is

**Together** — a couples/families travel-planning app. Personal learning project that the user and their partner will actually use. Not a commercial product (yet); treat scope, polish, and operational concerns accordingly.

The differentiator vs. Cozi / Wanderlog / TripIt is that the center of gravity is **the shared trip**, with both partners contributing. See `docs/VISION.md`.

## Source-of-Truth Docs

Read the relevant one before making non-trivial design or scope decisions. Don't duplicate their content into code or new docs.

- `docs/VISION.md` — purpose, target users, "why us"
- `docs/FEATURES.md` — current MVP scope vs. later
- `docs/PLAN.md` — phases; **1–5 shipped, 6 (integrations) optional and unstarted**
- `docs/DESIGN.md` — warm/calm visual language, mobile-first
- `docs/TECH.md` — stack, what's in MVP vs. added later
- `docs/ONTOLOGY.md` — the domain map: travellers, trips, places, mindset, and the tables behind them
- `docs/DECISIONS.md` — non-obvious choices and why. Append a row when you make one.
- `docs/TODO.md` — running task list. Update after completing a task.

## Scope

The original MVP — auth + pairing, create a trip, shared packing list — shipped long ago, along with budget, itinerary and the AI assistant. There is no scope gate to enforce any more.

What replaced it: **build the slice that was asked for, not the platform around it.** Confirm before widening a request into a new subsystem, a new table, or a new provider.

## Stack (current)

- **Next.js 16** (App Router, Turbopack) + **TypeScript 5** — *installed*
- **Tailwind CSS v4** (PostCSS plugin) — *installed*
- **React 19** — *installed*
- **Shadcn/ui** (style `base-nova`, primitives on `@base-ui/react`) — *installed and themed*; `button`, `input`, `dialog` under `@/components/ui`. `cn()` at `@/lib/utils`. Palette is the warm `DESIGN.md` set (OKLCH, light + warm-mocha dark) in `src/app/globals.css`. **Note**: this Button has no `asChild` prop — to style a `Link` as a button, use `buttonVariants(...)` directly.
- **Supabase** — Postgres + Auth + RLS + Realtime — *in use*; schema lives in `supabase/migrations/`, applied **by hand** in the SQL editor (no migration tooling). Every SQL file must be re-runnable.
- **`@supabase/ssr` 0.10** + **`@supabase/supabase-js` 2.106** — clients at `src/lib/supabase/{client,server}.ts`, session refresh in `src/proxy.ts`. No ORM. Cookie pattern: `getAll`/`setAll`.
- **Vercel** for deployment — *connected* (GitHub integration; push to `main` deploys prod, PRs get previews). Live at https://project-template-couples.vercel.app
- **Anthropic Claude** (`@anthropic-ai/sdk` 0.106) — *in use*; see the AI seam under Architectural Principles

Use the latest stable APIs (App Router patterns, Server Actions, `@supabase/ssr` client pattern).

## Architectural Principles

These come from `docs/TECH.md` and `docs/PLAN.md` — keep them in mind on every change:

- **Workspace, not couple.** Schema is `workspaces` + `workspace_members(user_id, role)` from day one. UI may assume 2 members; the data model must not.
- **RLS from day one.** Every shared table has Row-Level Security policies. No "we'll add it later."
- **One AI, one file per agent.** Every model call goes through `runAgent` (`src/lib/ai/runtime.ts`); each agent is one descriptor in `src/lib/ai/agents/` owning its own system prompt, tools and MCP servers, and callers import from `src/lib/ai/claude.ts`. To change an AI's behaviour, edit its descriptor — don't add a provider-agnostic abstraction.
- **Server-first.** Default to Server Components and Server Actions. Reach for client state only on real need.
- **Mobile-first.** Test on a phone viewport, not desktop.

## Working Style for This Repo

From the user's global instructions and project docs — these override default tendencies:

- **One small task at a time.** Validate each increment (build, lint, reason through the data path) before moving on. Don't batch features.
- **Root cause before fix.** Reproduce, prove with evidence, then fix. No speculative patches or workarounds.
- **Don't over-engineer.** No defensive code, no abstractions for hypothetical needs, no error handling for impossible cases. This is a learning project — extra layers actively hurt.
- **No emojis** in code, prints, or logs.
- **Sparse comments.** Prefer clear names; comment only when WHY is non-obvious.
- **Short modules, short functions.** Name things clearly.
- **Keep `README.md` concise** — detail lives in `docs/`.
- **After completing a task**, update `docs/TODO.md`. If a non-obvious choice was made, add a row to `docs/DECISIONS.md`.
- **Offer a fresh session at clean breakpoints.** When work is merged/pushed with a clean tree at a natural task boundary — especially after a long conversation or before starting a new slice — proactively suggest starting a new session (the user often forgets and appreciates the nudge). Offer it; don't force it. Never nag mid-task — only at genuine boundaries.

## Success Criteria and In-App Verification

Two rules that go together. They apply to every spec, plan, and finished slice.

**1. Every spec/plan ends with success criteria.** Written as observable checks someone could fail you on — not a restatement of the task. Split into two lists:

- *Verified by Claude* — build passes, lint clean, types check, this server action writes this column, this pure function returns X for input Y, this query returns rows under RLS as a non-owner member.
- *Verified by the user in-app* — anything that requires looking at the running app: layout, flow, feel, mobile viewport, Realtime actually syncing between two browsers.

If a criterion can't be phrased as pass/fail, it isn't a criterion — cut it or sharpen it.

**2. Claude does not check in the app; the user does.** Don't start the dev server to eyeball a change, don't drive a browser, don't ask for screenshots. Stop at build + lint + the reasoning that the data path is correct.

Consequence for how work is reported: **never say "done", "works", or "verified" for anything that lives behind the UI.** Say *"implemented; build and lint clean; unverified in app"* and hand over the numbered in-app checklist — which is just list 2 of the success criteria. `docs/TODO.md` follows the same split: mark items *implemented* when the code lands, *verified in-app* only after the user confirms.

Exception: if the user explicitly asks Claude to run or screenshot the app, do it.

## Things to Push Back On

The user has explicitly asked for critical feedback. If a request would:

- Widen a slice into a subsystem the user didn't ask for,
- Introduce an ORM, a state library, or a provider-agnostic AI abstraction,
- Add defensive code or speculative abstractions,
- Or contradict a row in `docs/DECISIONS.md`,

…flag it and ask before doing it. Don't silently comply.

## Stack Versions (as of 2026-05)

Installed versions (locked in `pnpm-lock.yaml`): Next.js 16.2.6, React 19.2.4, Tailwind 4.3.0, TypeScript 5.9.3, ESLint 9.39.4, `@anthropic-ai/sdk` 0.106, `@supabase/ssr` 0.10 + `@supabase/supabase-js` 2.106, Shadcn/ui on `@base-ui/react`. Node 24 / pnpm 11.
