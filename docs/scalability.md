# Scalability and capacity

This document explains how many people KnowYourFinance can serve at once, what limits that number, how we measure it, and what a much larger app does differently. It doubles as a short guide to the ideas, so each section starts with the term and what it means.

## 1. The words

| Term | What it means | In KYF |
|---|---|---|
| Concurrent users | People using the app at the same moment. Registered accounts do not matter; only people clicking at the same time do. | Measured by the load test (section 5) |
| Throughput | Requests the system can answer per second. | Reported by the load test as "requests per second" |
| Latency | How long one request takes. We look at the median (the typical case) and the 95th percentile, or p95 (the slowest 5%), because averages hide the slow cases users notice. | Target: p95 under 1 second |
| Capacity | The most load the system handles while still meeting its latency target. | Section 6 |
| Resource limits, quotas | What a hosting plan allows: CPU, memory, storage, connections. | Section 3 |
| Connection pool | A small set of database connections kept open and lent to requests, instead of opening a new connection for every request. | HikariCP, 5 connections |
| Stateless server | A server that keeps nothing about users in its own memory, so any copy of it can answer any request. | Yes, since sessions moved to the database (section 4.1) |
| Vertical scaling | Making one server bigger (more CPU and memory). | Change the Render plan |
| Horizontal scaling | Running more copies of the server behind a load balancer. | Possible now that sessions are shared; see 4.1 for the one thing left |
| Liveness and readiness | Two health checks. Liveness: is the process running? Readiness: can it do its job, here meaning can it reach the database? | `/api/health` and `/api/health/ready` |
| Load test, stress test | A load test runs the expected peak and checks the targets. A stress test keeps adding users until something breaks, to find the limit. | `loadtest/kyf-load.js` does both, by changing VUS |
| SLO (service level objective) | A target the team promises itself, such as "95% of requests under 1 second". | The load test thresholds |
| Capacity planning | Using measurements and growth forecasts to decide when to add resources, before users feel it. | Section 6 |

## 2. Where a request spends its time

```mermaid
flowchart LR
    user([Browser]) -- HTTPS --> fe[Frontend<br/>nginx]
    fe -- "/api" --> be[Backend<br/>Spring Boot]
    be -- "borrow 1 of 5 pooled connections" --> db[(PostgreSQL<br/>on Supabase)]
```

Each signed in request goes browser, nginx, backend, database and back. The backend borrows a pooled connection for the few milliseconds a query takes, then returns it. That is why 5 connections can serve far more than 5 people: a month report takes 8 to 40 ms of database time, so one connection can serve dozens of requests per second.

## 3. Our limits today (free plans)

| Part | Limit | What hits it first |
|---|---|---|
| Render backend | 0.1 CPU, 512 MB memory, sleeps after a quiet period | CPU, during report building and statement imports. This is our real ceiling on concurrent users. |
| Render frontend | 0.1 CPU, 512 MB memory | Almost never: nginx serving files is cheap. |
| Supabase database | 500 MB storage, 200 pooled connections in transaction mode or 15 in session mode, paused after a week without use | Storage, long term. Our pool uses 5 connections, well inside the limit. |
| Our own code | Sign in, sign up and password routes allow 30 tries per address and 120 in total per minute | Only an attack, or a load test that signs in too often. |

Storage estimate: one transaction row with its indexes takes roughly 300 to 500 bytes, so the free 500 MB holds about one million transactions. A student imports about 1,200 a year, so the free database fits around 800 people's full year of data.

## 4. What we added for scale, and why

### 4.1 Sessions in the database (stateless backend)

Before: when someone signed in, the backend remembered them in its own memory. Two problems followed. Every redeploy or restart signed everyone out, and a second copy of the backend could not recognise anyone the first copy had signed in, so we could never scale horizontally.

Now: sessions are stored in PostgreSQL by Spring Session, in two tables, `spring_session` and `spring_session_attributes`. Any copy of the backend can read any session, and a restart signs nobody out. The tables get row level security like every other table. `SharedSessionIntegrationTest` proves it: it signs up over real HTTP, finds the session row, deletes the row, and checks the same cookie no longer works, which shows the server kept no copy of its own.

The cost: each signed in request now reads its session from the database and updates its last access time, a few milliseconds and one pooled connection for a moment. Large apps usually keep sessions in Redis, an in-memory store, to make this cheaper. At our size PostgreSQL is simpler and adds no new service to run or pay for.

