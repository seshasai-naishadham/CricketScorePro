# CricketScore Pro

A mobile-first cricket scoring app for recording matches ball by ball, reviewing scorecards and insights, and exporting a traditional scorebook PDF. Matches are saved in the browser, so scoring does not require an account or database. An optional PostgreSQL archive provides explicit server-side backup and restore.

## Features

- Set up limited-overs matches with teams, playing XIs, substitutes, captains, wicketkeepers, toss and opening batters.
- Record runs, extras and dismissals; change bowlers or keeper, undo deliveries and follow the live score.
- Review scorecards, over history, both squads side by side, and match statistics.
- Explore partnerships, worm, run-rate and Manhattan charts, with wickets marked on the worm and Manhattan.
- Preview, print or download an A4 landscape scorebook with batting strokes, bowling analysis, run tally and insight pages.
- Export and import JSON backups; optionally save matches to a protected PostgreSQL archive.
- Install as a home-screen web app and score offline after the production app has been cached.

## Getting Started

### Requirements

- Node.js 22.12 or later within 22.x, Node 24.x, or Node 26 or later, and npm. These ranges match the installed Vitest version.
- A modern browser. PostgreSQL and Docker are optional.

Clone this repository, open its directory, and run:

```bash
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). A labelled demo match is created on the first visit. Choose **New match** to record a real game. No environment variables or database are needed for local scoring.

### Production Build

```bash
npm run build
npm start
```

The build generates the Prisma client and packages a standalone Next.js server. `npm start` starts that server on port 3000 by default; set `PORT` in the environment to change it. Production mode is required to test the service worker and offline behavior.

### Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server, listening on all interfaces. |
| `npm run build` | Generate the Prisma client and build the standalone app. |
| `npm start` | Start the previously built production server. |
| `npm run lint` | Run ESLint with the Next.js and TypeScript rules. |
| `npm test` | Run the Vitest suite once. |
| `npm run typecheck` | Check TypeScript without emitting files. |
| `npm run db:generate` | Generate the Prisma client. |
| `npm run db:push` | Synchronize a development database with the Prisma schema. |

## Record a Match

1. Select **New match** and enter the match details, teams and overs.
2. Enter each team's 11 starting players, optional substitutes and jersey numbers; select the captain and keeper.
3. Record the toss and select the opening striker and non-striker. Before the first delivery, **Select openers** can correct the pair.
4. In **Live scoring**, select the bowler and record each delivery. Use the extras and wicket controls for the corresponding details. The current wicketkeeper can be changed in the bowling panel.
5. At an innings break, select the second innings' openers and start the chase. The app calculates the target and result from the recorded deliveries.
6. Use **Scorecard**, **Squads**, **Insights**, **Over history** and **Match info** to review the match. Open **Score sheets** or the match's score-sheet preview to print or download the PDF.

Scores and statistics are derived from the delivery log. Use **Undo** to remove the latest recorded action when correcting a scoring mistake.

## Data, Backups and Devices

Match data is saved in browser local storage after changes. It belongs to that browser and origin: different browsers, devices, hostnames, and ports such as `localhost:3000` and `localhost:3001` have separate data. Clearing site data, private browsing, or browser storage eviction can remove it.

To move or back up a match:

1. Select the match under **My matches**.
2. Open **Settings** and choose **Export JSON**. The export contains the selected match, not all matches.
3. On the destination browser or port, open **Settings** and choose **Import**, then select the JSON file. Repeat for each match.

An import or archive restore replaces a local match with the same ID. Export a backup first if the destination has changes you want to keep. Avoid scoring the same match simultaneously in multiple tabs; local changes are not merged.

## Mobile and Offline Use

CricketScore Pro is a progressive web app (PWA), not a native App Store application. For an installable, offline-capable version, deploy the production build over HTTPS, visit it online and allow the app assets to cache:

- **iPhone/iPad:** Open the HTTPS address in Safari, tap **Share**, then **Add to Home Screen**.
- **Android:** Open the HTTPS address in a supported browser and choose **Install app** or **Add to Home screen** from its menu.

Offline use depends on the assets having been cached first. The service worker requires HTTPS or localhost and is disabled in development; a phone accessing a computer's plain HTTP LAN address does not get the production offline capability. For a quick online test, connect both devices to the same network and open `http://<computer-lan-ip>:3000`; the development server and network access must remain available. Match storage is separate on each device.

