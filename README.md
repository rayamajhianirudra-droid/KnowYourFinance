# KnowYourFinance (KYF)

**Know your money. Keep your bank login.**

[![Backend CI](https://github.com/rayamajhianirudra-droid/KnowYourFinance/actions/workflows/backend-ci.yml/badge.svg)](https://github.com/rayamajhianirudra-droid/KnowYourFinance/actions/workflows/backend-ci.yml)
[![Frontend CI](https://github.com/rayamajhianirudra-droid/KnowYourFinance/actions/workflows/frontend-ci.yml/badge.svg)](https://github.com/rayamajhianirudra-droid/KnowYourFinance/actions/workflows/frontend-ci.yml)
[![Docker images](https://github.com/rayamajhianirudra-droid/KnowYourFinance/actions/workflows/docker.yml/badge.svg)](https://github.com/rayamajhianirudra-droid/KnowYourFinance/actions/workflows/docker.yml)
![License: All rights reserved](https://img.shields.io/badge/license-all%20rights%20reserved-lightgrey)

**[Open the live app](https://kyf-frontend.onrender.com)** · built and maintained by [Anirudra (AJ) Rayamajhi](https://github.com/rayamajhianirudra-droid)

![KYF dashboard: income, expenses, savings rate and charts, using made-up sample data](docs/images/dashboard.png)

KnowYourFinance shows you what you earn, spend and save, without ever linking a bank account. Download the statement your bank already gives you (CSV, Excel or PDF) and upload it. KYF removes account numbers before anything is saved, sorts every transaction into a category, and turns it into a clear dashboard.

## Why privacy first

Most budgeting apps ask for your bank username and password, or keep a live connection to your accounts through a data aggregator. KYF takes the opposite approach:

- **No bank login, ever.** You choose exactly which statement to share.
- **Numbers removed first.** Account and card numbers, email addresses and phone numbers are stripped out before anything else happens to a row.
- **Files are never kept.** The uploaded statement is read and thrown away; only the transaction rows are saved.
- **Your data is yours alone.** Every row belongs to one account, the database locks each table with row level security, and you can download everything or delete your account at any time.

```mermaid
flowchart LR
    stmt[Bank statement<br/>CSV, Excel or PDF] --> browser[Your browser<br/>PDFs and receipt photos<br/>are read here]
    browser -- HTTPS --> redact[Redaction<br/>account, card, email<br/>and phone numbers removed]
    redact --> cat[Categorizer<br/>with a confidence score]
    cat --> db[(Your transactions only<br/>row level security)]
    redact -. after reading .-> gone[Original file<br/>discarded, never stored]
```

## Features

| Area | What you can do |
|---|---|
| Import | Upload up to 12 statements at once (CSV, TSV, Excel, PDF), read a receipt photo, add cash spending by hand. Re-importing the same statement skips duplicates. |
| Categories | Automatic categorization with a confidence score; anything unsure is flagged for review. Fix a category once and save it as your own rule. Split one purchase across several categories. |
| Dashboard | Income, spending and net for any month or date range, category breakdowns, trends you can click into to see the exact transactions behind them, and a traffic light spending calendar. |
| Planning | Monthly budgets with alerts, savings goals, an emergency fund planner, a debt payoff planner (snowball and avalanche) and a subscription calendar. |
| Your data | Download all your data, make a new recovery code, delete all your data or your whole account. |
| Accounts | Sign up with email and password, recovery codes instead of security questions, email verification, rate limited sign in, dark mode. |

| Click a month to see what made it up | Spending calendar | On a phone |
|---|---|---|
| ![Drilldown of November showing expenses by category](docs/images/drilldown.png) | ![Traffic light spending calendar for December](docs/images/spending-calendar.png) | ![Dashboard on a phone](docs/images/mobile.png) |

*All screenshots use the app's built-in sample data. Nothing in them is real.*

## Built with

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite, Recharts, pdf.js (PDFs read in the browser), Tesseract.js (receipt reading in the browser), served by nginx |
| Backend | Java 21, Spring Boot 3.5, Spring Security (sessions, CSRF protection, BCrypt), Spring Data JPA, Spring Session |
| Database | PostgreSQL 16 on Supabase, row level security on every table |
| Delivery | Docker, GitHub Actions, GitHub Container Registry, Render |
| Testing | JUnit 5, Mockito, Testcontainers, Vitest, Testing Library, Playwright, k6 |

## Engineering

- **Tested:** about 280 backend and 278 frontend tests on every pull request, with a 70% branch coverage gate on the core modules (currently 74 to 90%).
- **Continuous delivery:** every merge to main builds Docker images, deploys exactly those images, and runs a smoke test against the live site until it reports the new version.
- **Measured:** a k6 load test runs 20 simultaneous users on every pull request (median 4 ms, 0% errors on the CI runner). See [scalability](docs/scalability.md).
- **Secure by default:** HttpOnly and Secure session cookies, CSRF tokens, a strict Content Security Policy, rate limited sign in, no secrets in the repository.
- **Honest AI:** the categorizer is evaluated on a held-out set it was never tuned on, and it says "not sure" instead of guessing. See [AI feature](docs/ai-feature.md).

## Status

KYF is an actively developed personal project. It began as a COMP 425 Software Engineering team project at Southwest Minnesota State University in Fall 2026, where it received a final grade of 96%. The version submitted for the course is tagged `v1.0-class-submission`.

## Original contributors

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
| [Accounts and legacy data](docs/operations/accounts-and-legacy-data.md) | Session and cookie settings, and moving data from before accounts existed |
| [Diagrams](docs/diagrams/README.md) | Every Mermaid diagram as its own file |
| [Build log](docs/build-log/) | How the app was built, step by step, with the reasons behind each decision |
| Earlier milestones | [Milestone 2 SRS](docs/requirements/milestone-2-srs.md), [Milestone 3 design](docs/design/milestone-3-design.md), [test reports](docs/testing/) |

## Project structure

```
backend/    Spring Boot REST API on Java 21
frontend/   React single page app built with Vite, served by nginx
loadtest/   k6 load test
scripts/    Smoke test for any running copy of the app
docs/       All documentation (see the table above)
.github/    CI/CD workflows: backend, frontend, Docker images, deploy and load test
```

## Run it yourself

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

### Run the tests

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

## License

Copyright (c) 2026 Anirudra (AJ) Rayamajhi. All rights reserved.

This is proprietary software. No permission is granted to use, copy, modify,
distribute or deploy it without written permission. See [LICENSE](LICENSE).
