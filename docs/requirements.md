# KnowYourFinance: Requirements Specification (final)

**Course:** COMP 425, Software Engineering, Fall 2026
**Team:** Ledger Four
**Baseline:** [Milestone 2 SRS](requirements/milestone-2-srs.md), which still holds the original user stories, Gherkin acceptance criteria and requirement diagrams.

This document is the Milestone 2 requirements list brought up to date with the finished app. Every requirement has a status:

- **Kept**: delivered as written in Milestone 2.
- **Changed**: delivered, but the wording changed. The reason is given.
- **Added**: not in Milestone 2. The reason is given.
- **Dropped**: no longer a requirement. The reason is given.

Each requirement is linked to the test that verifies it in the [traceability matrix](testing.md#7-traceability-matrix).

## 1. Scope changes since Milestone 2

KYF started as a single-user tool. Several items that Milestone 2 listed as out of scope were brought in during Milestones 4 and 5, because a finance app that people can actually use needs them.

| Milestone 2 out-of-scope item | Final status | Reason |
|---|---|---|
| Live bank connection or bank login | Still out of scope | This is the core product decision. KYF never asks for a bank login. |
| Storing account, routing or card numbers | Still out of scope | Core privacy guarantee. |
| User accounts and access control | Brought into scope (FR-601 to FR-609) | Deploying the app publicly is impossible without separating each person's data. |
| Budgets and goals | Brought into scope (FR-507, FR-508) | Knowing what you spent is more useful next to what you planned to spend. |
| Recurring charge detection | Brought into scope (FR-509) | Subscriptions are a common student money leak. |
| Export to a file | Brought into scope (FR-512, FR-607) | People asked to keep their own copy of their data. |
| Statement formats other than delimited text | Brought into scope (FR-107, FR-108) | Many banks offer only Excel or PDF downloads. |
| Multi-currency | Still out of scope | Not needed by the target users. |

The roles also changed. The Standard User now has a personal account. The System Administrator role is still out of scope: there is no admin screen, and an operator manages the server through its cloud console.

## 2. Functional requirements

### 2.1 Ingestion

| ID | Requirement | Status |
|---|---|---|
| FR-101 | Accept a bank statement file of delimited rows, each with a date, a description and an amount. | Changed: also accepts other formats, see FR-107 and FR-108. |
| FR-102 | Parse each row into a transaction record. | Kept |
| FR-103 | Keep importing the remaining rows when one row fails to parse. | Kept |
| FR-104 | After an import, report rows parsed, transactions saved, rows skipped as unreadable and rows skipped as duplicates. | Kept |
| FR-105 | Reject a file over the size limit (NFR-06) with a clear message. | Kept |
| FR-106 | Skip a transaction identical to one already on record (same user, date, description, amount and direction). | Changed: a row repeated inside the same file is also counted as a duplicate. |
| FR-107 | Accept CSV, TSV, TXT and Excel (.xlsx) statements, recognize common header names, US date formats, currency symbols, bracketed negatives, and separate debit and credit columns. | Added: real bank exports vary far more than the Milestone 2 sample. |
| FR-108 | Accept a PDF statement by reading it in the browser and sending only the extracted rows, never the PDF itself. | Added: some banks, Wells Fargo included, mainly offer PDF statements. |
| FR-109 | Accept up to 12 files in one upload, and report success or failure for each file separately. | Added: a year of monthly statements should take one step. |
| FR-110 | Show a preview of what an import would save, and save nothing until the user confirms. | Added: lets the user catch a wrong file before it changes their numbers. |
| FR-111 | Let the user undo their most recent import. | Added: a safety net for mistakes. |
| FR-112 | Offer to swap income and expense signs when almost everything in a file was read as income. | Added: some credit card exports list purchases as positive numbers. |

### 2.2 Privacy and redaction

| ID | Requirement | Status |
|---|---|---|
| FR-201 | Never request, accept or store bank login credentials. | Kept |
| FR-202 | Never store an account, routing or card number. | Kept |
| FR-203 | Replace any run of 8 or more digits, with or without single separators, with a fixed placeholder before the text is used anywhere. | Kept |
| FR-204 | Redact as the first step for every parsed row, before categorization, duplicate checking or saving. | Kept |
| FR-205 | Report how many descriptions in an import were redacted, without revealing the original text. | Kept |
| FR-206 | Also redact email addresses and phone numbers found in descriptions. | Added: Zelle and payment lines often carry them. |

### 2.3 AI pipeline (automatic categorization)

| ID | Requirement | Status |
|---|---|---|
| FR-301 | Assign one category to every imported transaction from its description. | Kept |
| FR-302 | Use a category only when the confidence is at least 0.70. | Kept |
| FR-303 | Below 0.70, assign "Other" and mark the transaction as a low-confidence guess. | Kept |
| FR-304 | An empty or unrecognizable description gets the fallback category instead of failing the row. | Kept |
| FR-305 | Categorize only the already-redacted description. | Kept |
| FR-306 | Let the user change any transaction's category at any time. | Kept |
| FR-307 | Let the user turn a correction into a merchant rule that applies to matching past transactions and every future import, and takes priority over the built-in guess. | Added: users should not fix the same merchant twice. |
| FR-308 | Let the user move many selected transactions to one category at once. | Added: speeds up cleaning a first import. |

### 2.4 Transaction management

| ID | Requirement | Status |
|---|---|---|
| FR-401 | Create a transaction by hand with date, description, amount, direction and optional category. | Kept |
| FR-402 | View a list of all of the user's transactions. | Kept |
| FR-403 | Edit any field of a transaction. | Kept |
| FR-404 | Delete a transaction. | Kept |
| FR-405 | Reject a create or edit with a missing required field, naming the field. | Kept |
| FR-406 | Split one charge into several category lines that add up exactly to the original, and join them back. | Added: one Walmart receipt can be groceries and electronics. |
| FR-407 | Read a receipt photo on the user's device to fill in a split, without uploading the photo. | Added: makes splitting fast while keeping photos private. |
| FR-408 | Filter, sort and export the transaction list to CSV. | Added: needed once lists grow past a few dozen rows. |

### 2.5 Reporting and planning

| ID | Requirement | Status |
|---|---|---|
| FR-501 | Produce a report for any month and year. | Kept |
| FR-502 | Calculate total income, total expenses and net savings for the period. | Kept |
| FR-503 | Break expenses down by category. | Kept |
| FR-504 | Show a trailing trend of 1 to 24 months, one summary per month. | Kept |
| FR-505 | Generate plain-language observations comparing the period with the one before. | Kept |
| FR-506 | Mention a spending change only when it is 10% or more. | Kept |
| FR-507 | Let the user set a monthly limit per category and see spending against it as on track, at the limit, or over. | Added: a spending total means more next to a plan. |
| FR-508 | Let the user create savings goals with a target, an amount saved and a deadline, and show the monthly saving needed. | Added |
| FR-509 | Detect recurring charges and let the user mark each subscription as essential, unnecessary or cancelled. | Added |
| FR-510 | Show a spending calendar that colors each day against the user's own daily average. | Added: makes high-spend days visible at a glance. |
| FR-511 | Let the user click any month on the trend charts, or choose all months or a range, and see the transactions behind the totals. | Added: makes every chart number traceable. |
| FR-512 | Download a monthly report as CSV. | Added |
| FR-513 | Compare debt payoff strategies (smallest balance first and highest interest first). | Added |
| FR-514 | Show this week at a glance: spending yesterday, budget left, bills due in 7 days and unusual charges. | Added |
| FR-515 | Offer sample data to a new user with no transactions. | Added: lets people try the app before uploading anything real. |

### 2.6 Accounts and data control

| ID | Requirement | Status |
|---|---|---|
| FR-601 | Let a person create an account and sign in with an email and a password of at least 12 characters. | Added: required for public deployment. |
| FR-602 | Show each person only their own transactions, budgets, goals, rules and profile. | Added |
| FR-603 | Give each account a one-time recovery code and let the person reset a forgotten password with it. | Added |
| FR-604 | Send an email verification link. An unverified account still works but sees a reminder. | Added |
| FR-605 | Limit sign-in and recovery attempts per network address and overall. | Added: slows down password guessing. |
| FR-606 | Let the person delete their account and all of its data after re-entering the password. | Added |
| FR-607 | Let the person download all of their data as a JSON file, and their transactions as a spreadsheet. | Added |
| FR-608 | Let the person erase their transactions and budgets after typing a confirm word, keeping the account. | Added |
| FR-609 | Sign the person out after a period of inactivity. | Added: shared computers in labs and libraries. |

### 2.7 Dropped requirements

None. Every Milestone 2 functional requirement was delivered. Some features were built and later removed from the dashboard because they cluttered it and few people used them (a safe-to-spend forecast, a spending reduction advisor, a what-if simulator and a habits panel). They were never Milestone 2 requirements.

## 3. Non-functional requirements

| ID | Category | Requirement | Status |
|---|---|---|---|
| NFR-01 | Performance | A month report returns within 2.5 s for a user with 5,000 transactions. | Kept |
| NFR-02 | Performance | A 1,000-row statement is processed within 5 s. | Kept |
| NFR-03 | Security and privacy | 100% of parsed rows are redacted before any other step. | Kept |
| NFR-04 | Security and privacy | Pre-redaction text is never logged or sent anywhere. | Kept |
| NFR-05 | Security and privacy | No bank credential is ever stored, enforced by having no way to enter one. | Kept |
| NFR-06 | Reliability | Files over 10 MB are rejected with a specific message. | Kept |
| NFR-07 | Reliability | Data survives a routine restart with no loss. | Changed: data now lives in PostgreSQL (a Docker volume locally, a cloud database in production) instead of Supabase only. |
| NFR-08 | Reliability | One bad row never stops the well-formed rows. | Kept |
| NFR-09 | Usability | Every validation failure names the field. | Kept |
| NFR-10 | Usability | Income and expenses look different everywhere they are listed. | Kept |
| NFR-11 | Graceful degradation | If categorization is not confident, the fallback is applied in the same request with no extra delay. | Kept |
| NFR-12 | Security | Every table the app owns has row level security on, so a hosted database's public API cannot read it. | Added: a security advisor flagged the risk in October. |
| NFR-13 | Security | Pages are served with a content security policy and other security headers, and no inline scripts. | Added |
| NFR-14 | Security | Original statement files and receipt photos are never stored; PDFs and photos never leave the browser. | Added: makes the privacy promise structural. |
| NFR-15 | Reliability | Every network call from the browser times out with a readable message (30 s, 120 s for uploads). | Added |
| NFR-16 | Accessibility | Every control works by keyboard, keeps visible focus, and has a name a screen reader can read. | Added |
| NFR-17 | Maintainability | Branch coverage of the core modules stays at or above 70%, enforced by CI. | Added: Milestone 5 requirement. |
| NFR-18 | AI quality | When the categorizer picks a category other than Other, it is right at least 95% of the time on unseen merchants. | Added: a wrong category misleads more than an honest "Other". |
