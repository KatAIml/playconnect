<p align="center"><img src="docs/media/hero.png" alt="PlayConnect: book a field, never play alone" width="100%"></p>

# PlayConnect

**Book a field. Never play alone.** PlayConnect is a web app for Al Akhawayn University. Students see which courts are free right now and book one in three taps. Matchmaking then fills the game with compatible players, through social lobbies for newcomers and ranked lobbies for regular players. Sports Center staff manage closures, rules and usage from one dashboard.

CSC 3324 Software Engineering · Final project · Khalil Berjaoui, Mohamed Amine Rachid, Yassine Sadik, Salma

| | |
|---|---|
| 🎬 **Demo and pitch video** (4 min, narrated) | [`docs/media/PlayConnect_Demo_and_Pitch.mp4`](docs/media/PlayConnect_Demo_and_Pitch.mp4) |
| 📄 **Two-page project description** | [`docs/PlayConnect_Project_Description.pdf`](docs/PlayConnect_Project_Description.pdf) |
| 🏗️ **Architecture diagram** | [`docs/architecture.svg`](docs/architecture.svg) |
| 🧪 **Usability evaluation** | [`docs/usability-evaluation.md`](docs/usability-evaluation.md) |
| 💻 **Repository** | https://github.com/KatAIml/playconnect |
| 🌐 **Live app** | **https://playconnect-tawny.vercel.app** (Vercel + Neon). Demo password `playconnect2026` |

---

## Run it in one command

You only need **Node.js 20 or later**. No database to install, no Docker, no accounts, no API keys.

```bash
git clone https://github.com/KatAIml/playconnect.git
cd playconnect
npm install
npm run demo
```

Then open **http://localhost:4000**.