## Optional PostgreSQL Archive

The archive is optional and is not automatic synchronization. Local scoring continues if it is unavailable.

1. Provision a PostgreSQL database. If you do not already have a `.env` file, copy `.env.example` to `.env` (`cp .env.example .env` on macOS/Linux or `Copy-Item .env.example .env` in PowerShell).
2. Set `DATABASE_URL` to the database connection string and `MATCH_API_KEY` to a long, random secret. URL-encode special characters in connection-string credentials.
3. Apply the checked-in migrations:

    ```bash
    npx prisma migrate deploy
    ```

4. Start or restart the app with those environment variables. `npm run dev` loads the root `.env`; for the standalone production server, pass them in the process environment or run the built server with Node's env-file option:

    ```bash
    node --env-file=.env .next/standalone/server.js
    ```

5. Open **Cloud archive**, enter the key, select **Connect**, and use **Save current match** or restore an archived match.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string for Prisma. |
| `MATCH_API_KEY` | Server-side secret used to authorize the club archive. |
| `POSTGRES_PASSWORD` | Database password required by Docker Compose, not by the local-only app. |
| `PORT` | Optional standalone server listening port; defaults to `3000`. |

The archive key is held in component memory, sent in the authorization header, and cleared when the dialog closes. Never commit secrets, use the example placeholder, or expose the key as a `NEXT_PUBLIC_*` variable. The key grants access to the whole club archive; this is a single-club deployment model, not multi-user authentication. Changing the key also changes the archive's workspace identifier, so plan key rotation and data migration together. Use HTTPS, access controls, rate limiting, monitoring and database backups for hosted deployments.

### Docker Compose

Install Docker with Compose. Set `POSTGRES_PASSWORD` and `MATCH_API_KEY` in your environment or a Compose `.env` file, then run:

```bash
docker compose up --build -d
```

