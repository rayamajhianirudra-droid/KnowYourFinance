# KnowYourFinance: Design Document (final)

**Course:** COMP 425, Software Engineering, Fall 2026
**Team:** Ledger Four
**Baseline:** [Milestone 3 design](design/milestone-3-design.md). This document updates it to match the finished system. All diagrams here are also kept as Mermaid files in [`docs/diagrams`](diagrams/README.md).

## 1. Summary

KYF is a three-tier web app: a React single page app, a Spring Boot REST API, and a PostgreSQL database. It runs as Docker containers, locally with `docker compose` and in production on a public cloud (see [deployment.md](deployment.md)). The user never links a bank: statements are uploaded as files, sensitive numbers are removed before anything else happens, and each row is categorized by a rule-based classifier with a confidence score (see [ai-feature.md](ai-feature.md)).

## 2. Changes since Milestone 3

| Area | Milestone 3 design | Final system | Why |
|---|---|---|---|
| Users | One implicit user | Accounts with sessions, CSRF protection, recovery codes, email verification, rate limiting and account deletion | Required for public deployment |
| Data separation | `user_id` column, always 1 | Every row owned by an account; every query filters by the signed-in owner; row level security on every table | One person must never see another's data |
| Import | One CSV file | Up to 12 files of CSV, TSV, TXT or Excel; PDFs read in the browser; preview before saving; undo | Real banks export many formats |
| Categorization | Keyword list | User merchant rules first, then a wider keyword list matched at word starts | Fewer wrong and missing categories |
| New features | None | Budgets, savings goals, recurring bills, receipt splitting and scanning, spending calendar, month breakdown, debt planner, data export and deletion | See [requirements.md](requirements.md) |
| Hosting | Supabase database, app run by hand | Docker images built in CI, deployed to the cloud on every merge to `main` | Milestone 5 and 6 |
| Web server | Vite dev server | nginx serves the built app, forwards `/api`, and sends security headers | Production setup |

## 3. Architecture (container view)

```mermaid
%% file: 01-container.mmd
flowchart LR
    user([Standard User])

    subgraph browser [User's browser]
        spa["React single page app<br/>charts, PDF reader, receipt reader<br/>PDFs and photos stay here"]
    end

    subgraph server [Docker containers, local or in the cloud]
        web["frontend container<br/>nginx: serves the app,<br/>forwards /api, security headers"]
        api["backend container<br/>Spring Boot REST API<br/>sessions, CSRF, services, JPA"]
        db[("PostgreSQL 16<br/>row level security on every table")]
    end

    mail["SMTP server<br/>Mailpit locally"]
    file[/"Statement file<br/>downloaded by the user"/]

    user -->|HTTPS| spa
    user -.->|downloads from own bank| file
    file -.->|chosen in the browser| spa
    spa -->|"HTTPS, JSON and file upload"| web
    web -->|"/api forwarded"| api
    api -->|JDBC| db
    api -->|verification email| mail
```

- **Browser.** The React app does more than display data. It reads PDF statements with pdf.js and receipt photos with Tesseract.js, and sends only the extracted text rows, so the original files never leave the device (NFR-14).
- **nginx** serves the built app, sends every page with a content security policy and other security headers (NFR-13), and forwards `/api` to the backend, so the browser talks to one address and needs no CORS.
- **Backend** holds all business rules. It is stateless apart from the session, which is kept server side.
- **PostgreSQL** is the only place data is stored. Row level security is on for every table (NFR-12), so a hosted database's public API cannot read it; the backend connects as the table owner.

## 4. Structural design

### 4.1 Backend packages and classes

The backend has four layers: controllers accept HTTP, services hold rules, repositories talk to the database, and the `auth` package handles accounts and security. `RedactionUtil` is a static helper so it cannot be skipped or swapped by dependency injection.

