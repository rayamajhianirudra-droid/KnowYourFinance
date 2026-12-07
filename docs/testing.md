# KnowYourFinance: Testing

**Course:** COMP 425, Software Engineering, Fall 2026
**Team:** Ledger Four
**Earlier reports:** [Milestone 4 test report](testing/milestone-4-test-report.md), [first test report](testing/test-report.md), [manual checklist](manual-tests.md)

## 1. Test strategy

Every change reaches `main` only through a pull request, and every pull request runs the whole suite in GitHub Actions. A feature is not finished until it has:

- **Unit tests** for its logic.
- **An integration test** if it touches the API or the database.
- **An end-to-end test** if it changes a key user journey (sign up, import, review the dashboard).

| Level | What it checks | Tool | Where |
|---|---|---|---|
| Backend unit | Services, parsing, redaction, categorization, controllers with mocked data | JUnit 5, Mockito, Spring MockMvc | `backend/src/test` |
| Backend integration | Real SQL, account isolation, row level security, sessions, email verification, password recovery | Testcontainers with PostgreSQL 16 | `*IntegrationTest.java` |
| Frontend unit and component | Helpers (money, dates, PDF and receipt parsing, recurring bills) and React screens | Vitest, Testing Library, jsdom | `frontend/src/__tests__` |
| Full-stack smoke | The built Docker images start together; sign up, import two files, preview, re-import and security headers work over HTTP | docker compose, curl | `.github/workflows/docker.yml` |
| Browser end-to-end | A real Chrome signs up, saves its recovery code, reads the dashboard after a transaction is added, saves a savings goal and downloads the monthly report | Playwright | `frontend/tests/financial-planning-smoke.cjs` |
| Cloud smoke | After each deployment: the live page and API report the new commit, the page and security headers load, HTTP redirects to HTTPS, data needs sign in, and the database answers | `scripts/smoke-test.sh`, run by the deploy workflow (and against the local stack in CI) | [deployment.md](deployment.md#3-the-cicd-pipeline) |
| Performance | Report and import time against NFR-01 and NFR-02 with 5,000 and 1,000 rows | JUnit on PostgreSQL | `PerformanceTest.java` |
| AI evaluation | Categorizer accuracy and precision on a tuning set and a holdout set | JUnit | `AutoCategorizerEvaluationTest.java` |
| Coverage gate | Branch coverage of core modules at least 70% | JaCoCo, Vitest v8 | `backend/pom.xml`, `frontend/vite.config.js` |
| Acceptance | People outside the team complete the main scenarios on the live app | Moderated sessions | [Section 6](#6-acceptance-testing) |
| Manual | Visual and exploratory checks | Checklist | [manual-tests.md](manual-tests.md) |

## 2. Tools and environment

| Item | Version or detail |
|---|---|
| CI | GitHub Actions on `ubuntu-latest`, workflows Backend CI, Frontend CI, Docker images, Deploy |
| Backend | Java 21, Spring Boot 3.5, Maven, JUnit 5, Mockito, Testcontainers |
| Frontend | Node 22, React 19, Vite, Vitest, Testing Library, oxlint |
| Database in tests | PostgreSQL 16 in a throwaway Testcontainers container, the same version as production |
| Browser test | Playwright driving Chrome |

## 3. How to run the tests

Everything at once (needs Java 21, Maven, Node 22 and Docker):

```bash
./run-tests.sh
```

| What | Command | Notes |
|---|---|---|
| Backend tests and coverage | `cd backend && mvn verify` | Report at `backend/target/site/jacoco/index.html`. Fails under 70% branch coverage. Database tests are skipped when Docker is not running. |
| One backend class | `cd backend && mvn test -Dtest=AutoCategorizerEvaluationTest` | Prints the AI evaluation numbers |
| Frontend tests | `cd frontend && npm test` | |
| Frontend coverage | `cd frontend && npm run coverage` | Report at `frontend/coverage/index.html`. Fails under 70% branch coverage. |
| Lint | `cd frontend && npm run lint` | |
| Full-stack smoke | `docker compose up --build`, then follow the steps in `.github/workflows/docker.yml` | CI runs this on every pull request |
| Browser end-to-end | Start the app on port 3000, `npm install playwright`, then `node frontend/tests/financial-planning-smoke.cjs` | |
| Cloud smoke | `./scripts/smoke-test.sh https://<live address>` (bash, curl and jq) | Run by the deploy workflow after every deployment. Safe to run any time: it creates and saves nothing. |
| Manual checklist | See [manual-tests.md](manual-tests.md) | |

## 4. Latest results

### 4.1 Automated suite

Source: CI on the submitted commit (see the final report's cover page for the tag).

| Suite | Tests | Passed | Failed | Skipped |
|---|---|---|---|---|
| Backend (unit and integration) | 275 | 275 | 0 | 0 |
| Frontend (unit and component) | 278 | 278 | 0 | 0 |
| Full-stack smoke | 1 job | Pass | | |
| Browser end-to-end | 1 journey | Pass | | |

### 4.2 Coverage

Branch coverage of the core modules, from the CI run of pull request #93 (the coverage gate):

| Module | Branch coverage | Line coverage |
|---|---|---|
| Backend `service` (import, parsing, redaction, categorization, reports, budgets, splits) | 89.9% (275 of 306) | 98.2% |
| Backend `controller` (REST API) | 87.5% (63 of 72) | 95.3% |
| Backend `auth` (accounts, sessions, recovery, verification) | 73.7% (56 of 76) | 91.1% |
| Frontend `src/utils` and `src/api.js` | 83.2% (704 of 846) | 88.8% |

All core modules are above the 70% gate. The weakest is `auth`, because some failure branches (a mail server that is down, for example) are hard to reach in a test.

## 5. Non-functional test results

### 5.1 Performance

Measured by `PerformanceTest` against PostgreSQL in CI. These are CI measurements, not production benchmarks.

| Requirement | Target | Measured |
|---|---|---|
| NFR-01 month report, 5,000 transactions | under 2,500 ms | 39 ms first call, 8 ms after |
| NFR-01 custom range over 5,000 transactions | under 2,500 ms | 17 ms |
| NFR-01 24-month trend | under 2,500 ms | 21 ms |
| NFR-02 import 1,000 rows | under 5,000 ms | 244 ms |
| NFR-02 re-import the same 1,000 rows (all duplicates) | under 5,000 ms | 104 ms |

### 5.2 Security

| Check | How it is tested | Result |
|---|---|---|
| Account numbers never stored (FR-202, FR-203, NFR-03) | 12 `RedactionUtilTest` cases, `redactsSensitiveNumbersBeforeSaving` | Pass |
| Email and phone numbers removed (FR-206) | `removesEmailAndFormattedPhoneFromOneDescription` | Pass |
| One user cannot see another's data (FR-602) | `sessionAndFinancialDataAreIsolated`, `oneUsersTransactionsAreNeverReturnedForAnotherUser` | Pass |
| Row level security on every table (NFR-12) | `everyAppTableHasRowLevelSecurityOn` on real PostgreSQL | Pass |
| Password guessing slowed (FR-605) | `CredentialRateLimiterTest` | Pass |
| Changes need a CSRF token; planning needs sign-in | `planningRequiresAuthenticationAndMutationsRequireCsrf` | Pass |
| Security headers and content security policy (NFR-13) | Full-stack smoke checks every header on four paths; `securityHeaders.test.js` | Pass |
| Errors leak nothing (no stack traces or SQL) | `anUnexpectedErrorIsAGenericFiveHundredThatLeaksNothing`, `aConstraintViolationIsA409ThatDoesNotQuoteTheDatabase` | Pass |
| No database password committed | `databaseSettingsHaveNoCommittedDefaults` | Pass |
| Statement PDFs never uploaded (NFR-14) | `sends the converted CSV, not the PDF` | Pass |

### 5.3 AI evaluation

From `AutoCategorizerEvaluationTest` in CI. Full method and discussion in [ai-feature.md](ai-feature.md#4-evaluation).

| Set | Accuracy | Precision (non-Other guesses) |
|---|---|---|
| Tuning set, 131 lines | 131 of 131 (100%), was 39.7% before | 122 of 122 (100%) |
| Holdout set of unseen merchants, 68 lines | 26 of 68 (38.2%), was 25.0% before | 19 of 19 (100%) |

Fail-safe behaviour is tested by `fallsBackToOtherWhenNothingMatches`, `fallsBackToOtherForBlankOrNullDescription`, `flagsALowConfidenceCategoryOnTheSavedTransaction` and `unseenMerchantsFallBackToOtherInsteadOfAWrongCategory`.

## 6. Acceptance testing

At least three people outside the team complete the main scenarios on the live app, each on their own device, while a team member watches without helping. Each tester uses a new account and the sample statement. Scripts, acceptance criteria and blank record sheets are in [acceptance-testing.md](acceptance-testing.md).

| Tester | Device | A1 Sign up | A2 Import | A3 Fix a category | A4 Monthly picture | A5 Budget | Problems seen | What we changed |
|---|---|---|---|---|---|---|---|---|
| Tester 1 | *to fill in* | | | | | | | |
| Tester 2 | *to fill in* | | | | | | | |
| Tester 3 | *to fill in* | | | | | | | |

## 7. Traceability matrix

Every requirement in [requirements.md](requirements.md) is linked to at least one passing automated test. Backend tests are named `Class.method`; frontend tests are named by file and test title. "Smoke" means the full-stack smoke job in `docker.yml`; "E2E" means the Playwright browser test.

### 7.1 Functional requirements

| Requirement | Verified by |
|---|---|
| FR-101, FR-102 | `CsvStatementParserTest.parsesAStandardThreeColumnCsv`, `handlesACommaInsideAQuotedDescription`; Smoke |
| FR-103 | `CsvStatementParserTest.skipsMalformedRowsWithoutFailingTheWholeImportAndCountsThem`, `aRowWithTooFewColumnsCountsAsSkipped` |
| FR-104 | `StatementImportServiceTest.reportsHowManyRowsFailedToParse`, `theSummaryCountsRedactedRowsAndSavedRowsSeparately` |
| FR-105 | `StatementControllerTest.anOversizedUploadGetsAClearTenMegabyteMessage` |
| FR-106 | `StatementImportServiceTest.skipsRowsThatAlreadyExistInsteadOfSavingDuplicates`, `aRowRepeatedInsideTheSameFileIsCountedAsADuplicate`; Smoke (re-import) |
| FR-107 | `CsvStatementParserTest.readsATabSeparatedFile`, `readsAnExcelWorkbookWithRealDateAndNumberCells`, `understandsUsStyleDates`, `understandsDollarSignsThousandsSeparatorsAndBracketedNegatives`, `interpretsDebitAndCreditColumnsAndSkipsAmbiguousRows` |
| FR-108 | `PdfStatement.test.jsx` (checking and credit card layouts, New Year), `PdfUpload.test.jsx` |
| FR-109 | `StatementControllerTest.exactlyTwelveFilesAreAccepted`, `thirteenFilesAreRejectedWithAClearMessageAndNothingIsImported`, `oneUnsupportedFileFailsAloneAndTheOthersStillImport`; `UploadStatement.test.jsx` |
| FR-110 | `StatementImportServiceTest.previewModeReturnsWhatWouldBeSavedWithoutActuallySavingIt`, `StatementControllerTest.aPreviewBatchAsksTheServiceNotToSave`; `UploadStatement.test.jsx` "previews every chosen file without saving" |
| FR-111 | `UndoImport.test.jsx` |
| FR-112 | `FlipSigns.test.jsx`, `FlipUpload.test.jsx` |
| FR-201, NFR-05 | Enforced by design (no credential field exists); `AccountIsolationIntegrationTest` shows the only stored secret is the app's own hashed password |
| FR-202, FR-203 | `RedactionUtilTest` (12 cases), `StatementImportServiceTest.redactsSensitiveNumbersBeforeSaving` |
| FR-204, NFR-03 | `StatementImportServiceTest.redactsSensitiveNumbersBeforeSaving`, `aTabSeparatedFileGoesThroughTheSameRedactionAndCategorization` |
| FR-205 | `StatementImportServiceTest.theSummaryCountsRedactedRowsAndSavedRowsSeparately` |
| FR-206 | `RedactionUtilTest.removesEmailAndFormattedPhoneFromOneDescription`, `removesDottedPhoneAndKeepsStoreNumber` |
| FR-301, FR-302 | `AutoCategorizerTest.matchesKnownMerchantKeywords`, `aKeywordMatchMeetsTheConfidenceThreshold`, `AutoCategorizerEvaluationTest.knownMerchantsAreCategorizedCorrectly` |
| FR-303, FR-304, NFR-11 | `AutoCategorizerTest.fallsBackToOtherWhenNothingMatches`, `fallsBackToOtherForBlankOrNullDescription`, `noMatchFallsBelowTheConfidenceThresholdAndIsFlaggedLowConfidence`; `StatementImportServiceTest.flagsALowConfidenceCategoryOnTheSavedTransaction` |
| FR-305 | `StatementImportServiceTest.redactsSensitiveNumbersBeforeSaving` (the saved and categorized text is the redacted text) |
| FR-306 | `TransactionControllerTest.updatingAnExistingTransactionSavesTheChanges`, `updatingATransactionClearsTheLowConfidenceFlag` |
| FR-307 | `CategoryRuleServiceTest` (8 cases), `CategoryRuleControllerTest` (5 cases), `StatementImportServiceTest.aSavedRuleBeatsTheBuiltInGuessAndIsNotFlaggedAsAGuess`; `MerchantRules.test.jsx` |
| FR-308 | `BulkCategory.test.jsx` |
| FR-401, FR-405, NFR-09 | `TransactionControllerTest.creatingAValidTransactionReturns200`, `missingRequiredFieldReturnsCleanValidationError`; `ManualEntry.test.jsx`; E2E |
| FR-402 | `TransactionControllerTest.listWithNoDateRangeReturnsEveryTransactionForUser`, `listWithDateRangeUsesTheRangeQuery` |
| FR-403 | `TransactionControllerTest.updatingAnExistingTransactionSavesTheChanges`, `updatingAMissingTransactionReturns404` |
| FR-404 | `TransactionDeleteControllerTest.deletingAnExistingTransactionReturns204AndRemovesIt`, `deletingAMissingTransactionReturns404AndDeletesNothing` |
| FR-406 | `SplitServiceTest` (14 cases), `TransactionControllerTest.splittingAReceiptReturnsTheNewLines`, `joiningASplitReceiptReturnsTheJoinedTransaction`; `SplitReceipt.test.jsx` |
| FR-407 | `ReceiptScan.test.jsx` (18 cases), `ScanEntryPoints.test.jsx` |
| FR-408 | `TransactionList.test.jsx`, `SortButtonFocus.test.jsx` |
| FR-501, FR-502, FR-503 | `DashboardServiceTest.calculatesNetSavingsAsIncomeMinusExpenses`, `mapsCategoryTotalsIntoTheResponse`, `reportForRangeComparesAgainstAnEqualLengthPrecedingWindow`; `TransactionRepositoryIntegrationTest.categoryBreakdownCountsExpensesOnly`; E2E |
| FR-504 | `DashboardServiceTest.trendsReturnsOneSummaryPerMonthOldestFirst`, `trendsNeverLooksBackMoreThanTwentyFourMonths`, `trendsAlwaysReturnsAtLeastOneMonth` |
| FR-505, FR-506 | `InsightsServiceTest` (9 cases), including `ignoresSmallSpendingChangesAsNotWorthMentioning` |
| FR-507 | `BudgetServiceTest` (7 cases), `BudgetControllerTest` (8 cases), `AccountIsolationIntegrationTest.copiesPreviousBudgetLimitsAcrossYearsWithoutOverwritingOrSharing`; `Budgets.test.jsx` |
| FR-508 | `FinancialPlanningControllerTest` (3 cases), `AccountIsolationIntegrationTest.planningRecordsPersistWithinOneAccountAndAreRemovedOnReset`; `financialPlanning.test.js`, `EmergencyFundPlanner.test.jsx`; E2E |
| FR-509 | `recurring.test.jsx` (13 cases), `SubscriptionRenewalCalendar.test.jsx` |
| FR-510 | `SpendingCalendar.test.jsx`, `calendarLevels.test.js` |
| FR-511 | `MonthBreakdown.test.jsx`, `TrendsRange.test.jsx` |
| FR-512 | `FinancialPlanning.test.jsx` "downloads the selected month's recorded subscriptions, budgets and current goals"; E2E |
| FR-513 | `DebtPayoffPlanner.test.jsx` |
| FR-514 | `FinancialPlanning.test.jsx` "shows yesterday's spending and the budget left as tiles"; E2E |
| FR-515 | `SampleData.test.jsx` |
| FR-601 | `AccountIsolationIntegrationTest.sessionAndFinancialDataAreIsolated`; `AccountGate.test.jsx`; Smoke; E2E |
| FR-602 | `AccountIsolationIntegrationTest.sessionAndFinancialDataAreIsolated`, `TransactionRepositoryIntegrationTest.oneUsersTransactionsAreNeverReturnedForAnotherUser`, `SplitServiceTest.anotherUsersTransactionIsReportedAsNotFound` |
| FR-603 | `PasswordRecoveryTest` (9 cases), `RecoveryCodesTest`, `AccountIsolationIntegrationTest.aForgottenPasswordIsRecoveredWithTheSavedCodeOnlyOnce`; `PasswordRecovery.test.jsx` |
| FR-604 | `EmailVerificationIntegrationTest`, `EmailVerificationTokenTest`; `EmailVerification.test.jsx` |
| FR-605 | `CredentialRateLimiterTest` (3 cases) |
| FR-606 | `AccountDeletionTest.theRightPasswordRemovesTheDataAndTheAccount`, `aWrongPasswordChangesNothing`; `YourData.test.jsx` |
| FR-607 | `YourData.test.jsx` "downloads everything without internal ids of rules", "downloads a spreadsheet" |
| FR-608 | `DataResetControllerTest` (5 cases), `DataResetServiceTest` (5 cases), `DataResetRepositoryIntegrationTest`; `ResetData.test.jsx` |
| FR-609 | `YourData.test.jsx` (`useIdleSignOut` cases) |

### 7.2 Non-functional requirements

| Requirement | Verified by |
|---|---|
| NFR-01 | `PerformanceTest.reportsForAUserWithFiveThousandTransactionsFinishInUnderTwoAndAHalfSeconds` |
| NFR-02 | `PerformanceTest.importOfOneThousandRowsFinishesInUnderFiveSeconds`, `importingTheSameThousandRowsAgainIsAlsoFastAndSavesNothing` |
| NFR-03 | See FR-204 |
| NFR-04 | `GlobalExceptionHandlerTest.anUnexpectedErrorIsAGenericFiveHundredThatLeaksNothing`; redaction runs before any logging in `StatementImportService` |
| NFR-05 | See FR-201 |
| NFR-06 | `StatementControllerTest.anOversizedUploadGetsAClearTenMegabyteMessage` |
| NFR-07 | `TransactionRepositoryIntegrationTest.savedTransactionsComeBackWithTheirAmountsIntact`; manual check M-14 |
| NFR-08 | `CsvStatementParserTest.skipsMalformedRowsWithoutFailingTheWholeImportAndCountsThem` |
| NFR-09 | See FR-405 |
| NFR-10 | `TransactionList.test.jsx` "marks income and expense amounts differently"; manual checks M-07 and M-11 |
| NFR-11 | See FR-303 |
| NFR-12 | `AccountIsolationIntegrationTest.everyAppTableHasRowLevelSecurityOn` |
| NFR-13 | `securityHeaders.test.js`; Smoke (header check) |
| NFR-14 | `PdfUpload.test.jsx` "sends the converted CSV, not the PDF"; `ReceiptScan.test.jsx` |
| NFR-15 | `api.test.js` timeout cases |
| NFR-16 | `App.test.jsx` "offers all five views by name", `SortButtonFocus.test.jsx`; manual check M-15 |
| NFR-17 | The JaCoCo and Vitest coverage gates in CI |
| NFR-18 | `AutoCategorizerEvaluationTest.unseenMerchantsFallBackToOtherInsteadOfAWrongCategory` |

## 8. Known gaps

1. Visual styling (NFR-10) and keyboard use (NFR-16) are only partly automated; the rest is checked by hand.
2. PDF import is tested on made-up layouts in the style of Wells Fargo statements and on a team member's real statements, not on every bank.
3. Receipt reading is tested on recognized text, not on real photos, because recognition quality depends on the camera.
4. The evaluation sets for the categorizer are small and written by the team (see [ai-feature.md](ai-feature.md#5-known-limitations)).