`npm run demo` starts its own PostgreSQL server from `node_modules` (the [embedded-postgres](https://github.com/leinelissen/embedded-postgres) package). It then applies the migrations, loads the demo data (48 students and staff, about 130 bookings and a ranked history) and serves the app. The first run takes about a minute. Press `Ctrl+C` to stop. Run `npm run demo -- --reset` to start again from fresh demo data.

**Demo accounts.** Every account uses the password `playconnect2026`, and the sign-in page has one-tap buttons for them.

| Account | Persona | Try this |
|---|---|---|
| `s.benali@aui.ma` | **Sara**, a busy student who plays padel | Home → "Up next" card, smart search, open her padel game → **Suggest players** / **Fill my team** |
| `l.novak@aui.ma` | **Lukas**, an exchange student, new at AUI | Games → **Meet people**: newcomer lobbies come first for him |
| `m.alaoui@aui.ma` | **Mehdi**, the football club captain | Book → Annex field: team periods are greyed out |
| `n.amrani@aui.ma` | **Nadia**, Sports Center staff | Staff dashboard → **Close a slot**, booking rules, usage charts |

**A 5-minute tour**
1. Sign in as Sara. Type `padel tomorrow after 7, intermediate` in **What do you want to play?** and tap a free court.
2. Book it in three screens: place, time, then game setup. Make it **Mixed** and tick **Newcomers welcome**.
3. Open **Games**. Every card shows a match score and the reasons for it. Try the **Need players**, **Meet people** and **Ranked** tabs.
4. Open your game and tap **Suggest players**, or **Fill my team**.
5. Open the **🏆 Leaderboard**: rating, most active and most social players, for each sport.
6. Sign out and sign in as Nadia. Close a slot that is already booked: the booking is cancelled with a full refund and its players are notified.

<p align="center"><img src="docs/media/screens.png" alt="Screens: home, smart search, booking grid, match board, suggestions, leaderboard" width="100%"></p>
<p align="center"><img src="docs/media/staff.jpg" alt="Staff dashboard" width="80%"></p>

---

## What it does

| Area | Features | Requirements |
|---|---|---|
| Sign-in | AUI email only (`@aui.ma`), passwords hashed with bcrypt, a 7-day JWT session | FR-01, NFR-06 |
| Profile | A level for each sport, weekly free hours, short bio, an "I'm new at AUI" flag | FR-02, FR-03 |
| Booking | A live slot grid (free, booked, team, closed, past) and booking in 3 screens. Prices follow the Athletics rules (40 MAD/h, +20 MAD with lights). The weekly cap is shown before booking, and cancelling refunds the fee | FR-05 to FR-08, FR-11, FR-36 |
| Game types | **Private**, **Mixed** (public) or **Club**, with a roster count such as 3/4 | FR-09, FR-10 |
| Match board | Open games ranked for each student, with the reasons shown. Views: **For you**, **Need players** (starting within 24 h), **Meet people** and **Ranked** | FR-12 to FR-15 |
| Filling a game | Request then accept. The host sees up to 10 suggested players and can tap **Fill my team** | FR-16, FR-18, FR-19, FR-21 |
| Social lobbies | "Newcomers welcome" games, listed first for students new at AUI | UN-02, UN-03, UN-05 |
| Ranked play | The host records the teams and the result, and each player's **Elo rating** for that sport changes. Ranked games pair players of similar rating | Extension |
| Leaderboards | For each sport: top ratings, most active players and most social players | Extension |
| Smart search | "padel tonight after 7", "foot ce soir", "tennis ghedda" become filters, then matching games and free courts | AI (simulated) |
| Notifications | An inbox with live updates over WebSocket, a reminder 60 minutes before the game, and a "not full" alert to the host 45 minutes before | FR-22 to FR-24 |
| Staff | Close slots (players are refunded and notified), set booking rules, see usage charts and player reports | FR-27, FR-31, FR-34 |

## How this project uses the course

| Course topic | Where to find it |
|---|---|
| **Requirements engineering** | Functional and non-functional requirements (FR-xx, NFR-xx), cited in the code comments and in the tables above. The personas and scenarios are the demo accounts |
| **System modelling (UML)** | Component diagram: [`docs/architecture.svg`](docs/architecture.svg), with provided and required interfaces and stereotypes. It matches the real folders |
| **Architectural design** | A layered architecture deployed as 3 tiers, with MVC at the boundary. The alternatives and quality trade-offs are explained [below](#architecture) |
| **Design patterns** | Factory Method, Facade, Adapter, Observer and Strategy, each in [`apps/api/src/patterns/`](apps/api/src/patterns) |
| **Software testing** | 91 tests: unit tests with equivalence partitioning and boundary values, plus integration tests and acceptance scenarios. CI runs them on every push |
| **Usability** | A heuristic evaluation, a Keystroke-Level Model walkthrough and a WCAG touch-target audit, with the fixes applied: [`docs/usability-evaluation.md`](docs/usability-evaluation.md) |
| **Ethics** | The matchmaking never uses gender, nationality or ethnicity (NFR-12, unit tested). No student data leaves the server (Law 09-08) |
| **Process** | Incremental delivery in small, meaningful commits (see the history) and continuous integration with GitHub Actions |

---

## Architecture

<p align="center"><img src="docs/architecture.svg" alt="Architecture diagram" width="90%"></p>

**Pattern: a layered architecture deployed as three tiers (client–server), with MVC at the presentation boundary.**

- **Three physical tiers.** The browser is the client tier: the React views. The Node.js service is the application tier. PostgreSQL is the data tier. The tiers talk over HTTPS/JSON and WebSocket (between client and server) and SQL (between server and database).
- **Four logical layers in the application tier.** Each one only calls the layer below it:
  1. `controllers/`: the presentation layer, MVC's "Controller". It reads the HTTP request, validates it with Zod, calls one service and returns JSON.
  2. `services/` and `patterns/facade/`: the business layer, with the booking window, weekly cap, team priority, pricing, refunds and matchmaking.
  3. `repositories/`: the data access layer, the only code that uses Prisma. Transactions live here.
  4. PostgreSQL.
- **Pure domain rules** live in `domain/` (`pricing.ts`, `rules.ts`, `elo.ts`, `time.ts`). They don't touch the database, which makes them easy to unit test.

**Why this pattern:**

| Option | Verdict |
|---|---|
| **Layered + 3-tier** (chosen) | It suits a team of four and one domain. Each layer can be tested on its own, and the database or the UI can change without touching the business rules. The cost is a little extra code going down through the layers. |
| Microservices | Too much for this scope. It brings network calls, separate deployments and distributed transactions, and those would make "exactly one booking per slot" harder to guarantee. |
| Monolith without layers | Faster on day one, but SQL ends up in route handlers and the rules can't be tested without a database. |

**Quality trade-offs we chose:**
- **Consistency over raw speed.** A partial unique index makes the database refuse a second booking of the same slot. 50 simultaneous requests give exactly 1 booking (NFR-05, tested).
- **Privacy over AI power.** The assistant runs on our server, so no student data goes to an outside service.
- **Simplicity over scale.** One stateless service: more instances can be added later because sessions are JWTs.

### Design patterns in the code

| Pattern | Family | Where | What it solves |
|---|---|---|---|
| **Factory Method** | Creational | [`patterns/factory/game-creators.ts`](apps/api/src/patterns/factory/game-creators.ts) | `GameCreator.planGame()` calls the factory method `createPolicy()`. The Private, Mixed and Club creators each return their own rules: visibility, join requests, capacity, whether the game can be ranked. |
| **Facade** | Structural | [`patterns/facade/booking.facade.ts`](apps/api/src/patterns/facade/booking.facade.ts) | `book()` and `cancel()` hide 9 subsystems from the controller: rules, facilities, timetable, closures, quota, pricing, the factory, the repositories and the events. |
| **Adapter** | Structural | [`patterns/adapter/`](apps/api/src/patterns/adapter) | `AuthProvider` adapts our own email login now, and AUI's Microsoft Entra ID single sign-on later (`azure-ad.adapter.ts`). The `Assistant` interface lets another search engine replace the local one. |
| **Observer** | Behavioral | [`patterns/observer/`](apps/api/src/patterns/observer) | Services publish events to the `EventBus`. `NotificationObserver` stores notifications and `RealtimeObserver` pushes them over Socket.IO. The booking code doesn't know who is listening. |
| **Strategy** | Behavioral | [`patterns/strategy/scoring.ts`](apps/api/src/patterns/strategy/scoring.ts) | `WeightedRuleScoring` scores sport, level, free hours, history and social lobbies. `RatingAwareScoring` wraps it to add rating closeness. Either one can be swapped without any change to the services. |

### Tech stack

| Tier | Choice | Why |
|---|---|---|
| Client | React 19, Vite, TypeScript | Reusable components, mobile-first (works from 360 px wide), fast builds |
| Application | Node.js, Express, Socket.IO, Zod | One language end to end; live slot and request updates; validated input |
| Data | PostgreSQL, Prisma ORM | Reuses the database we designed in CSC 3326; versioned migrations in Git; constraints enforced in the database |
| Demo | embedded-postgres | One command to run everything, with nothing to install |
| Quality | Vitest, Supertest, GitHub Actions | Unit and integration tests on every push |
| Hosting | Render (blueprint in [`render.yaml`](render.yaml)) | A web service and managed PostgreSQL, with HTTPS |

---

## AI: smart search and matchmaking (simulated, runs locally)

We wanted the "AI" features to work offline, cost nothing and keep student data on our server. So they are **simulated with explainable rules** and call no external AI service:

1. **Smart search** ([`local.adapter.ts`](apps/api/src/patterns/adapter/ai/local.adapter.ts)). It reads English, French and Darija keywords and patterns for sport, level, day and hour ("padel tonight after 7", "foot ce soir", "tennis ghedda"). It returns structured filters, and the app then shows matching open games and free courts.
2. **Matchmaking** ([`scoring.ts`](apps/api/src/patterns/strategy/scoring.ts)). An explainable score from 0 to 100, with the reasons shown to the student: sport 40, level 25, free at that hour 20, played together before up to 10, how full the game is 5. A newcomers lobby adds 15 for new students and 5 for others. In ranked games, a similar rating adds 10 and a gap of more than 300 points takes off 15.
3. **Ratings** ([`elo.ts`](apps/api/src/domain/elo.ts)). Team Elo with K = 32: each team's strength is the average rating of its players.
4. **Simulated players.** The demo data ([`prisma/seed.ts`](apps/api/prisma/seed.ts)) creates 48 profiles with sports, levels, free hours, newcomer flags and a ranked history, built from our personas.

**Responsible AI.** The data model has no gender, nationality or ethnicity field, and a unit test checks that extra fields can't change a score. The AI suggests, and the host decides.

---

## Testing

```bash
npm test     # 91 tests (unit + integration); needs a PostgreSQL, see "Development setup"
```

| Level | File | Covers |
|---|---|---|
| Unit, EP + BVA | `tests/unit/pricing.test.ts` | Hour partitions and the boundaries -1/0, 17/18 and 23/24. Refund partitions and the boundaries -1/0 and 23/24/25 |
| Unit, EP + BVA | `tests/unit/rules.test.ts` | Weekly cap 0/1/2/3, booking window -1/0/7/8, which slot state wins, week boundaries |
| Unit, EP + BVA | `tests/unit/elo.test.ts` | Expected score, win/draw/loss changes, the rating-gap boundaries 100/101 and 300/301, newcomer lobbies ranked first |
| Unit, patterns | `tests/unit/patterns.test.ts` | Factory capacity limits, the strategy's ranking and fairness, the observer isolating a failing listener, smart search in 3 languages |
| Integration | `tests/integration/booking.api.test.ts` | The real API and database: sign-in, booking, team periods, opening-hour BVA, **50 concurrent bookings giving exactly 1**, cancelling, Sara's whole scenario, staff closures and rules |
| Integration | `tests/integration/social-ranked.api.test.ts` | Social lobbies, "Fill my team", ranked results (1000 → 1016 / 984), team checks, leaderboards |

## Usability

Full report: [`docs/usability-evaluation.md`](docs/usability-evaluation.md). In short:
- **Heuristic evaluation** (Nielsen's 10 heuristics): we fixed the issues that mattered and listed the rest as future work.
- **Scripted walkthrough with the Keystroke-Level Model:** all 6 tasks finish. Booking takes **7 taps, about 19 s**, against the 60 s target of NFR-03.
- **WCAG 2.5.8 touch-target audit:** 26 controls were under 24 px. After the fixes there are **0**. The script is in [`docs/usability/walkthrough.py`](docs/usability/walkthrough.py), and anyone can run it again.

---

## Development setup (with your own PostgreSQL)

```bash
npm install
cp apps/api/.env.example apps/api/.env    # set DATABASE_URL
npm run db:migrate && npm run db:seed
npm run dev                               # API on :4000, web on :5173 with hot reload
npm test                                  # set TEST_DATABASE_URL for a separate test database
```

## Deploy

### Vercel + Neon (free; used for the live link)

1. Sign in at [vercel.com](https://vercel.com) with GitHub, then **Add New → Project** and import this repository. Keep every setting as it is: [`vercel.json`](vercel.json) defines two services, `web` (the Vite client, public on `/`) and `api` (the Express app, public on `/api`). The first build stops with "No database configured", which is expected.
2. In the project, open **Storage → Create Database → Neon** (free), and connect it to the project for all environments. This adds `DATABASE_URL`.
3. Open **Deployments → ⋯ → Redeploy**. The build applies the migrations, loads the demo data the first time, builds the client and deploys the API as a function ([`serverless.ts`](apps/api/src/serverless.ts)).

How it runs on Vercel: the `web` service serves the React client, and every `/api/*` request goes to the `api` service, which runs the same Express app. The client calls relative `/api` URLs, so the two services never call each other directly and need no bindings. Serverless functions can't keep WebSockets open, so `/api/health` reports `realtime: false`. The client then refreshes the open screen every 15 seconds instead, and the reminder check runs at most once a minute, when requests arrive ([`serverless.ts`](apps/api/src/serverless.ts)). The architecture stays the same three tiers: browser, application, database.

### Render (alternative, with live WebSockets)

Use the Render Blueprint ([`render.yaml`](render.yaml)): **New → Blueprint** on render.com, then pick this repository.

## Project structure

```
apps/
  api/                     Node.js + Express + TypeScript
    prisma/                schema, migrations, demo data (seed.ts)
    scripts/demo.ts        one-command demo (embedded PostgreSQL)
    src/
      controllers/         presentation layer (HTTP)
      services/            business layer
      patterns/            factory · facade · adapter · observer · strategy
      repositories/        data access layer (Prisma)
      domain/              pure rules: pricing, rules, Elo, time
      jobs/ realtime/      reminders, Socket.IO
    tests/                 unit + integration
  web/                     React + Vite + TypeScript (student app + staff dashboard)
docs/                      diagram, PDF, usability evaluation, video and its source
```

## Team

PlayConnect was built **together by the whole team**: Khalil Berjaoui, Mohamed Amine Rachid, Yassine Sadik and Salma. All four of us worked on every phase: requirements and personas, design and architecture, implementation, testing, the usability evaluation and the documentation.

## Future work

- A mobile app (React Native with Expo) using the same REST API, with push notifications.
- AUI single sign-on through `AzureAdAuthAdapter`, once AUI IT approves it.
- A hosted language model for smart search, added as another `Assistant` adapter, after a privacy review.
- A think-aloud test with students and a SUS score, a French interface, recurring club bookings with staff approval, attendance tracking.