```mermaid
%% file: 02-class.mmd
classDiagram
    direction LR

    class StatementController {
        +upload(file, preview)
        +uploadBatch(files, preview)
    }
    class TransactionController {
        +create()
        +list()
        +get()
        +update()
        +delete()
        +split(id, lines)
        +join(id)
    }
    class DashboardController {
        +report(year, month)
        +reportRange(start, end)
        +trends(year, month, monthsBack)
    }
    class BudgetController
    class CategoryRuleController
    class FinancialPlanningController
    class DataResetController
    class ProfileController
    class AuthController {
        +signup()
        +signin()
        +session()
        +verifyEmail()
        +resetPassword()
        +changePassword()
        +deleteAccount()
    }

    class StatementImportService {
        +importFile(input, fileName, ownerId, persist)
    }
    class StatementTableReader {
        +read(input, fileName) rows
    }
    class CsvStatementParser {
        +parse(input, fileName) ParseResult
    }
    class RedactionUtil {
        <<utility>>
        +redact(text) RedactionResult
    }
    class CategoryRuleService {
        +match(userRules, description)
        +save(ownerId, rule)
        +list()
        +delete()
    }
    class AutoCategorizer {
        +CONFIDENCE_THRESHOLD = 0.70
        +categorizeWithConfidence(text)
    }
    class DashboardService
    class InsightsService
    class BudgetService
    class SplitService
    class DataResetService
    class CredentialRateLimiter
    class EmailVerificationService
    class AccountTableProtection {
        +run() enables row level security
    }

    StatementController --> StatementImportService
    StatementImportService --> StatementTableReader
    StatementImportService --> CsvStatementParser
    StatementImportService ..> RedactionUtil : first step on every row
    StatementImportService --> CategoryRuleService : user rules first
    StatementImportService --> AutoCategorizer : then keywords
    TransactionController --> SplitService
    DashboardController --> DashboardService
    DashboardService --> InsightsService
    BudgetController --> BudgetService
    CategoryRuleController --> CategoryRuleService
    DataResetController --> DataResetService
    AuthController --> CredentialRateLimiter
    AuthController --> EmailVerificationService
    AuthController --> DataResetService : on account deletion
```

Repositories (`TransactionRepository`, `MonthlyBudgetRepository`, `CategoryRuleRepository`, `SavingsGoalRepository`, `SubscriptionDecisionRepository`, `UserProfileRepository`, `AccountRepository`, `EmailVerificationTokenRepository`) are Spring Data JPA interfaces, one per table.

### 4.2 Frontend structure

| Part | Contents |
|---|---|
| `src/App.jsx`, `AccountGate.jsx` | Sign-in gate, top bar, the five pages, idle sign-out |
| `src/components` | One component per screen or panel: `Dashboard`, `UploadStatement`, `ManualEntry`, `TransactionList`, `Budgets`, `TrendsChart`, `MonthBreakdown`, `SpendingCalendar`, `RecurringBills`, `SavingsGoals`, `ReceiptScanner`, `SplitDialog`, `YourData` and others |
| `src/utils` | Pure helpers with their own tests: money and date formatting, PDF statement parsing, receipt parsing, recurring bill detection, calendar levels, month breakdowns |
| `src/api.js` | The only place that calls the backend: adds the CSRF token, applies timeouts (NFR-15), and turns errors into readable messages |

### 4.3 Life of a transaction

```mermaid
%% file: 03-state.mmd
stateDiagram-v2
    [*] --> RowRead : file chosen and read
    RowRead --> Skipped : bad date, bad amount, too few columns
    Skipped --> [*] : counted as unreadable

    RowRead --> Redacted : numbers, emails and phones replaced
    Redacted --> RuleMatched : a user rule matches
    Redacted --> Scoring : no user rule
    Scoring --> AutoCategorized : confidence at least 0.70
    Scoring --> LowConfidence : below 0.70, category Other, flagged

    RuleMatched --> DuplicateCheck
    AutoCategorized --> DuplicateCheck
    LowConfidence --> DuplicateCheck

    DuplicateCheck --> Discarded : already on record or repeated in the file
    Discarded --> [*]
    DuplicateCheck --> Previewed : new
    Previewed --> [*] : user cancels, nothing saved
    Previewed --> Saved : user confirms

    Saved --> Reviewed : user edits or changes category, flag cleared
    Saved --> Split : user splits into lines
    Split --> Saved : user joins the lines back
    Saved --> Deleted : user deletes, undoes the import, or erases data
    Reviewed --> Deleted
    Deleted --> [*]
```