Open [http://localhost:3000](http://localhost:3000). Compose starts PostgreSQL, applies the migrations, and runs the standalone app. It stores database files in the `cricket-data` volume. Because Compose uses the same password in the database configuration and connection URL, use a long alphanumeric password to avoid URL parsing problems. Terminate HTTPS at a reverse proxy or hosting platform. Back up the volume; do not remove it when stopping containers if you need the archived data.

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
| `src/components/match-insights.tsx` | Partnership tables and over-by-over graphs |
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

PDF generation runs in the browser. The A4 landscape scorebook uses ruled tables, orange headings and embedded handwriting fonts. Each innings includes match details, batting strokes, in/out overs, dismissals, bowling analysis, extras, a cumulative run tally, fall of wickets, over-by-over totals and the result. Long innings and unusually long overs continue onto additional pages rather than dropping entries.

Consecutive dot balls are paired as `:`, and `>>` marks the end of a batter's innings. Boundary fours and sixes use green ink; wicket marks use red. Tally strokes use green for boundaries, black for extras and blue for other runs. The total is circled in red and the result is written in blue. Four-run byes and leg byes are not treated as batting boundaries. In/out values are recorded overs, not wall-clock times.

The scorebook also appends partnership tables with starting and ending scores, plus comparative worm, run-rate and Manhattan charts. Wickets are marked on the worm and Manhattan charts.

The scorebook is an independently generated club record, not an official Cricket Australia or MyCricket document. Its layout draws inspiration from [this Melbourne University score sheet](https://sport.unimelb.edu.au/pdfs/MU-Sport-Cricket-Scoresheet.pdf).

## API

Archive endpoints require `Authorization: Bearer <MATCH_API_KEY>`. Without database/key configuration they return 503; local scoring is unaffected. Match payloads use the shared Zod schema. Writes are limited to 5 MB; enforce matching request-size limits and rate limits at the ingress proxy too. Successful responses are not cached.

| Method | Path                  | Body / Response                                        |
| ------ | --------------------- | ------------------------------------------------------ |
| GET    | `/api/matches?page=1` | 25 metadata entries, total, page, pageSize             |
| POST   | `/api/matches`        | Match JSON -> 201 `{ id, revision }`                   |
| GET    | `/api/matches/:id`    | `{ match, revision, updatedAt }`                       |
| PUT    | `/api/matches/:id`    | `{ match, revision }` -> new revision; 409 on conflict |
| DELETE | `/api/matches/:id`    | `If-Match: <revision>` -> 204; 409 on conflict         |

`400` indicates malformed JSON or ID; `401` an invalid key; `404` a missing match; `409` a stale revision or duplicate; `413` an oversized request; `422` invalid match data; `428` a missing deletion revision; and `503` an unavailable archive. A revision conflict must be resolved by loading the current archive version; changes are not merged automatically.

For example, with `MATCH_API_KEY` set in a shell, list the first page with:

```bash
curl -H "Authorization: Bearer $MATCH_API_KEY" "http://localhost:3000/api/matches?page=1"
```

Use HTTPS rather than plain HTTP when sending archive credentials over a network.

## CI and Image Publishing

GitHub Actions runs **CI** on pushes, pull requests and manual dispatch. It installs dependencies, generates the Prisma client, runs ESLint, TypeScript and the tests, then builds the Docker image and checks that the container serves the app. Existing lint warnings are reported without failing the build; narrowly scoped exceptions for existing component behavior are in `eslint.config.mjs`.

The separate **Publish container image** workflow runs after successful CI for a push to the repository's default branch. CI retains its tested image as an artifact for one day; CD retrieves that image from the triggering run, skips outdated runs, and publishes it to GitHub Container Registry (GHCR) as `ghcr.io/<owner>/<repository>:latest` and `ghcr.io/<owner>/<repository>:sha-<full-commit-sha>`. Names are lowercase. Pull requests and manually dispatched CI runs do not publish. GitHub Actions minutes, artifact storage and GHCR usage may count against your account's limits or incur charges.

To enable publishing:

1. Push both workflow files to the default branch and enable GitHub Actions for the repository.
2. Ensure repository and organization Actions settings permit the workflow to write GitHub Packages. The workflow uses the built-in `GITHUB_TOKEN`; no separate registry secret is required.
3. Check the repository's **Actions** and **Packages** pages after CI succeeds. New GHCR packages are private by default; change package visibility or grant access as appropriate.

Pull the published image with `docker pull ghcr.io/<owner>/<repository>:latest`. Private packages require `docker login ghcr.io` with a token authorized to read that package. Prefer the SHA tag for reproducible deployments.

Publishing makes an image available; it does **not** deploy it to a server. A hosting platform or deployment process must pull and run the image. For the optional archive, provision PostgreSQL, apply the checked-in migrations separately, and configure `DATABASE_URL` and `MATCH_API_KEY` securely on that platform. The runtime image does not include the migration tooling.

## Testing

```bash
npm test
npm run lint
npm run typecheck
```

The Vitest suite covers scoring rules, undo, innings results, persistence, service-worker behavior, scorebook pagination and fonts, and insight calculations. Some tests include timing limits that depend on the machine. Database migrations, archive API operations, HTTPS and Docker deployment should also be tested against the target infrastructure before relying on the archive.

## Troubleshooting

- **A match is missing:** Check the browser, hostname and port where it was recorded. Import a JSON backup or restore it from a configured archive.
- **Offline mode does not work:** Use a production build on HTTPS or localhost, open it online first, and verify that the browser has cached the app. Development mode does not register the service worker.
- **Archive returns 503:** Check `DATABASE_URL`, `MATCH_API_KEY`, database connectivity and migrations. Local scoring does not require the archive.
- **Archive returns 401 or 409:** Verify the key for 401. For 409, refresh/load the latest revision and back up local changes before resolving the conflict.
- **The phone cannot reach the development server:** Verify both devices are on the same network, the server is running, and the computer's firewall allows the connection. `localhost` on the phone refers to the phone itself.
- **PDF export reports missing fonts:** Open the app online to load its bundled fonts before trying offline export.

## Assets

The cricket ball photograph is hosted locally from [Unsplash](https://unsplash.com/photos/1531415074968-036ba1b575da) (image asset `photo-1531415074968-036ba1b575da`). It is illustrative, not a photograph of the named venue. DM Sans, Libre Baskerville, Kalam, and Patrick Hand SC are distributed under their included SIL Open Font Licenses in `public/fonts/`. Lucide supplies application icons. The app's trophy mark is an original simple application icon.
