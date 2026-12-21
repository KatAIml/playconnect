# PlayConnect

**Book a field. Never play alone.**

PlayConnect is a web app for Al Akhawayn University students. You can see which courts are free right now, book one in three screens, and fill your game with compatible players. Matchmaking looks at sport, level, free hours and past games. Sports Center staff close slots, set the booking rules and see usage data.

CSC 3324 Software Engineering · Final project · Team: Khalil Berjaoui, Mohamed Amine Rachid, Yassine Sadik, Salma

- **Live app:** _add the Render link here after deploying (see [Deploy](#deploy))_
- **Architecture diagram:** [`docs/architecture.svg`](docs/architecture.svg)
- **Usability test plan:** [`docs/usability-test.md`](docs/usability-test.md)

---

## What it does

| Area | Features | Requirements |
|---|---|---|
| Sign-in | AUI email only (`@aui.ma`), password hashed with bcrypt, 7-day JWT session | FR-01, NFR-06 |
| Profile | Sports with a level per sport, weekly free hours, short bio | FR-02, FR-03 |
| Booking | Live slot grid (free, booked, team, closed, past), booking in three screens, prices with the lights fee, weekly cap shown, cancel and refund | FR-05 to FR-08, FR-11, FR-36 |
| Game types | Private, Mixed (public) or Club. Mixed games show the roster count, for example 3/4 | FR-09, FR-10 |
| Match board | Open Mixed games ranked for you, with a match score and the reasons for it. Filters by sport, day and level. Four views: **For you**, **Need players** (starting within 24 h and still short), **Meet people** and **Ranked** | FR-12 to FR-15 |
| Meeting people | **Social lobbies** marked "Newcomers welcome", and an **"I'm new at AUI"** profile flag: first-semester and exchange students see these lobbies first. Open to everyone who wants to meet new players | UN-02, UN-03, UN-05 |
| Filling a game | Request then accept. The host sees up to 10 suggested players and can invite them, or tap **"Fill my team"** to invite the best matches for every free spot | FR-16, FR-18, FR-19, FR-21, UN-04 |
| Ranked lobbies | A game can be **ranked**. After it, the host records the teams and the winner, and each player's **Elo rating** for that sport changes. Ranked games are matched by similar rating | Extension |
| Leaderboard | For each sport: top ratings, **most active** players (games in the last 30 days) and **most social** players (different people played with) | Extension |
| AI assistant | Ask in your own words ("padel tonight after 7, intermediate") to get matching open games and free courts. It can also write an invitation message | AI integration |
| Notifications | In-app inbox, live updates over WebSocket, a reminder 60 minutes before the game, and a "not full" alert to the host 45 minutes before | FR-22 to FR-24 |
| Staff | Close a slot (any booking there is cancelled with a full refund and its players are notified), booking rules, usage dashboard, player reports | FR-27, FR-31, FR-34, UN-10 |
| Real AUI rules | Official-team periods always have priority. Prices follow the Athletics SRS: 40 MAD/h plus 20 MAD with lights; the annex field is 100 MAD/h | SRS |

Two FR-xx IDs are ours, from our requirements document: FR-27 (report a player) and FR-36 (my bookings).

---

## Tech stack, and why

| Tier | Choice | Why we chose it |
|---|---|---|
| Client | **React 19 + Vite + TypeScript** | Component-based UI: the same cards and roster appear on several screens. It is mobile-first (NFR-08: works from 360 px wide). Vite builds it in under a second. |
| Application | **Node.js + Express + TypeScript** | One language from the browser to the server, so all four of us can work on any part. Express is small and doesn't hide the layers we wanted to show. |
| Live updates | **Socket.IO** | The slot grid and join requests must update without reloading the page (FR-05, NFR-11). |
| Data | **PostgreSQL + Prisma ORM** | We already designed and tested a PostgreSQL database for this idea in CSC 3326. Prisma gives typed queries and versioned migrations, so the schema lives in Git. Constraints such as "one confirmed booking per slot" stay in the database, where concurrency is handled correctly. |
| AI | **Claude API (Anthropic SDK), structured outputs**, plus a rule-based fallback | Turns a free-text request into validated filters. Without an API key, or if the API is down, the app falls back to its own parser (see [AI integration](#ai-integration)). |
| Hosting | **Render** (web service + managed PostgreSQL), **GitHub Actions** CI | One push builds, tests and deploys. HTTPS comes included (NFR-06). |

---

## Architecture

![Architecture diagram](docs/architecture.svg)

**Pattern: a layered architecture, deployed as three tiers (client–server).** MVC is used at the presentation boundary.

- **Three physical tiers.** The browser is the client tier: React, the "View". The Node.js service is the application tier. PostgreSQL is the data tier, and on Render it runs as a separate managed server. They talk over HTTPS/JSON and WebSocket (between client and server) and SQL over TLS (between server and database).
- **Four logical layers inside the application tier.** Each layer only calls the one below it:
  1. `controllers/`: the presentation layer, MVC's "Controller". It reads the HTTP request, validates it with Zod, calls one service and returns JSON.
  2. `services/` and `patterns/facade/`: the business layer. It holds the rules: booking window, weekly cap, team priority, pricing, refunds and matchmaking.
  3. `repositories/`: the data access layer, the only code that uses Prisma. Transactions live here.
  4. PostgreSQL, through Prisma.
- **Pure domain rules** live in `domain/` (`pricing.ts`, `rules.ts`, `time.ts`). They don't touch the database, so they are easy to unit test.

**Why this pattern, and not another:**

| Option | Verdict |
|---|---|
| **Layered + 3-tier** (chosen) | It matches our team and our size. Each layer can be built and tested on its own: the unit tests hit `domain/` and `patterns/`, the integration tests go through all the layers. We can change the database or the UI without touching the business rules. The cost is a little extra code going down through the layers, which is fine at our scale. |
| Microservices | Too much for four students and one domain. We would get network calls, separate deployments and distributed transactions, and they would make "exactly one booking per slot" harder, not easier. |
| Monolith without layers | Faster on day one, but SQL ends up in route handlers and the rules can't be tested without a database. |
| Pure MVC | We use MVC's Controller and View, but our "Model" needed several layers of its own (services, then repositories). |

**Quality-attribute trade-offs we made:**

- **Consistency over raw speed.** A partial unique index (`booking_one_confirmed_per_slot`) makes the database refuse a second booking of the same slot. Tested: 50 simultaneous requests give exactly one booking (NFR-05).
- **Availability over AI quality.** If the Claude API fails, the rule-based assistant answers instead.
- **Simplicity over scale.** The API and the built React client run as one Render service. Because the API is stateless (JWT), more instances can be added later.

### Design patterns in the code

| Pattern | Family | Where | What it solves |
|---|---|---|---|
| **Factory Method** | Creational | [`patterns/factory/game-creators.ts`](apps/api/src/patterns/factory/game-creators.ts) | `GameCreator.planGame()` calls the factory method `createPolicy()`. The Private, Mixed and Club creators each return their own policy: who can see the game, who can ask to join, its capacity. Adding a new game type means adding one class. |
| **Facade** | Structural | [`patterns/facade/booking.facade.ts`](apps/api/src/patterns/facade/booking.facade.ts) | `book()` and `cancel()` hide nine subsystems from the controller: rules, facilities, timetable, closures, quota, pricing, the factory, the repositories and the events. |
| **Adapter** | Structural | [`patterns/adapter/auth/`](apps/api/src/patterns/adapter/auth/), [`patterns/adapter/ai/`](apps/api/src/patterns/adapter/ai/) | `AuthProvider` adapts our own email login now and AUI's Microsoft Entra ID later. `Assistant` adapts the Anthropic API, or the offline rules, to one interface. |
| **Observer** | Behavioral | [`patterns/observer/`](apps/api/src/patterns/observer/) | Services publish events to the `EventBus`. `NotificationObserver` stores notifications and `RealtimeObserver` pushes them over Socket.IO. The booking code doesn't know who is listening. |
| **Strategy** | Behavioral | [`patterns/strategy/scoring.ts`](apps/api/src/patterns/strategy/scoring.ts) | The matchmaking score sits behind `ScoringStrategy`. `WeightedRuleScoring` scores sport, level, free hours, history and social lobbies. `RatingAwareScoring` wraps it to add rating closeness for ranked lobbies. A learned model could replace either one without any change to the services. |

---

## AI integration

1. **Natural-language search** (`POST /api/assistant/search`). Claude receives the student's sentence and today's date. It returns filters (sport, level, date, hour range) that are checked against a schema (`claude.adapter.ts`, using `messages.parse` with a Zod schema). The service then runs the normal match board and slot search with those filters. The answer says which engine understood the request: "Claude (AI)" or "the built-in parser".
2. **Invitation writer** (`POST /api/games/:id/invite-message`). Writes a short invitation the host can paste into a group chat.
3. **Matchmaking** (`WeightedRuleScoring` + `RatingAwareScoring`). An explainable score from 0 to 100, with its reasons shown to the student (FR-15): sport 40, level 25, free at that hour 20, played together before up to 10, how full the game is 5, newcomers lobby +15 for new students (+5 for others). In ranked games it adds +10 for a similar rating (within 100 points) and takes off 15 for a gap of more than 300.
4. **Ratings** (`domain/elo.ts`). Team Elo (K = 32): each team's strength is the average of its players' ratings.

Fairness and privacy (NFR-12, Law 09-08): the data model has no gender, nationality or ethnicity, and a unit test checks that extra fields don't change the score. Only game facts are sent to Claude, never other students' profiles. AI suggests, the host decides.

During development, we also used Claude Code as a coding assistant.

To turn on Claude, set `ANTHROPIC_API_KEY`. The model defaults to `claude-opus-5-5` and can be changed with `ANTHROPIC_MODEL`.

---

## Testing

```bash
npm test          # 89 tests: unit + integration (needs PostgreSQL, see below)
```

| Level | File | What it covers |
|---|---|---|
| Unit, EP + BVA | `tests/unit/pricing.test.ts` | Hour partitions (invalid below 0, day, with lights, invalid above 23) and the boundaries -1/0, 17/18 and 23/24. Refund partitions (started, late, early) and the boundaries -1/0 and 23/24/25. |
| Unit, EP + BVA | `tests/unit/rules.test.ts` | Weekly cap 0/1/2/3, booking window -1/0/7/8, which slot state wins, week boundaries |
| Unit, patterns | `tests/unit/patterns.test.ts` | Factory capacity limits (1/2/4/5), the strategy's ranking and fairness, the observer isolating a failure, the adapter falling back |
| Unit, EP + BVA | `tests/unit/elo.test.ts` | Expected score, win/draw/loss deltas, the rating-gap boundaries 100/101 and 300/301, newcomer lobbies ranked first |
| Integration | `tests/integration/social-ranked.api.test.ts` | Social lobbies shown first to newcomers, "Need players", "Fill my team", recording a ranked result (1000 → 1016 / 984), team checks, the leaderboards |
| Integration | `tests/integration/booking.api.test.ts` | The real Express app and a real PostgreSQL database: sign-in, booking, team periods, opening-hour BVA (7/8/22/23), **50 concurrent bookings giving exactly 1 winner**, cancelling, Sara's whole scenario, invitations, private games, staff closures, rules, and the assistant |

CI (`.github/workflows/ci.yml`) runs every test and the build on each push, against a PostgreSQL service container.

**Usability testing.** The protocol, the tasks taken from our scenarios, the SUS questionnaire and the results sheet are in [`docs/usability-test.md`](docs/usability-test.md).

---

## Run it locally

Requirements: Node.js 20 or later, and PostgreSQL 14 or later.

```bash
npm install
cp apps/api/.env.example apps/api/.env      # then set DATABASE_URL
npm run db:migrate                          # creates the tables
npm run db:seed                             # demo data: 48 users, ~130 bookings, ranked history
npm run dev                                 # API on :4000, web app on :5173
```

Open http://localhost:5173. Every demo account uses the password `playconnect2026`:

| Account | Persona |
|---|---|
| `s.benali@aui.ma` | Sara, a busy student who plays padel |
| `m.alaoui@aui.ma` | Mehdi, captain of the football club |
| `l.novak@aui.ma` | Lukas, an exchange student |
| `n.amrani@aui.ma` | Nadia, Sports Center staff (opens the dashboard) |

Tests use a separate database. Set `TEST_DATABASE_URL`; the default is `postgresql://playconnect@localhost:5433/playconnect_test`.

## Deploy

The repository contains a Render Blueprint ([`render.yaml`](render.yaml)):

1. Go to render.com, then **New → Blueprint**, and pick this GitHub repository.
2. Render creates the PostgreSQL database and the web service. It builds both apps, runs the migrations and seeds the demo data on the first start.
3. Optional: add `ANTHROPIC_API_KEY` in the service's Environment tab to turn on Claude.

## Project structure

```
apps/
  api/                    Node.js + Express + TypeScript
    prisma/               schema.prisma, migrations, seed.ts
    src/
      controllers/        presentation layer (HTTP)
      services/           business layer
      patterns/           factory · facade · adapter · observer · strategy
      repositories/       data access layer (Prisma)
      domain/             pure rules: pricing, rules, Elo, time, errors
      jobs/               reminder job
      realtime/           Socket.IO server
    tests/                unit + integration
  web/                    React + Vite + TypeScript
    src/pages/            Home, Book, Games, Game, Inbox, Profile, Leaderboard, Staff, Login
docs/                     architecture diagram, usability test plan
```

## Future work

- A mobile app (React Native with Expo) using the same REST API, with push notifications.
- AUI single sign-on through `AzureAdAuthAdapter`, once AUI IT approves it.
- Redis for short slot holds while a student fills in the booking form, and for rate limiting.
- French interface (NFR-09), recurring club bookings with staff approval (FR-28, FR-32), attendance and reliability (FR-26).

## Team contributions

_To fill in by the team: who did what, with links to their commits._

| Member | Contributions |
|---|---|
| Khalil Berjaoui | |
| Mohamed Amine Rachid | |
| Yassine Sadik | |
| Salma | |
