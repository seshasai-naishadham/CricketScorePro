# CricketScore Pro

A mobile-first, local-first cricket scorebook built with Next.js 16 App Router, React 19, strict TypeScript, Tailwind CSS 4, shadcn-style Radix primitives, React Hook Form, Zod, Zustand, PostgreSQL, Prisma and pdf-lib.

## Run

Requires Node.js 22.12+ and npm. The app works without a database.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. The first visit opens a clearly labelled, fully configured demo. Choose **New match** for a real match: required match details, both playing XIs and any substitutes, captain and wicketkeeper assignments, then the toss and opening-batter selection. Choose the opening striker and non-striker before each innings. Openers can be corrected using **Select openers** before the first delivery; keeper changes are available in the live bowling card. Not-out batters have highlighted rows and badges in the full scorecard.

```sh
npm test
npm run typecheck
npm run build
npm start
```

This workstation initially had no Node.js. A portable runtime was downloaded to `%LOCALAPPDATA%/CricketScoreTools/node-v22.16.0-win-x64`. The VS Code development task uses it; standard installations can run the commands above. On networks with a private root certificate, Node's `--use-system-ca` flag may be required for Prisma downloads. Do not disable TLS validation.

## PostgreSQL Archive

1. Provision PostgreSQL and set `DATABASE_URL` and a long random `MATCH_API_KEY` from the environment example.
2. Run `npx prisma migrate deploy` to apply the checked-in migration.
3. Use **Cloud archive** in the workspace to connect with the archive key, save the active match, or restore a match.

The archive key is held in component memory only, sent in the Authorization header, and cleared when the dialog closes. Do not put it in `NEXT_PUBLIC_*`, commit it, or use the example placeholder. Cloud writes are explicit; local autosave never waits for the server. An archive key grants access to the entire club archive. This is a single-club deployment model, not multi-user SaaS authentication. Put an identity-aware gateway and rate limiting in front of internet-facing club deployments; use distinct databases/deployments for separate clubs.

### Containers

Set `POSTGRES_PASSWORD` (URL-encode special characters in connection strings) and `MATCH_API_KEY`, then:

```sh
docker compose up --build -d
```

Compose starts PostgreSQL, applies migrations, and starts the non-root standalone app. Terminate HTTPS at your hosting platform/reverse proxy. Back up the database volume. The application does not create secrets or provision cloud infrastructure for you.

## Architecture

```text
App Router server shell
  -> Client workspace and validated setup wizard
      -> Zustand match store
          -> pure delivery-event scoring engine
          -> synchronous localStorage after every mutation
          -> explicit authenticated archive API -> Prisma -> PostgreSQL
      -> client-side pdf-lib -> embedded-font A4 scorebook
Service worker -> cached application shell, fonts, images, JS and CSS
```

The single scoring model powers the dashboard, scorecards, statistics, results and PDF. Scores are derived, never independently edited. A delivery contains striker, non-striker, bowler, runs, extras, dismissal, fielder, incoming batter and timestamp. Undo removes one event and recomputes all affected statistics and strike. Changing an innings or starting a chase is explicit; automatic endings occur at ten wickets, the legal-ball limit or the winning chase score.

### Components

| Module                             | Responsibility                                                                                  |
| ---------------------------------- | ----------------------------------------------------------------------------------------------- |
| `src/components/workspace.tsx`     | Navigation, archives, preferences, recovery, PWA registration                                   |
| `src/components/match-setup.tsx`   | React Hook Form/Zod details, exact playing XIs, substitutes, toss                               |
| `src/components/live-scoring.tsx`  | One-touch scoring, wicket dialogs, bowler changes, scorecards/history, innings break/completion |
| `src/components/score-sheet.tsx`   | PDF preview, print/open, download, mobile fallback                                              |
| `src/components/cloud-archive.tsx` | Protected manual database save/restore and revision conflicts                                   |
| `src/components/ui/`               | Locally owned shadcn-style Button and accessible Radix Dialog                                   |
| `src/lib/scoring.ts`               | Pure cricket rules, statistics, result and strike computation                                   |
| `src/lib/store.ts`                 | Versioned Zustand persistence, mutations and recovery                                           |
| `src/lib/schemas.ts`               | Shared setup, import and API validation                                                         |
| `src/lib/pdf.ts`                   | A4 scorebook layout, embedded fonts, pagination and summaries                                   |
| `src/lib/server/`                  | Prisma singleton, transactional persistence and API authorization                               |