## 5. Behavioural design

### 5.1 Import statements (UC1)

```mermaid
%% file: 04-sequence-import.mmd
sequenceDiagram
    autonumber
    actor U as User
    participant UI as React app
    participant SC as StatementController
    participant IS as StatementImportService
    participant P as Reader and parser
    participant R as RedactionUtil
    participant C as Rules, then AutoCategorizer
    participant DB as PostgreSQL

    U->>UI: choose up to 12 files
    opt a PDF
        UI->>UI: read it with pdf.js and turn rows into CSV
    end
    UI->>SC: POST /api/statements/upload-batch?preview=true
    loop each file, on its own
        SC->>IS: importFile(file, owner, persist=false)
        IS->>P: read and parse rows
        P-->>IS: rows and unreadable count
        IS->>DB: one lookup of existing rows in the file's date span
        loop each row
            IS->>R: redact(description)
            Note over IS,R: always the first step (FR-204)
            IS->>C: category for the redacted text
            IS->>IS: skip if already known
        end
        IS-->>SC: summary for this file, or a message if it failed
    end
    SC-->>UI: one result per file
    UI-->>U: Review before saving
    U->>UI: Confirm and save
    UI->>SC: same files, preview=false
    SC->>IS: importFile(file, owner, persist=true)
    IS->>DB: lock this owner's imports, then save in batches
    SC-->>UI: saved counts and ids
    UI-->>U: done, with Undo last import
```

### 5.2 Sign up and isolation

```mermaid
%% file: 11-sequence-signup.mmd
sequenceDiagram
    autonumber
    actor U as User
    participant UI as React app
    participant AC as AuthController
    participant L as CredentialRateLimiter
    participant DB as PostgreSQL
    participant M as Mail server

    UI->>AC: GET /api/auth/csrf
    U->>UI: email and password (12 or more characters)
    UI->>AC: POST /api/auth/signup with CSRF token
    AC->>L: check(address)
    alt too many attempts
        AC-->>UI: 429 Try again in a minute
    else allowed
        AC->>DB: save account with BCrypt hash of password and recovery code
        AC->>M: verification link
        AC-->>UI: session cookie and one-time recovery code
        UI-->>U: save your recovery code
    end
    Note over UI,DB: Every later request is tied to the session's owner id,<br/>and every query filters by it (FR-602)
```

### 5.3 Month report and breakdown (UC6, UC8)

```mermaid
%% file: 06-sequence-report.mmd
sequenceDiagram
    autonumber
    actor U as User
    participant UI as Dashboard
    participant DC as DashboardController
    participant DS as DashboardService
    participant IN as InsightsService
    participant DB as PostgreSQL

    U->>UI: open Dashboard or pick a period
    UI->>DC: GET /api/dashboard/report?year&month
    DC->>DS: report for owner and month
    DS->>DB: sums by type and by category, this and the previous period
    DS->>IN: compare the two periods
    IN-->>DS: plain-language highlights (10% rule)
    DS-->>UI: totals, categories, comparison, highlights
    UI->>DC: GET /api/dashboard/trends
    DC-->>UI: up to 12 monthly summaries
    U->>UI: click a month, or choose a range
    UI->>UI: group that period's transactions by category,<br/>leaving transfers out, so it matches the chart
    UI-->>U: What made up the period
```

### 5.4 Low confidence and override (UC3, AI fallback)

