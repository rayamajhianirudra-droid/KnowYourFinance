# KnowYourFinance: Acceptance Testing Kit

Use this kit with at least three people **outside the team**, on the **live app**, each on their own phone or laptop. Record the results in the table in [testing.md, section 6](testing.md#6-acceptance-testing) and in the final report.

## 1. How to run a session (about 15 minutes per person)

1. Pick testers who are not in COMP 425 Team Ledger Four. Classmates from other teams, friends or family are fine.
2. Before you start, say: *"We are testing the app, not you. Please think out loud. I can't help you during the tasks, but there are no wrong answers."*
3. Give them the live address and the test file, `docs/acceptance/acceptance-statement.csv` (email or AirDrop it). Use this file, not the app's own sample, because tasks A3 and A4 depend on it.
4. Read each task aloud, one at a time. Do not point or explain. If they are stuck for 2 minutes, mark the task **Failed** and move on.
5. Write down every place they hesitate, misread or say something surprising, in their words.
6. At the end, ask the three closing questions.
7. Never use real bank data in a test session.

Success levels:

- **Pass:** finished on their own, and the result matches the acceptance criteria.
- **Pass with help:** finished only after a hint. Counts as a problem to fix.
- **Fail:** could not finish, or the result is wrong.

## 2. Tasks and acceptance criteria

The test file has 16 November 2026 transactions: two paychecks of $820, a rent payment, an account number inside one description, and two merchants the app does not know (Topgolf and Dave & Busters).

| ID | Task read to the tester | Acceptance criteria (based on) |
|---|---|---|
| A1 | "Create an account with any email and a password, and get to the Dashboard." | Account created; recovery code shown and acknowledged; Dashboard opens. (FR-601, FR-603) |
| A2 | "Import the statement file I gave you." | Preview appears before saving; 16 transactions found; after confirming, they appear on the Transactions page; the parking line shows `[REDACTED]` instead of the account number. (FR-101 to FR-110, FR-203, US-1) |
| A3 | "Two transactions were not sorted into a category. Find them and put them in Entertainment." | Tester finds the auto-guessed Topgolf and Dave & Busters rows and changes both to Entertainment; the badge disappears. Bonus: they save a merchant rule. (FR-303, FR-306, FR-307, US-2) |
| A4 | "How much did you spend on dining in November, and what were those purchases?" | Answer is **$33.50**, and the tester names Starbucks, Chipotle and Culver's, for example by clicking November on the chart or using the category breakdown. (FR-502, FR-503, FR-511, US-4) |
| A5 | "Set a November budget of $50 for Dining. Are you on track?" | Budget saved; Dining shows $33.50 of $50 and on track. (FR-507) |
| A6 | "Add a $4 coffee you paid for in cash today." | Transaction saved and visible in the list. (FR-401, US-3) |

Useful checks for the observer:

- November totals after A2: income **$1,640.00**, expenses **$1,023.01**, net savings **$616.99**.
- The Dining total stays $33.50 after A3.

## 3. Closing questions

1. "What was the most confusing moment?"
2. "Would you use this instead of linking your bank? Why or why not?"
3. "On a scale of 1 to 5, how easy was it overall?"

## 4. Record sheet (copy once per tester)

**Tester:** first name or initials only  **Relationship:** (classmate, friend, family)  **Device and browser:**  **Date:**  **Observer:**

| Task | Result (Pass / Pass with help / Fail) | Time | Problems seen, in the tester's words |
|---|---|---|---|
| A1 | | | |
| A2 | | | |
| A3 | | | |
| A4 | | | |
| A5 | | | |
| A6 | | | |

Closing answers:

1.
2.
3. Ease score:

**What we changed afterwards** (link the pull request):

## 5. After all three sessions

1. List every problem that appeared for two or more testers. Those are the ones to fix first.
2. Fix what you can, linking each fix to its pull request, and note anything you chose not to fix and why.
3. Fill in the summary table in [testing.md](testing.md#6-acceptance-testing) and section 4 of the final report.
4. Delete the test accounts afterwards (Your data, then Delete my account), or leave them if you want them for the demo.
