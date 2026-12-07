# KnowYourFinance: User Guide

KnowYourFinance (KYF) shows you what you earn, spend and save, without ever asking for your bank login. You download the statement your bank already gives you, upload it, and KYF does the rest.

The app has five pages, listed in the menu: **Dashboard**, **Upload Statements**, **Add Transaction**, **Transactions** and **Budgets**. The top bar has your name badge, **Your data**, the light and dark theme switch, and **Sign out**.

## 1. Create an account

1. Open the app and choose **Create an account**.
2. Enter your email and a password of at least 12 characters.
3. KYF shows a **recovery code**. Write it down or download it. It is the only way back in if you forget your password, and it is shown only once. Tick **I have saved my recovery code** and continue.
4. Check your email for a verification link. Until you open it, a reminder sits at the top of the app, but everything still works.

To sign in later, choose **Sign in** and use the same email and password. If you leave the app idle for a while, it signs you out to protect shared computers.

**Forgot your password?** On the sign-in screen choose **Forgot password?**, enter your email and recovery code, pick a new password and choose **Reset password**. You get a new recovery code; save it, because the old one no longer works.

## 2. Try it with sample data

New accounts with no transactions see **Try with sample data** on the Dashboard. It fills your account with three months of made-up transactions so you can explore every feature. Remove it later with **Delete all my data** (see section 9).

## 3. Get your statement from your bank

Sign in to your bank's website and look for **Download transactions**, **Export** or **Statements**. Choose CSV or Excel if offered; a PDF statement also works. On the Upload page, **Not sure how to get your statement? Show me how** lists the steps for several banks and has a sample file you can download.

KYF accepts **CSV, TSV, TXT, Excel (.xlsx) and PDF** files, up to 12 files and 10 MB per file at once.

## 4. Import a statement

1. Open **Upload Statements**.
2. Drag your files onto the box, or click it to choose them. You can pick up to 12, for example a year of monthly statements.
3. KYF reads them and shows **Review before saving**: how many transactions it found in each file, the date range, total income and expenses, and how many account numbers it hid. **Nothing is saved yet.**
4. Check the numbers, then choose **Confirm & save**.

Good to know:

- **Account numbers are hidden.** Any long number, email address or phone number in a description is replaced with `[REDACTED]` before anything is saved.
- **PDFs never leave your device.** KYF reads a PDF inside your browser and sends only the transaction lines. Scanned (photo) PDFs cannot be read; download the statement from your bank's website instead.
- **Uploading the same file twice is safe.** KYF recognizes it and adds nothing.
- **Everything looks like income?** Some credit card files list purchases as positive numbers. If almost everything is read as income, KYF offers **Swap income and expenses**. Your original file is not changed.
- **Made a mistake?** After saving, **Undo last import** removes exactly the transactions from that import.

## 5. Add cash spending by hand

Open **Add Transaction**, enter the date, a description, the amount, whether it is income or an expense, and optionally a category, then save. If something required is missing, the form tells you which field.

To split a receipt photo, use **Scan receipt** on the Dashboard or the Add Transaction page. The photo is read on your device and is never uploaded.

## 6. Review and fix your transactions

Open **Transactions** to see everything, newest first. You can search, filter by date, category or type, sort by any column, and export what you see to CSV.

**Fix a category.** KYF picks a category for each imported transaction. When it is not sure, it uses **Other** and shows an **auto-guessed** badge. Pick the right category from the row's menu and the badge goes away.

**Teach it a merchant.** When you fix a category, KYF can remember the merchant (for example, "kwik trip is Transportation"). The rule fixes matching past transactions and every future import. Your rules are listed at the bottom of the Transactions page, where you can remove them.

**Change many at once.** Tick several rows, pick a category and choose **Move selected**.

**Split a purchase.** One Walmart charge can be part groceries and part electronics. Choose **Split into several categories** on the row, enter the parts (they must add up to the total), and save. The join button puts the lines back into one transaction.

**Edit or delete.** Use the row's edit and delete buttons. Delete asks you to confirm.

## 7. Read your Dashboard

The Dashboard opens on the current month, or on your latest month with transactions if this month has none yet. Change the period with the buttons at the top: this month, last month, a chosen month, or a custom date range.

- **Totals:** income, expenses, net savings and savings rate, each compared with the period before.
- **Income vs. expenses** and **Financial trend** charts for up to 12 months. **Click any month** to see exactly which transactions make up its totals, grouped by category. Choose **All months**, or Shift-click a second month, or drag the **From** and **To** sliders, to see several months together.
- **Spending by category:** a donut chart, next to your most recent transactions.
- **Spending calendar:** each day is green when you spent at or under your daily average, yellow when above it, and red on an extreme day. Pick a day to see what you bought.
- **This week at a glance:** what you spent yesterday, budget left this month, bills due in the next 7 days, and anything unusual.
- **Recurring bills:** charges KYF found repeating each month, with the next expected date. Mark each subscription as essential, unnecessary or cancelled; cancelled ones drop out of the monthly total.
- **Highlights and What changed this month:** short plain-English notes about what changed.
- **Savings goals** and the **Debt payoff planner** are at the bottom.

Transfers between your own accounts, such as paying your credit card from checking, are left out of income and expenses so nothing is counted twice.

## 8. Set budgets and goals

Open **Budgets**, choose a month, and set a limit for any spending category. Each category shows what you spent against the limit: on track, at the limit, or over. **Copy last month's limits** fills in categories that have no limit yet.

On the Dashboard, **Add savings goal** takes a name, a target, what you have saved so far and a deadline. KYF tells you how much to save each month to make it.

## 9. Your data and privacy

Open **Your data** in the top bar to:

- See what KYF stores about you and where.
- **Download all my data** as a JSON file, or **Download transactions as a spreadsheet**.
- **Change password** or **Make a new recovery code**.
- **Delete my account** and all of its data for good (asks for your password).

To erase your transactions and budgets but keep your account, open your name badge and choose **Delete all my data**, then type `DELETE` to confirm.

KYF never asks for your bank login, never keeps your statement files, and hides account numbers before saving anything.