### Database

`MatchRecord` owns a revisioned JSON snapshot plus normalized `MatchTeam`, `MatchPlayer`, `InningsRecord` and `DeliveryRecord` rows. The snapshot preserves all match state for deterministic recovery; normalized rows support future reporting. Deliveries are unique by sequence and client key within an innings. Updates claim a revision and replace child rows in one transaction. Cascades remove dependent data. The schema is designed for explicit archive writes, not a network request on every delivery.

### State & Reliability

- Every recorded delivery and preference change persists locally. A storage error is shown instead of silently reporting success.
- Versioned hydration validates stored matches. Sessions reopen the selected match after interruption.
- JSON backup/import transfers matches between browsers or devices. Archive restore/import replaces the local match with the same ID intentionally; download a local backup before restoring an older copy.
- Browser storage is not a permanent backup. Private browsing, OS storage eviction and clearing site data can remove matches. Export JSON and/or archive periodically.
- Offline scoring works in production after the app assets have cached. The service worker pre-caches the shell/fonts and requests loaded JavaScript/CSS assets from the browser. HTTPS or localhost is required. Service workers are disabled in development to avoid stale hot-reload bundles; use `npm run build` and `npm start` to test offline restarts.
- The scorer is a single-writer workflow. Do not score the same match simultaneously in multiple tabs. Cloud revision conflicts prevent stale remote updates but do not merge simultaneous local scoring.

## Cricket Rules

Legal balls determine overs. Wides and no balls add a penalty and do not consume a legal delivery. Additional no-ball runs can go to the batter, byes, or leg byes. Byes and leg byes do not count against the bowler. Odd completed runs and over endings rotate strike. Free hits persist through illegal deliveries. Bowler quotas use `ceil(overs / 5)`; consecutive overs by one bowler are blocked. Standard post-2022 caught-dismissal placement is used.

Run-outs do not credit the bowler and may dismiss either batter. Retired hurt is neither a wicket nor a delivery; the player may return. Maidens use the bowler's conceded runs for six legal deliveries. Declared innings and abandoned/no-result matches are explicit actions. The second innings target is first-innings total plus one. Runs/wickets victories and ties are calculated automatically.

Scope: two-innings-per-match limited-overs cricket (one per side), 1-200 overs, 11 starting players per side, up to 14 substitutes. DLS, rain-revised targets, penalty runs, super overs, timed-out/obstructing-the-field dismissals, injury-induced mid-over bowler replacement and competition-specific rules are not implemented. Do not use this application as the sole official scoring record for competitions requiring those rules.

## PDF Scorebook

