# KnowYourFinance (KYF)

A personal finance app that helps you understand what you earn, spend, and save — **without linking your bank account.**

Instead of connecting to your bank (Plaid-style), you upload a CSV export of your statement. KYF parses it, automatically strips out anything that looks like an account/routing number, categorizes the transactions, and gives you a month/year income-vs-expense report. Cash spending is covered too, through manual entry — it lands in the exact same dashboard as everything else.

## Why no bank linking?

Most budgeting apps ask for your bank login and keep a standing connection to your account. KYF never does. The tradeoff is explicit: you lose automatic real-time syncing, and in exchange the app is structurally incapable of leaking your bank credentials — because it never has them in the first place. See [`docs/build-log/02-statement-upload-pipeline.md`](docs/build-log/02-statement-upload-pipeline.md) for exactly how the redaction works.

## Project structure

```
backend/    Spring Boot 3.5 / Java 21 REST API
frontend/   React (Vite) UI
docs/       build-log/ — plain-language documentation of every decision made, in build order
```

## Running it locally

Settings live in a file named `.env` in the project root. Copy `.env.example` to `.env` first. Never commit `.env`. With Docker (Option 1) the database runs in its own container and the defaults work as they are. To use the hosted Supabase database instead, fill in the three `SPRING_DATASOURCE_*` lines in `.env`.

### Option 1: Docker (nothing else to install)

```bash
cp .env.example .env          # Windows PowerShell: Copy-Item .env.example .env
docker compose up --build
```

Then open http://localhost:3000. The web page and the API share that one address. If another program already uses port 3000, add `KYF_PORT=3001` to your `.env` file and open http://localhost:3001 instead.

Stop the app with `docker compose down`. Your transactions stay in the `kyf-db-data` Docker volume and are there when you start it again. `docker compose down -v` also deletes the volume, which erases the data.

#### Verification email

