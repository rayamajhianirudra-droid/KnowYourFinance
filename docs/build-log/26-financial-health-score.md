# 26. Financial health score

## What changed

A new "Financial Health" tab shows a single 0-100 score summarising how the person's money is doing, built only from their own figures. It is labelled clearly as an educational estimate, not a credit score, and it uses no outside data and shares nothing.

The score is deliberately transparent: it is the weighted average of a few factors, each shown with its own 0-100 bar, the reason behind it, and a suggestion when it is low:

- **Savings rate** - how much of income is kept, on an average month.
- **Positive months** - how many recent months ended with income covering spending.
- **Spending stability** - how steady spending is from month to month.
- **Budget adherence** - how many of this month's budgets are being kept (only shown when budgets are set).

The numbers come from the existing trends and budgets endpoints, so there is no new backend code and no database change. With fewer than two months of activity the tab says so plainly rather than showing a misleading number.

## How it was checked

The scoring is a pure function and is unit tested: too little history is reported as such, empty months are ignored when counting history, steady saving scores well above overspending, the budget factor appears only when budgets are given, weak factors carry suggestions, and every factor stays within 0-100. A component test renders the tab against stubbed data and checks the score, the "not a credit score" disclaimer, the factor breakdown, and the not-enough-history message. The full frontend suite (231 tests) passes and the app builds.

## Limits

The score is an estimate for reflection, not advice. The weights and thresholds are fixed in code and chosen to be reasonable rather than authoritative, and it looks at the last six months of activity. It is intentionally not a credit score and does not predict lending decisions.