Client-side generation requires no server. PDFs use a traditional ruled A4 landscape scorebook layout inspired by the [provided Melbourne University reference](https://sport.unimelb.edu.au/pdfs/MU-Sport-Cricket-Scoresheet.pdf). Printed form labels remain in DM Sans and Libre Baskerville; match entries use Patrick Hand SC with their original casing preserved instead of forced uppercase. Patrick Hand SC is naturally a small-caps handwriting design. Boundary fours and sixes, wicket marks and wicket figures, and cumulative tally strokes use red ink. Four-run byes and leg byes are not treated as boundaries. Each innings has boxed match details, eleven numbered batting rows with individual scoring strokes and in/out overs, separate dismissal and bowler columns, boundary counts, fall-of-wicket boxes, extras and totals, an eight-row ten-over bowling analysis, a crossed cumulative run tally, a 50-over progress strip, scorer/captain/umpire fields, and the match result and summary. Captain and wicketkeeper designations are included. All three active fonts are embedded and cached for offline export; the handwriting font is embedded in full for reliable glyph rendering. Normal club innings fit one sheet; batting strokes, additional bowlers/overs and totals above 399 use numbered continuation sheets instead of being truncated. Exceptionally long overs have a ruled delivery-record continuation. In/out values are recorded overs, not wall-clock times. This is an independently generated club record, not an official University of Melbourne, Cricket Australia or MyCricket document.

The scorebook also appends partnership tables with starting and ending scores, plus comparative worm, run-rate and Manhattan charts. Wickets are marked on the worm and Manhattan charts.

The test suite verifies A4 dimensions, actual embedded font descriptors, pagination, a full 50-over innings and scoring/PDF timing budgets. Measurements depend on hardware; test thresholds do not constitute a universal device SLA.

## API

All endpoints require `Authorization: Bearer <MATCH_API_KEY>` and return `Cache-Control: no-store`. Without database/key configuration they return 503; local scoring is unaffected. Match payloads use the shared Zod schema. Writes are limited to 5 MB; enforce matching request size and rate limits at the ingress proxy too.

| Method | Path                  | Body / Response                                        |
| ------ | --------------------- | ------------------------------------------------------ |
| GET    | `/api/matches?page=1` | 25 metadata entries, total, page, pageSize             |
| POST   | `/api/matches`        | Match JSON -> 201 `{ id, revision }`                   |
| GET    | `/api/matches/:id`    | `{ match, revision, updatedAt }`                       |
| PUT    | `/api/matches/:id`    | `{ match, revision }` -> new revision; 409 on conflict |
| DELETE | `/api/matches/:id`    | `If-Match: <revision>` -> 204; 409 on conflict         |

400 malformed JSON/ID; 401 invalid key; 404 missing match; 409 stale revision/duplicate; 413 oversized request; 422 schema failure; 428 missing deletion revision; 503 archive unavailable.

## Screen Wireframes

```text
MATCH SETUP                 TEAM SETUP                   TOSS
Match name / date           [Team A] [Team B]             [Team A] [Team B]
Venue / overs               01 Name / jersey             Toss winner
Team A / Team B             ... 11 required names        [Bat first] [Bowl first]
Overs presets              [+ Substitute]               Decision summary
[Set up teams ->]           [Continue to toss ->]        [Let's play ->]

LIVE SCORING (DESKTOP)
Sidebar | Breadcrumb                           Connection / profile
        | Match centre                          [New match]
        | Match / teams / score / overs / RR / cricket photograph
        | [Live scoring] [Scorecard] [Over history] [Match info]
        | Batting card                         | Scoring pad
        | Partnership / last wicket            | 0  1  2  3
        | Bowling card / next bowler           | 4  5  6  dot
        | This over / extras                   | WD NB B  LB
        | Runs per over                        | Wicket / Undo / End

LIVE (MOBILE)               INNINGS BREAK               MATCH COMPLETE
Collapsible navigation     First innings total         Result and margin
Match score / RR           Target and balls            Full scorecards
Tabs                       [Start second innings]      [Score sheet ->]
Batting card
Large scoring pad          PDF PREVIEW
Bowling / over / extras     A4 embedded-font report
Runs chart                 [Print] [Download PDF]
```

## Verification & Deployment Boundaries

Automated tests cover scoring rules, undo, innings endings, chase/tie/runs results, all out, free hits, no-ball byes, 300-delivery performance, embedded PDF fonts and A4 pagination. TypeScript strict mode is enabled. Browser checks cover desktop/mobile layout, scoring, reload recovery and PDF creation. PostgreSQL execution and Docker deployment require infrastructure not bundled in the development machine; run the migration and API integration checks against your deployment before using the archive operationally. Deploy with HTTPS, ingress rate limits, database backups and operational monitoring.

## Assets

The cricket ball photograph is hosted locally from [Unsplash](https://unsplash.com/photos/1531415074968-036ba1b575da) (image asset `photo-1531415074968-036ba1b575da`). It is illustrative, not a photograph of the named venue. DM Sans, Libre Baskerville, Kalam, and Patrick Hand SC are distributed under their included SIL Open Font Licenses in `public/fonts/`. Lucide supplies application icons. The app's trophy mark is an original simple application icon.