The one thing left before running several copies: the sign in rate limiter counts attempts in each server's memory, so with three copies an attacker gets three times the attempts. A shared limiter (in Redis, or at the load balancer) fixes that. Not needed while we run one copy.

### 4.2 Liveness and readiness checks

`/api/health` answers as long as the process runs. It never touches the database. Render uses it to decide whether to restart the backend, and it must not restart a healthy server just because the database was slow for a moment.

`/api/health/ready` runs `SELECT 1` and answers 503 if the database does not respond. It tells "the app is down" apart from "the database is down", and reports how long the query took. The deploy smoke test checks it after every deploy. It never shows the database error itself, which could name the database host.

### 4.3 Load testing

`loadtest/kyf-load.js` is a k6 script. It creates a few throwaway accounts, imports a 120 row sample statement into each so reports have real data, then ramps up virtual users who open the dashboard (session, month report, trends, budgets, transaction list), pause like a person reading, and sometimes add a transaction. At the end it deletes every throwaway account.

It runs in two places:

- **On every pull request**, 20 virtual users for 30 seconds against the app started on the GitHub runner. This catches a change that makes the app slow. The runner is much faster than our free cloud instance, so these numbers are a regression check, not the live capacity.
- **By hand**, from Actions, Load test, Run workflow. Choose `local` or `live`, the number of virtual users and how long to hold the peak. The `live` run measures the real capacity of the deployed site.

The run fails if more than 1% of requests fail or p95 latency goes over 1 second. Results go into the run summary.

First result, on the GitHub runner (4 CPUs, app and database on the same machine), 20 virtual users for 30 seconds: 1,282 requests, 0% failed, median 4 ms, p95 8 ms, month report p95 7 ms. The free cloud instance has a small fraction of that CPU, so the live numbers will be higher; the `live` run measures them.

To find the limit (a stress test), run `live` several times with more users each time, for example 10, 20, 40, 80, and note where p95 crosses 1 second or errors appear. That number is our measured capacity.

## 5. How to run the load test yourself

With the app running locally (`docker compose up --build -d`):

```
docker run --rm -i --network host -e BASE_URL=http://localhost:3000 -e VUS=20 -e DURATION=1m grafana/k6 run - < loadtest/kyf-load.js
```

On Windows PowerShell, use `Get-Content loadtest/kyf-load.js | docker run --rm -i -e BASE_URL=http://host.docker.internal:3000 -e VUS=20 -e DURATION=1m grafana/k6 run -`.

## 6. Capacity planning for KYF

| Stage | Expected users | What to change | Monthly cost |
|---|---|---|---|
| Class project and demos | A few dozen | Nothing. Wake the site a minute before a demo. | $0 |
| Public beta | Hundreds registered, 20 to 50 at once | Backend to Render Starter (no sleeping, 5 times the CPU). Keep the Supabase project active. | about $7 |
| Real product | Thousands registered, 100 to 200 at once | Supabase Pro (8 GB, no pausing), backend Standard, `KYF_DB_POOL_SIZE` 10 to 15. | about $50 |
| Growth | Tens of thousands | Two or more backend copies behind Render's load balancer, Redis for sessions and the rate limiter, a read replica for reports, background workers for imports. | $150 and up |

Rule of thumb from large services: plan to run at 50 to 70% of measured capacity at the busiest time, so a spike or a failed server does not take the app down.

## 7. What large apps do that we do not (yet)

Credit bureaus, banks and budgeting apps at national scale add these on top of what we have. Each solves a problem we do not have at our size, so adding them now would cost money and complexity for no benefit.

| Practice | What it solves | When KYF would need it |
|---|---|---|
| Autoscaling | Adds server copies automatically when CPU or traffic rises | When traffic swings a lot during the day |
| Caching (Redis, CDN) | Serves repeated reads without touching the database | When the same report is read far more than it changes |
| Read replicas | Copies of the database that only serve reads | When reports slow down imports |
| Queues and background workers | Moves slow work (big imports, monthly PDFs) out of the user's request | When imports take more than a few seconds |
| Sharding | Splits data across several databases | Millions of users |
| Multi region and disaster recovery | Survives a whole data center going down | When downtime has a real cost, often required by financial regulators |
| Chaos engineering | Breaks things on purpose to prove failover works | Once there is failover to test |
| Monitoring with alerts and SLOs | Warns before users notice | As soon as there are real users. Render and Supabase dashboards are our start. |
