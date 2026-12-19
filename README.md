# KnowYourFinance (KYF)

**Know your money. Keep your bank login.**

KnowYourFinance shows students and anyone else what they earn, spend and save, without ever linking a bank account. You download the statement your bank already gives you (CSV, Excel or PDF) and upload it. KYF removes account numbers before anything is saved, sorts every transaction into a category, and turns it into a clear dashboard: monthly totals, trends you can click into, a spending calendar, budgets, savings goals and recurring bills.

- **Live app:** [https://kyf-frontend.onrender.com](https://kyf-frontend.onrender.com)
- **Author and maintainer:** Anirudra (AJ) Rayamajhi ([GitHub](https://github.com/rayamajhianirudra-droid))
- **Status:** actively developed personal project. It began as a COMP 425 Software Engineering team project at Southwest Minnesota State University (Fall 2026); the version submitted for the course is tagged `v1.0-class-submission`.

### Why it exists

Most budgeting apps ask for your bank login and keep a live connection to your accounts. KYF takes the opposite approach: privacy first. You choose exactly which statement to share, account and card numbers are removed before anything is stored, and every user's data is locked to their own account.

### Original contributors

KYF was started by Team Ledger Four, with Dr. Mohammad Shahab Uddin as faculty advisor. The whole team agreed that it continues as AJ's personal project, and their work remains part of it and of its history:

| Contributor | Contributions |
|---|---|
| Anirudra (AJ) Rayamajhi | Architecture, backend, statement import and redaction, categorization, security, dashboard, deployment, CI/CD and documentation |
| Ayush Gaire | Account sign in and email verification, budgets and spending alerts, financial planning and insights, debt payoff and emergency fund planners, spending and subscription calendars, CSV export and column detection |
| Sujal Rao | Email and phone number redaction during import, validation of manual transactions |
| Abdul Mughees | Team member during the COMP 425 milestones |

## Documentation

| Document | What it covers |
|---|---|
| [User guide](docs/user-guide.md) | How to sign up, import statements, fix categories and read the dashboard |
| [Requirements](docs/requirements.md) | Every functional and non-functional requirement, with what was added, changed or dropped and why |
| [Design](docs/design.md) | Architecture, classes, data model and sequence diagrams of the final system |
| [AI feature](docs/ai-feature.md) | How automatic categorization works, its evaluation, limitations and ethics |
| [Testing](docs/testing.md) | Test strategy, how to run each kind of test, results, acceptance testing and the traceability matrix |
| [Deployment](docs/deployment.md) | The cloud setup, CI/CD pipeline, environment variables, deploying and rolling back |
| [Scalability](docs/scalability.md) | How many people the app serves at once, its limits, the load test and capacity planning |
| [Acceptance testing kit](docs/acceptance-testing.md) | Scripts and record sheets for testers outside the team |
| [Manual test checklist](docs/manual-tests.md) | Hand checks for things automation does not cover |
| [Diagrams](docs/diagrams/README.md) | Every Mermaid diagram as its own file |
| [Build log](docs/build-log/) | How the app was built, step by step, with the reasons behind each decision |
| Earlier milestones | [Milestone 2 SRS](docs/requirements/milestone-2-srs.md), [Milestone 3 design](docs/design/milestone-3-design.md), [test reports](docs/testing/) |

## Project structure

```
backend/    Spring Boot 3.5 REST API on Java 21
frontend/   React 19 single page app built with Vite, served by nginx
docs/       All documentation (see the table above)
.github/    CI/CD workflows: backend, frontend, Docker images and deployment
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

Or run each part on its own:

```bash
(cd backend && mvn -B verify)                  # backend tests and the 70% branch coverage gate
(cd frontend && npm ci && npm run lint && npm run coverage && npm run build)
```

Coverage reports are written to `backend/target/site/jacoco/index.html` and `frontend/coverage/index.html`. Details for every kind of test, including the end-to-end and cloud smoke tests, are in [docs/testing.md](docs/testing.md#3-how-to-run-the-tests).

## Accounts and older local data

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
