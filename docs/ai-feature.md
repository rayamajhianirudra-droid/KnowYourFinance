# KnowYourFinance: AI Feature

**Feature:** automatic transaction categorization with confidence scoring and a safe fallback
**Requirements:** FR-301 to FR-308, NFR-11, NFR-18 (see [requirements.md](requirements.md#23-ai-pipeline-automatic-categorization))
**Code:** `backend/src/main/java/com/kyf/knowyourfinance/service/AutoCategorizer.java`, `CategoryRuleService.java`, `StatementImportService.java`

## 1. What it does

Every row imported from a bank statement gets one of 14 categories (Groceries, Dining, Rent or Mortgage, Utilities, Subscriptions, Transportation, Shopping, Entertainment, Healthcare, Education, Travel, Income, Transfer, Other). The user never has to tag rows by hand, and every chart, budget and insight in the app is built on these categories.

The pipeline for one row:

```mermaid
%% file: 10-ai-pipeline.mmd
flowchart TD
    A[Parsed statement row] --> B[Redact account numbers, emails and phone numbers]
    B --> C{Does one of the user's own merchant rules match?}
    C -- yes --> R[Use the rule's category, confident]
    C -- no --> D[Score the redacted text against the built-in keyword list]
    D --> E{Confidence at least 0.70?}
    E -- yes --> F[Use the matched category]
    E -- no --> G[Use Other and set the low-confidence flag]
    R --> H[Duplicate check, then save]
    F --> H
    G --> H
    H --> I[User sees the row; guesses carry an auto-guessed badge]
    I --> J{Category wrong?}
    J -- yes --> K[User changes it, optionally saving a rule for that merchant]
    K --> C
```

## 2. Model or service used

KYF does not call an external AI service or a large language model. The categorizer is a **rule-based classifier with a confidence score**, written by the team and running inside the backend:

1. **The user's own rules first.** A rule says "descriptions containing *kwik trip* are Transportation". Rules come from the user's corrections (FR-307). The longest matching rule wins.
2. **A built-in keyword list.** 189 merchant names and phrases, each tied to a category. A keyword counts only where it starts a word, so "rent" matches "RENT PAYMENT" but not "CURRENT". More specific names are checked first ("uber eats" is Dining before "uber" is a ride).
3. **Confidence.** A keyword match scores 0.85, above the 0.70 threshold (FR-302). No match scores 0.0, so the row falls back to Other and is flagged (FR-303).

We chose rules over a trained model or a hosted AI service for three reasons:

- **Privacy.** Transaction text never leaves our server. A hosted model would mean sending every user's spending to another company, which goes against the product's main promise.
- **Predictability.** A user can see why a row got its category and fix it permanently with a rule.
- **No training data.** We had no large labeled set of real transactions, and collecting one would mean collecting people's private data.

The class is written as a seam: `categorizeWithConfidence()` returns a category and a score, so a trained model can replace the keyword list later without changing anything else (see [Future work](#7-future-work)).

A second, smaller piece of machine learning is the **receipt reader** (FR-407). It uses Tesseract.js, an open-source text recognition engine with an LSTM neural network, running entirely in the user's browser. The photo is never uploaded. Its output only pre-fills a form that the user checks before saving.

## 3. How failure is handled

The categorizer is built so that every way it can go wrong ends in a visible, fixable state, never in a lost row or a silent wrong answer:

| Failure | What happens | Requirement |
|---|---|---|
| The description matches no keyword | Category Other, low-confidence flag, an "auto-guessed" badge in the transaction list | FR-303, NFR-11 |
| The description is empty or unreadable | Same fallback; the row is still imported | FR-304 |
| The guess is wrong | The user changes the category in one click; the badge clears | FR-306 |
| The same merchant keeps being wrong | The user saves a rule; it fixes matching past rows and all future imports, and beats the built-in list | FR-307 |
| Sensitive numbers in the text | Removed before the categorizer ever sees the text | FR-305 |
| Slow or unavailable AI | Not possible: the categorizer runs in the same process, with no network call, adding no delay to an import | NFR-11 |

Because the categorizer has no outside dependency, it works the same on the live cloud app as on a laptop, and it cannot be taken down by another company's outage.

## 4. Evaluation

### 4.1 Method

`AutoCategorizerEvaluationTest` runs on every build. It scores the categorizer on two labeled sets of **made-up** bank lines in the formats real banks use (no real user data is used):

- **Tuning set** (`backend/src/test/resources/categorizer-eval.csv`, 131 lines). Written first, then used to choose keywords. This shows how well known merchants are handled, but it is optimistic by design.
- **Holdout set** (`categorizer-holdout.csv`, 68 lines). Written after the keyword list was frozen and never used to change it. Most of its merchants are not in the list, so it shows how the categorizer behaves on merchants it has never seen.

Two measures:

- **Accuracy:** the share of lines given the right category.
- **Precision:** of the lines given a real category (anything but Other), the share that were right. This matters most, because a wrong category quietly misleads, while Other is flagged and invites a fix.

### 4.2 Results

Measured in CI on the final code. "Before" is the keyword list used from Milestone 2 to Milestone 5; "after" is the final list.

| Set | Accuracy before | Accuracy after | Precision after |
|---|---|---|---|
| Tuning set (131 lines) | 52 of 131 (39.7%) | 131 of 131 (100%) | 122 of 122 (100%) |
| Holdout set, unseen merchants (68 lines) | 17 of 68 (25.0%) | 26 of 68 (38.2%) | 19 of 19 (100%) |

What this means:

- On merchants it knows, the categorizer is reliable.
- On merchants it has never seen, it gets about 4 in 10 right and leaves the rest as Other. Every one of those misses fell back to Other; none was given a wrong category. Precision stayed at 100%, which meets NFR-18.
- The build fails if tuning accuracy drops under 95%, holdout accuracy under 35%, or holdout precision under 95%, so a later change cannot quietly make it worse.

A team member also imported a year of real Wells Fargo statements during testing. Before the final keyword list, about two thirds of those rows landed in Other, mostly Zelle transfers, ATM withdrawals and local merchants. That finding is what led to the wider keyword list.

### 4.3 Speed

Categorization is part of the import measured by `PerformanceTest`: 1,000 rows are parsed, redacted, categorized, checked for duplicates and saved in about 0.3 s, well inside the 5 s limit of NFR-02. See [testing.md](testing.md#4-non-functional-test-results).

## 5. Known limitations

1. **Coverage of unknown merchants is low.** A merchant that is not in the list, or not yet in a user rule, becomes Other. On unseen merchants that is about 6 in 10.
2. **A statement line says nothing about what was bought.** "WALMART $300" is Groceries whether it was food or a TV. The split feature (FR-406) is the fix.
3. **Person-to-person payments stay Other on purpose.** Zelle, Venmo, Cash App, ATM withdrawals and checks say nothing about what the money was for, so the app does not guess.
4. **The keyword list is US-centric and English-only.** It knows national chains and some Midwest ones better than small local businesses.
5. **First match wins.** A description containing two known names takes the first one in the list order.
6. **The evaluation sets are small and written by the team.** The holdout set reduces, but does not remove, the risk that the results look better than real-world use.

## 6. Ethical considerations

**Bias.** The keyword list favors large chains. A person who mostly shops at small, local or immigrant-owned businesses, or whose bank lines are in another language, will see more rows in Other and must do more correcting. They get a less complete picture for the same effort. We reduced this by making corrections cheap (one click, remembered as a rule) and by never forcing a guess. We did not measure the effect on specific groups, and a larger, more diverse evaluation set is future work.

**Privacy.** Categories can reveal sensitive facts: healthcare visits, religious donations, debt, gambling. KYF never sends transaction text to an outside AI service, runs the categorizer only on already-redacted text (FR-305), never uses one person's data to categorize another's, and lets the person delete everything at any time (FR-606). The receipt reader runs in the browser so photos are never uploaded.

**When it is wrong.** A wrong category can make a budget look on track when it is not, or hide a growing expense. The app makes guesses visible (the auto-guessed badge), keeps precision high by preferring Other over a doubtful guess, puts the user in charge of every category, and lets a single correction fix the same merchant everywhere. KYF gives information, not financial advice, and does not make decisions on the user's behalf.

**Transparency.** The categorizer's rules are plain text in the source code, and the user can always see and delete their own rules on the Transactions page.

## 7. Future work

1. Learn from users' corrections: suggest a rule when the same merchant is corrected twice.
2. Train a small text classifier that runs on our own server, using only data users explicitly agree to share, with the keyword list as a fallback.
3. Grow the evaluation set with more varied and non-English merchant names, and report precision per category.
