# Deployment

KnowYourFinance runs in the cloud as two Docker containers on Render, with its database on Supabase. The containers are the same images that CI builds and publishes for every merge to main, so what we test is what we run.

Live site: [https://kyf-frontend.onrender.com](https://kyf-frontend.onrender.com)

## 1. What runs where

| Part | Where | What it is | Image or plan |
|---|---|---|---|
| Frontend | Render web service `kyf-frontend` | nginx serving the built React app. It also forwards every `/api/` request to the backend, so the browser only ever talks to one address. | `ghcr.io/rayamajhianirudra-droid/knowyourfinance-frontend` |
| Backend | Render web service `kyf-backend` | The Spring Boot REST API. | `ghcr.io/rayamajhianirudra-droid/knowyourfinance-backend` |
| Database | Supabase project | PostgreSQL 16, reached through the Session Pooler. The backend turns on row level security for every table when it starts. | Supabase free tier |
| Images | GitHub Container Registry | One image per service, tagged `latest` and with the full commit SHA. | Published by the Docker images workflow |
| Pipeline | GitHub Actions | Tests, image builds, deploys and the smoke test. | `backend-ci.yml`, `frontend-ci.yml`, `docker.yml`, `deploy.yml` |

Both Render services should be in the same region, the one closest to the Supabase project, so requests between them stay short.

HTTPS is provided by Render. Render gives each service an `onrender.com` address with a certificate and sends plain HTTP visitors to HTTPS. Because the page is served over HTTPS, the backend marks the session cookie `Secure` (`KYF_SECURE_COOKIES=true`).

## 2. Diagram

```mermaid
flowchart LR
    subgraph gh[GitHub]
        pr[Pull request] --> ci[Backend CI, Frontend CI<br/>and Docker image checks]
        ci --> merge[Merge to main]
        merge --> build[Docker images workflow<br/>build, test, push tagged with the commit]
        build --> deploy[Deploy workflow]
        secrets[/"GitHub Secrets<br/>Render deploy hook URLs"/] -.-> deploy
    end

    build --> ghcr[(GitHub Container Registry<br/>knowyourfinance-backend<br/>knowyourfinance-frontend)]
    deploy -- "deploy hook with imgURL pinned to the commit" --> render

    subgraph render[Render]
        fe[kyf-frontend web service<br/>nginx serving the React app]
        be[kyf-backend web service<br/>Spring Boot API]
        envs[/"Environment variables<br/>database login, cookie and mail settings"/] -.-> be
    end

    ghcr -- pulls image --> fe
    ghcr -- pulls image --> be
    user([Browser on laptop or phone]) -- HTTPS --> fe
    fe -- "/api/* over HTTPS" --> be
    be -- "JDBC over TLS, Session Pooler" --> db[(Supabase PostgreSQL<br/>row level security on every table)]
    deploy -- "smoke test waits for the new commit" --> fe
```

Source: [diagrams/09-deployment.mmd](diagrams/09-deployment.mmd).

## 3. The CI/CD pipeline

1. **Pull request.** Backend CI runs `mvn verify` (unit, integration and performance tests, plus the 70% branch coverage gate). Frontend CI runs lint, the Vitest suite with its coverage gate, and a production build. The Docker images workflow builds both images and runs two container tests: the frontend image on its own (page, deep links, security headers), and the whole stack with `docker compose`, which signs up, saves and imports transactions, restarts the stack to prove data survives, runs a Playwright check in a phone sized browser, and runs `scripts/smoke-test.sh`. A pull request is merged only when everything is green and a teammate has reviewed it.
2. **Merge to main.** The Docker images workflow runs again and this time pushes both images to the GitHub Container Registry, tagged `latest` and with the commit SHA. The commit SHA is also stamped inside each image: the backend reports it at `/api/health` and the frontend serves it at `/version.txt`.
3. **Deploy.** When the image workflow succeeds on main, the Deploy workflow (`deploy.yml`) calls each Render service's deploy hook with `imgURL` set to that commit's image. Render pulls the image and starts it, and the service's health check path (`/api/health` or `/`) tells Render when the new container is ready.
4. **Smoke test.** The Deploy workflow then runs `scripts/smoke-test.sh` against the live address. It waits until both `/version.txt` and `/api/health` report the new commit (so it can never pass by testing the old version), then checks that the page loads with all five security headers, that a deep link loads the app, that plain HTTP redirects to HTTPS, that `/api/transactions` refuses a visitor who is not signed in, and that signing in with an unknown account gets a clean 401, which proves the backend can reach the database. It creates no accounts and saves nothing. The result is written to the workflow summary.

Changes that only touch documentation do not rebuild images, so they do not trigger a deploy.

## 4. Environment variables

Values are never committed. They live in Render (service settings, Environment) and in GitHub (Settings, Secrets and variables, Actions). Only the names are listed here.

### Backend service (`kyf-backend`)

| Name | Purpose |
|---|---|
| `SPRING_DATASOURCE_URL` | JDBC address of the Supabase Session Pooler, with `?sslmode=require` |
| `SPRING_DATASOURCE_USERNAME` | Pooler user name (`postgres.<project ref>`) |
| `SPRING_DATASOURCE_PASSWORD` | Database password |
| `KYF_SECURE_COOKIES` | `true`, so the session cookie is only sent over HTTPS |
| `KYF_APP_URL` | The live frontend address, used in emailed verification links |
| `SERVER_FORWARD_HEADERS_STRATEGY` | `native`, so the app trusts the proxy's forwarded headers |
| `PORT` | `8080`, the port the API listens on |
| `JAVA_OPTS` | Optional. JVM memory flags; the image default is `-XX:MaxRAMPercentage=75 -XX:+UseSerialGC` |
| `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT`, `SPRING_MAIL_USERNAME`, `SPRING_MAIL_PASSWORD`, `SPRING_MAIL_AUTH`, `SPRING_MAIL_STARTTLS`, `KYF_MAIL_FROM` | Optional. A real SMTP server for verification emails. Without them the app still works; sign up simply sends no email, and verification never blocks using the app. |
| `KYF_DB_POOL_SIZE` | Optional. Database connections to keep, default 5 |

### Frontend service (`kyf-frontend`)

| Name | Purpose |
|---|---|
| `KYF_BACKEND_URL` | Where nginx forwards `/api/`. The backend's `https://...onrender.com` address on the free plan, or its private address (for example `http://kyf-backend:8080`) when the backend is on a paid plan |
| `PORT` | The port nginx listens on. Render's default is `10000` |

### GitHub Actions

| Name | Kind | Purpose |
|---|---|---|
| `RENDER_BACKEND_DEPLOY_HOOK` | Secret | Deploy hook URL of `kyf-backend` |
| `RENDER_FRONTEND_DEPLOY_HOOK` | Secret | Deploy hook URL of `kyf-frontend` |
| `KYF_LIVE_URL` | Variable | Public HTTPS address of the frontend, used by the smoke test |

Until these three are set, the Deploy workflow writes a warning and stops without failing, so the main branch stays green.

## 5. First time setup

This is done once, by a team member with access to the Render account, the Supabase project and the repository settings.

**Supabase**

1. Open the project, click **Connect**, and choose **Session pooler**. Copy the host, port (5432), database (`postgres`) and user (`postgres.<project ref>`).
2. Build the JDBC address: `jdbc:postgresql://<pooler host>:5432/postgres?sslmode=require`.
3. Use the database password set when the project was created (reset it under Project Settings, Database if nobody has it).

**Images**

4. In GitHub, open the repository's **Packages** and check each `knowyourfinance-*` package. Either set its visibility to public (the images contain no secrets; every setting comes from the environment), or keep them private and in Render add a registry credential for `ghcr.io` with a GitHub personal access token that has only the `read:packages` scope.

**Render**

5. **New, Web Service, Existing Image.** Image URL `ghcr.io/rayamajhianirudra-droid/knowyourfinance-backend:latest`. Name it `kyf-backend`, pick a US region, choose the instance type, and add the backend variables from section 4. Under Advanced set the health check path to `/api/health`. Deploy, and note its `onrender.com` address.
6. **New, Web Service, Existing Image** again with `...-frontend:latest`. Name it `kyf-frontend`, same region, health check path `/`, and set `KYF_BACKEND_URL` to the backend address from step 5. Deploy. Its `onrender.com` address is the live site.
7. Go back to the backend and set `KYF_APP_URL` to the live site address.
8. In each service, open **Settings, Deploy Hook** and copy the URL.

**GitHub**

9. Under Settings, Secrets and variables, Actions, add the two deploy hooks as secrets and `KYF_LIVE_URL` as a variable.
10. Open Actions, choose **Deploy**, click **Run workflow** and leave the commit empty. It deploys the newest build of main and runs the smoke test. From now on every merge that changes the app deploys by itself.

## 6. How to deploy

Normally nothing needs doing: merge a pull request that changes the app and the pipeline builds, deploys and checks it. Watch it under Actions, Deploy. The green run's summary shows the commit and the smoke test output.

To redeploy by hand (for example after changing an environment variable), either use **Manual Deploy** in the Render service, or run the Deploy workflow from the Actions tab with the commit left empty.

## 7. How to roll back

Every image is kept in the registry under its commit SHA, so any earlier build can be put back.

- **From GitHub (both services together):** Actions, Deploy, Run workflow, and paste the full SHA of the last good commit (find it in the history of main or in an earlier Deploy run summary). The workflow deploys that commit's images to both services and runs the smoke test against them.
- **From Render (one service):** open the service, **Events**, find the last good deploy and choose **Rollback**. Render redeploys that exact image.

Then fix the problem on a branch and merge as usual; the next deploy moves forward again. A rollback does not undo database changes. Our schema changes only ever add tables or columns, so an older backend still runs against a newer database.

## 8. Limits and choices

- **Free instances sleep.** A free Render service stops after a while without visitors and takes up to about a minute to wake. The first visit after a quiet period is slow; later ones are normal. The smoke test waits up to 15 minutes for this reason. Before a demo, open the site a minute early.
- **Memory.** A free instance has 512 MB. The JVM is told to use at most 75% of the container's memory. If the backend is restarted for running out of memory, move it to the Starter plan.
- **Why the frontend calls the backend's public address.** Render's private network lets a free service send requests but not receive them, so a free backend can only be reached at its public HTTPS address. That works, but every request then reaches the backend from the frontend service, so the sign in rate limit, which counts attempts per address, is shared by all users. With the backend on a paid plan, set `KYF_BACKEND_URL` to its private address instead; traffic then stays inside Render and the limit applies per visitor again. No code changes are needed either way.
- **Direct API access.** The backend's own address is public, but it accepts the same requests as the site and nothing more: every data route needs a session, every change needs the CSRF token, and other websites are blocked by CORS.
- **Database location.** Statement files are read and thrown away; only the transaction rows are stored, in Supabase. Card and account numbers are removed before anything is saved, and each table has row level security turned on, so Supabase's public API cannot read them. See section 9 of the [user guide](user-guide.md).

## 9. Troubleshooting

| What you see | Likely cause and fix |
|---|---|
| Deploy workflow says "Deploy skipped" | The two secrets or the `KYF_LIVE_URL` variable are missing (section 4). |
| Render cannot pull the image | The package is private and no registry credential is set (step 4). |
| Deploy hook call fails with 400 | The service's image URL in Render does not match `ghcr.io/rayamajhianirudra-droid/knowyourfinance-<service>`. |
| Page loads but every action says something went wrong | `KYF_BACKEND_URL` on the frontend is wrong, or the backend is still starting. Open `<live site>/api/health`. |
| Backend log shows a database connection error | Check the three `SPRING_DATASOURCE_*` values and that the URL uses the Session Pooler host, not the direct host. |
| Signed in, but immediately signed out | `KYF_SECURE_COOKIES` is `true` but the site was opened over plain HTTP. Use the `https://` address. |
| Smoke test times out waiting for the commit | Render is still deploying or the deploy failed. Check the service's Events and Logs in Render. |