The sequence from Milestone 3 still holds, with one addition: when the user changes a category, they can save a merchant rule, which updates matching past rows and is checked before the keyword list on every later import. See [ai-feature.md](ai-feature.md#1-what-it-does) for the flow.

## 6. Data design

```mermaid
%% file: 08-erd.mmd
erDiagram
    KYF_ACCOUNTS ||--o{ TRANSACTIONS : owns
    KYF_ACCOUNTS ||--o{ MONTHLY_BUDGETS : owns
    KYF_ACCOUNTS ||--o{ SAVINGS_GOALS : owns
    KYF_ACCOUNTS ||--o{ CATEGORY_RULES : owns
    KYF_ACCOUNTS ||--o{ SUBSCRIPTION_DECISIONS : owns
    KYF_ACCOUNTS ||--o| USER_PROFILE : has
    KYF_ACCOUNTS ||--o{ EMAIL_VERIFICATION_TOKENS : has

    KYF_ACCOUNTS {
        bigint id PK
        varchar email UK "254"
        varchar password_hash "BCrypt"
        boolean email_verified
        varchar recovery_hash "BCrypt, nullable"
    }
    TRANSACTIONS {
        bigint id PK
        date date
        varchar description "redacted, 255"
        numeric amount "19,4, always positive"
        varchar type "INCOME or EXPENSE"
        varchar category "one of 14"
        bigint user_id "owner"
        boolean low_confidence
        varchar split_group "nullable"
        varchar split_source_description "nullable"
        numeric split_source_amount "nullable"
    }
    MONTHLY_BUDGETS {
        bigint id PK
        bigint user_id "owner"
        date month_start
        varchar category
        numeric limit_amount
    }
    SAVINGS_GOALS {
        uuid id PK
        bigint owner_id
        varchar name
        numeric target_amount
        numeric saved_amount
        date deadline
    }
    CATEGORY_RULES {
        bigint id PK
        bigint user_id "owner"
        varchar pattern "lowercase merchant text"
        varchar category
    }
    SUBSCRIPTION_DECISIONS {
        bigint owner_id PK
        varchar merchant_key PK
        varchar status "ESSENTIAL, UNNECESSARY or CANCELLED"
    }
    USER_PROFILE {
        bigint user_id PK
        varchar full_name "optional"
    }
    EMAIL_VERIFICATION_TOKENS {
        bigint id PK
        bigint account_id
        varchar token_hash
        timestamp expires_at
        timestamp used_at
    }
```

Notes:

- The owner column holds the account's id as a negative number (`AccountPrincipal.ownerId()`), so data written before accounts existed (owner 1) can never be mistaken for a real account's data.
- Money is `numeric(19,4)` and `BigDecimal`, never floating point.
- Indexes on (owner, date) keep reports fast (NFR-01).
- Statement files, PDFs, receipt photos, bank logins and full account numbers are never stored.

## 7. Deployment and DevOps

See [deployment.md](deployment.md) for the cloud setup, its diagram, the pipeline and rollback.

## 8. Design decisions

| Decision | Alternatives considered | Reason |
|---|---|---|
| Never link a bank; import files | Plaid-style account linking | No bank credential ever exists in the system. The trade-off, no automatic syncing, is accepted. |
| Redact before anything else | Redact before display or storage only | No later code path can log, score or store the original numbers (FR-204). |
| Rule-based categorizer with user rules | Hosted language model, trained classifier | Private, instant, explainable and testable. See [ai-feature.md](ai-feature.md#2-model-or-service-used). |
| Read PDFs and receipt photos in the browser | Upload them to the server | The files never leave the device (NFR-14). |
| Preview before saving | Save on upload | The user sees what will change and can cancel. |
| Server-side sessions with CSRF tokens | JSON web tokens in local storage | A token in local storage can be stolen by any script on the page; a session cookie cannot be read by scripts. |
| Row level security on every table | Rely on the database not being exposed | Defence in depth if the database is hosted with a public API. |
| nginx in front of the API | Expose the API directly | One address for the browser, no CORS, central security headers. |
| PostgreSQL in Docker, the same in tests | H2 for tests, Supabase only | Tests run against the same database engine as production. |
| Owner id is negative account id | Reuse account id | Older rows owned by the implicit user 1 cannot leak into a new account. |

## 9. Risks that remain

1. **Categorization coverage.** Unknown merchants fall back to Other; see the [evaluation](ai-feature.md#4-evaluation).
2. **PDF layouts vary by bank.** Tested mainly on Wells Fargo layouts; other banks may need parser changes.
3. **Sessions live in server memory.** A restart signs everyone out, and more than one backend copy would need a shared session store.
4. **The rate limiter is per server and global.** A determined attacker could slow sign-in for everyone for a minute.