Docker also starts [Mailpit](https://mailpit.axllent.org/), a local mail catcher, so the "verify your email" message works without sending real email: after signing up, save and acknowledge your recovery code. The dashboard then shows a verification reminder until you open the email in Mailpit at **http://localhost:8025** and follow its verification link. Nothing leaves your machine, and an unverified account is never blocked - it just sees a reminder. For a real deployment, point `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT` and `KYF_MAIL_FROM` at an SMTP server and set `KYF_APP_URL` to the address people reach the app at; see `.env.example`.

### Option 2: run the pieces directly

The backend has no built-in database address or login, so all three of these variables must be set in your shell before it will start: `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME` and `SPRING_DATASOURCE_PASSWORD`. For the hosted Supabase database, copy the values from the Session Pooler connection details in the Supabase dashboard (Project Settings > Database > Connection Pooling); `.env.example` shows the expected format. Running the backend this way does not read the `.env` file by itself. Then:

```bash
# Terminal 1: backend (http://localhost:8080), needs Java 21 and Maven
cd backend && mvn spring-boot:run

# Terminal 2: frontend (http://localhost:5173)
cd frontend && npm install && npm run dev
```

`./start.sh` starts both in one terminal. In Option 2 the data lives in Supabase, so it survives restarts whether or not the app is running.

### Running the tests

One command runs everything (needs Java 21, Maven, Node 22, and Docker for the database tests):

```bash
./run-tests.sh
```

Or run the two halves separately:

```bash
(cd backend && mvn -B verify)
(cd frontend && npm ci && npm run lint && npm test && npm run build)
```

The manual test checklist is in [docs/manual-tests.md](docs/manual-tests.md).

## Core features

- **Statement upload** (`POST /api/statements/upload-batch`) — up to 12 files at once (CSV, TSV, TXT or Excel .xlsx), redacted + categorized transactions out, one result per file. The single file endpoint `POST /api/statements/upload` still works.
- **Manual entry** (`POST /api/transactions`) — for cash spending, which never appears on a bank statement
- **Monthly report** (`GET /api/dashboard/report`) — income, expenses, net savings, and a category breakdown for any month/year you pick
- **Transaction list** — every transaction on file, statement-imported or manual, in one place

## Documentation

Everything is documented as it was built, in order, in [`docs/build-log/`](docs/build-log/):

1. [Backend foundations](docs/build-log/01-backend-foundations.md) — project scaffold, the `Transaction` model, why `BigDecimal`/enums
2. [Statement upload pipeline](docs/build-log/02-statement-upload-pipeline.md) — the redaction mechanism, in full
3. [Minimal frontend](docs/build-log/03-minimal-frontend.md) — the React UI
4. [Error handling](docs/build-log/04-error-handling.md) — clean API error responses
5. [First tests](docs/build-log/05-first-tests.md) — unit and controller-level tests

## Requirements and design

- [Milestone 2: Software Requirements Specification](docs/requirements/milestone-2-srs.md)
- [Milestone 3: Formal Analysis and Design Document](docs/design/milestone-3-design.md)
- [Mermaid diagram sources](docs/diagrams/) (one file per diagram, kept in sync with the design document)
- [Test reports](docs/testing/): Milestone 3 and Milestone 4

## Course context

This is a COMP 425 (Software Engineering) semester project at SMSU, following a waterfall model across six milestones (Opportunity Study, Requirements Spec, Design Doc, MVP and Docker, Testing and CI/CD, Final Showcase). It's also being used as a personal learning project — every technical decision is documented in plain language, not just implemented.

## Status

Milestone 4 added Docker, a build and publish pipeline, faster imports and trends, and a larger test suite. See [build log 19](docs/build-log/19-milestone-4-docker-ci-and-efficiency.md) and the [Milestone 4 test report](docs/testing/milestone-4-test-report.md). KYF now supports sign-up and sign-in with account-scoped financial data. See [Accounts and the existing database](#accounts-and-the-existing-database) for setup and legacy data handling.

## Monthly category budgets

Open **Budgets** to set category limits for a month, track expense progress, and see alerts at 80% and over budget. Limits are saved in the database; removing one leaves transactions untouched. See [the budget guide](docs/features/monthly-budgets.md) for behavior, API endpoints and deployment notes.

## Accounts and the existing database

Open the Compose web address, select **Create an account**, and use a synthetic
email and a unique password to demo local sign-up. Reload to check that the
session is restored, then try signing out and signing back in. The session uses
an HttpOnly cookie, and write requests use a session-bound CSRF token. The
database stores BCrypt password hashes. Sessions expire after 30 minutes of
inactivity and end when the backend restarts.

Compose supports localhost HTTP by default. Set `KYF_SECURE_COOKIES=true`
and serve the app over HTTPS outside local development. Keep the backend port
private and route traffic through nginx. For a standalone Vite and Maven setup
on localhost, set `KYF_SECURE_COOKIES=false` for Maven and use the Vite URL.
Credential attempts are limited per client address and across each backend
process. Multi-replica deployments should also enforce shared limits at ingress.

Hibernate adds the `kyf_accounts` table to the existing database. Legacy records
keep their original owners. Each authenticated account uses the negative of its
generated ID as its data owner, and registration rolls back if that owner already
has financial records. The backend enables PostgreSQL row-level security on the account table with no
policies for other roles. Use the account table owner as the backend database
role, and restrict access to any roles that can bypass row-level security.

To assign legacy data, back up PostgreSQL, restore it to an isolated database,
and rehearse the assignment there. Confirm the old owner and verify the recipient
account's identity outside KYF. After the recipient signs up, obtain its numeric
ID from `kyf_accounts` using database-admin access. Stop the app before running
the script on the intended database. The destination account must be empty.

```sh
psql -v legacy_owner=1 -v account_id=2 -f docs/operations/assign-legacy-owner.sql
```

The script updates transactions, budgets, and the saved profile in one database
transaction. It refuses to move data from a registered account or to a populated
destination. After the move, restart the app and verify the counts using the
recipient account.

## License

Copyright (c) 2026 The KnowYourFinance authors. All rights reserved.

This is proprietary software. No permission is granted to use, copy, modify,
distribute or deploy it without written permission. See [LICENSE](LICENSE).
