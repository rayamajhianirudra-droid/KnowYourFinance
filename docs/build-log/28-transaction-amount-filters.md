# 28. Transaction amount filters

## What changed

The Transactions page can now be filtered by amount as well as by date, category, type and description. Two new fields, "Min amount" and "Max amount", sit alongside the other filters and narrow the list to transactions of that size. All the filters combine, and because the CSV export already exports exactly the rows on screen, an amount filter applies to the export too.

Amounts are stored as a positive size with a separate income/expense type, so one pair of bounds covers both - "between 20 and 50" catches a 30 expense and 30 of income alike. If the minimum is set above the maximum the fields are flagged, a short message explains it, and Export CSV is disabled until it is fixed - exactly the way the date range already behaves.

## How it was checked

Frontend tests cover filtering by a minimum (small amounts drop off the list and the export follows the filter), filtering by a maximum, and the minimum-above-maximum case (the alert shows and export is disabled). The full frontend suite (276 tests) passes and the app builds. The filtering happens in the browser over the already-loaded list, the same as the existing date, category and search filters, so there is no new backend code.

## Limits

The bounds apply to the transaction's own amount; there is no separate handling of signed values, because the stored amounts are magnitudes. Filtering is over the transactions already loaded into the page.
