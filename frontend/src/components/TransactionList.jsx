import PageHero from "./PageHero";
import { useEffect, useMemo, useState } from "react";
import { listTransactions, updateTransaction, deleteTransaction, joinSplit, listRules, saveRule, deleteRule } from "../api";
import { formatCurrency, categoryLabel, CATEGORIES } from "../utils/format";
import { downloadTransactionsCsv } from "../utils/csvExport";
import { SearchIcon, ArrowUpIcon, ArrowDownIcon, EditIcon, TrashIcon, CheckCircleIcon, XIcon, SplitIcon, JoinIcon } from "./Icons";
import SplitDialog from "./SplitDialog";
import MerchantRules from "./MerchantRules";
import RuleOffer from "./RuleOffer";
import ReceiptScanner from "./ReceiptScanner";
import { countOthers, isMixedStore, suggestPattern } from "../utils/merchant";
import EmptyState from "./EmptyState";

const TYPE_FILTERS = [
  { id: "ALL", label: "All" },
  { id: "INCOME", label: "Income" },
  { id: "EXPENSE", label: "Expense" },
];

/**
 * Every transaction on file for the user - the "receipts" view behind
 * the dashboard's summary numbers. Also where a user fixes a
 * transaction AutoCategorizer guessed wrong: the category cell is an
 * editable dropdown rather than a label, since that's the single most
 * common correction (an unusual merchant name landing in OTHER, or a
 * keyword match that doesn't fit).
 */
function TransactionList({ refreshKey, onUploadClick, onAddClick }) {
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [savingId, setSavingId] = useState(null);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [sortBy, setSortBy] = useState("date");
  const [sortDir, setSortDir] = useState("desc");

  // Full-row editing (FR-403: date, description, amount, category) -
  // editingId tracks which row is in edit mode, editDraft holds its
  // in-progress field values, and editErrors holds any field-level
  // validation messages the backend sent back on a failed save.
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState(null);
  const [editErrors, setEditErrors] = useState({});
  const [editSaving, setEditSaving] = useState(false);

  // Delete (FR-404) is a two-step confirm inline in the row, rather
  // than a native confirm() dialog, so it matches the rest of the
  // design system instead of popping a browser-chrome alert.
  const [deletingId, setDeletingId] = useState(null);
  const [deleteBusyId, setDeleteBusyId] = useState(null);

  // Splitting one receipt into several category lines. splitting holds
  // the transaction whose dialog is open; joiningId the group being merged.
  const [splitting, setSplitting] = useState(null);
  const [joiningId, setJoiningId] = useState(null);

  // Merchant rules: after a category is changed by hand the app offers to
  // remember it. offer holds the suggestion, rules the saved list.
  const [rules, setRules] = useState([]);
  const [offer, setOffer] = useState(null);
  const [offerBusy, setOfferBusy] = useState(false);
  const [offerError, setOfferError] = useState(null);
  const [ruleBusyId, setRuleBusyId] = useState(null);
  const [notice, setNotice] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [selected, setSelected] = useState([]);
  const [bulkCategory, setBulkCategory] = useState("GROCERIES");
  const [bulkBusy, setBulkBusy] = useState(false);

  useEffect(() => {
    setLoading(true);
    listTransactions()
      .then(setTransactions)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [refreshKey]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve(listRules())
      .then((data) => {
        if (!cancelled && Array.isArray(data)) setRules(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  function maybeOfferRule(updated) {
    if (updated.splitGroup) return;
    const pattern = suggestPattern(updated.description);
    if (!pattern) return;
    const known = rules.find((r) => r.pattern === pattern && r.category === updated.category);
    if (known) return;
    setOfferError(null);
    setNotice(null);
    setOffer({ pattern, category: updated.category, sourceId: updated.id });
  }

  async function acceptOffer(applyToExisting) {
    setOfferBusy(true);
    setOfferError(null);
    try {
      const result = await saveRule({
        pattern: offer.pattern,
        category: offer.category,
        applyToExisting,
      });
      setRules((prev) => {
        const rest = prev.filter((r) => r.id !== result.rule.id && r.pattern !== result.rule.pattern);
        return [...rest, result.rule].sort((a, b) => a.pattern.localeCompare(b.pattern));
      });
      if (result.updated > 0) {
        const fresh = await listTransactions();
        setTransactions(fresh);
      }
      setNotice(
        result.updated > 0
          ? `Remembered. ${result.updated} other transaction${result.updated === 1 ? "" : "s"} moved to ${categoryLabel(offer.category)}.`
          : "Remembered. Future uploads will use it."
      );
      setOffer(null);
    } catch (err) {
      setOfferError(err.message);
    } finally {
      setOfferBusy(false);
    }
  }

  async function removeRule(rule) {
    setRuleBusyId(rule.id);
    try {
      await deleteRule(rule.id);
      setRules((prev) => prev.filter((r) => r.id !== rule.id));
    } catch (err) {
      setError(err.message);
    } finally {
      setRuleBusyId(null);
    }
  }

  async function handleCategoryChange(transaction, newCategory) {
    setSavingId(transaction.id);
    try {
      const updated = await updateTransaction(transaction.id, {
        ...transaction,
        category: newCategory,
      });
      setTransactions((prev) =>
        prev.map((t) => (t.id === updated.id ? updated : t))
      );
      maybeOfferRule(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingId(null);
    }
  }

  function toggleSelected(id) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function applyBulkCategory() {
    const chosen = transactions.filter((t) => selected.includes(t.id) && t.category !== bulkCategory);
    setBulkBusy(true);
    setNotice(null);
    const results = await Promise.allSettled(
      chosen.map((t) => updateTransaction(t.id, { ...t, category: bulkCategory }))
    );
    const updatedRows = results.filter((r) => r.status === "fulfilled").map((r) => r.value);
    if (updatedRows.length > 0) {
      setTransactions((prev) => prev.map((t) => updatedRows.find((u) => u.id === t.id) ?? t));
    }
    const failed = results.length - updatedRows.length;
    setNotice(
      failed === 0
        ? `Moved ${updatedRows.length} transaction${updatedRows.length === 1 ? "" : "s"} to ${categoryLabel(bulkCategory)}.`
        : `Moved ${updatedRows.length}, but ${failed} could not be changed. Try those again.`
    );
    setSelected([]);
    setBulkBusy(false);
  }

  function startEdit(t) {
    setDeletingId(null);
    setEditingId(t.id);
    setEditErrors({});
    setEditDraft({
      date: t.date,
      description: t.description,
      amount: String(t.amount),
      category: t.category ?? "OTHER",
    });
  }

  function cancelEdit() {
    setEditingId(null);
    setEditDraft(null);
    setEditErrors({});
  }

  async function saveEdit(t) {
    setEditSaving(true);
    setEditErrors({});
    try {
      const updated = await updateTransaction(t.id, {
        ...t,
        date: editDraft.date,
        description: editDraft.description,
        amount: editDraft.amount,
        category: editDraft.category,
      });
      setTransactions((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
      cancelEdit();
    } catch (err) {
      setEditErrors(err.fieldErrors || {});
      if (!err.fieldErrors) setError(err.message);
    } finally {
      setEditSaving(false);
    }
  }

  async function confirmDelete(id) {
    setDeleteBusyId(id);
    try {
      await deleteTransaction(id);
      setTransactions((prev) => prev.filter((row) => row.id !== id));
      setDeletingId(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleteBusyId(null);
    }
  }

  function handleSplitDone(originalId, created) {
    setTransactions((prev) => [
      ...prev.filter((row) => row.id !== originalId && !created.some((c) => c.id === row.id)),
      ...created,
    ]);
    setSplitting(null);
  }

  async function handleJoin(t) {
    setJoiningId(t.id);
    try {
      const joined = await joinSplit(t.id);
      setTransactions((prev) =>
        prev
          .filter((row) => row.id === joined.id || row.splitGroup !== t.splitGroup)
          .map((row) => (row.id === joined.id ? joined : row))
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setJoiningId(null);
    }
  }

  async function handleReceiptSaved(message) {
    setScanning(false);
    setNotice(message);
    try {
      setTransactions(await listTransactions());
    } catch (err) {
      setError(err.message);
    }
  }

  function toggleSort(field) {
    if (sortBy === field) {
      setSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortDir("desc");
    }
  }

  const invalidDateRange = Boolean(startDate && endDate && startDate > endDate);
  const invalidAmountRange = Boolean(minAmount !== "" && maxAmount !== "" && Number(minAmount) > Number(maxAmount));

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    let rows = transactions.filter((t) => {
      if (term && !t.description?.toLowerCase().includes(term)) return false;
      if (categoryFilter !== "ALL" && (t.category ?? "OTHER") !== categoryFilter) return false;
      if (typeFilter !== "ALL" && t.type !== typeFilter) return false;
      if (startDate && t.date < startDate) return false;
      if (endDate && t.date > endDate) return false;
      // Amount filters work on the transaction's size; amounts are stored as a
      // positive magnitude, so the same bounds cover income and expenses.
      if (minAmount !== "" && Number(t.amount) < Number(minAmount)) return false;
      if (maxAmount !== "" && Number(t.amount) > Number(maxAmount)) return false;
      return true;
    });

    rows = rows.sort((a, b) => {
      let diff;
      if (sortBy === "amount") {
        diff = Number(a.amount) - Number(b.amount);
      } else {
        diff = new Date(a.date) - new Date(b.date);
      }
      return sortDir === "asc" ? diff : -diff;
    });

    return rows;
  }, [transactions, search, categoryFilter, typeFilter, startDate, endDate, minAmount, maxAmount, sortBy, sortDir]);

  function clearFilters() {
    setSearch("");
    setCategoryFilter("ALL");
    setTypeFilter("ALL");
    setStartDate("");
    setEndDate("");
    setMinAmount("");
    setMaxAmount("");
  }

  function exportTransactions() {
    if (loading || invalidDateRange || invalidAmountRange || filtered.length === 0) return;
    downloadTransactionsCsv(filtered);
  }


  const hasActiveFilters =
    search || categoryFilter !== "ALL" || typeFilter !== "ALL" || startDate || endDate || minAmount || maxAmount;

  // A plain function, not a component: a component declared here is a new type on every render,
  // so React rebuilt the button each time and keyboard focus fell off it after sorting.
  function sortButton(field, label) {
    const active = sortBy === field;
    return (
      <button
        type="button"
        className={`sort-btn${active ? " sort-btn--active" : ""}`}
        onClick={() => toggleSort(field)}
        aria-label={`Sort by ${label}, ${!active ? "not sorted" : sortDir === "asc" ? "currently ascending" : "currently descending"}`}
      >
        {label}
        {active && (
          sortDir === "asc"
            ? <ArrowUpIcon width={13} height={13} aria-hidden="true" />
            : <ArrowDownIcon width={13} height={13} aria-hidden="true" />
        )}
      </button>
    );
  }

  return (
    <div className="page">
      <PageHero
        title="Transactions"
        subtitle="Every transaction on file. Fix a category from its dropdown, edit a row with the pencil, or remove one entirely. Every change updates your dashboard immediately."
      />

      <div className="panel filter-bar">
        <label className="search-field">
          <SearchIcon width={16} height={16} aria-hidden="true" />
          <input
            type="text"
            placeholder="Search description"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search by description"
          />
        </label>

        <label className="filter-field">
          <span className="filter-field__label">Category</span>
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="ALL">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{categoryLabel(c)}</option>
            ))}
          </select>
        </label>

        <div className="filter-field">
          <span className="filter-field__label">Type</span>
          <div className="segmented" role="group" aria-label="Filter by type">
            {TYPE_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`segmented__btn${typeFilter === f.id ? " segmented__btn--active" : ""}`}
                onClick={() => setTypeFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <label className="filter-field">
          <span className="filter-field__label">From</span>
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} aria-invalid={invalidDateRange} aria-describedby={invalidDateRange ? "transaction-date-error" : undefined} />
        </label>
        <label className="filter-field">
          <span className="filter-field__label">To</span>
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} aria-invalid={invalidDateRange} aria-describedby={invalidDateRange ? "transaction-date-error" : undefined} />
        </label>

        <label className="filter-field">
          <span className="filter-field__label">Min amount</span>
          <input type="number" min="0" step="0.01" inputMode="decimal" value={minAmount}
            onChange={(e) => setMinAmount(e.target.value)} aria-invalid={invalidAmountRange}
            aria-describedby={invalidAmountRange ? "transaction-amount-error" : undefined} />
        </label>
        <label className="filter-field">
          <span className="filter-field__label">Max amount</span>
          <input type="number" min="0" step="0.01" inputMode="decimal" value={maxAmount}
            onChange={(e) => setMaxAmount(e.target.value)} aria-invalid={invalidAmountRange}
            aria-describedby={invalidAmountRange ? "transaction-amount-error" : undefined} />
        </label>
        {invalidAmountRange && (
          <span id="transaction-amount-error" className="field__error" role="alert">The minimum amount is above the maximum.</span>
        )}

        <button
          type="button"
          className="btn btn--secondary"
          onClick={exportTransactions}
          disabled={loading || invalidDateRange || invalidAmountRange || filtered.length === 0}
        >
          Export CSV
        </button>

        <button type="button" className="btn btn--secondary" onClick={() => setScanning(true)}>
          Scan receipt
        </button>

        {hasActiveFilters && (
          <button
            type="button"
            className="btn btn--text"
            onClick={clearFilters}
          >
            Clear filters
          </button>
        )}

      </div>

      {invalidDateRange && (
        <p id="transaction-date-error" className="error" role="alert">
          The From date must be on or before the To date.
        </p>
      )}

      {offer && (
        <RuleOffer
          offer={offer}
          matches={(pattern) => countOthers(transactions, pattern, offer.category, offer.sourceId)}
          busy={offerBusy}
          error={offerError}
          onPatternChange={(pattern) => setOffer((o) => ({ ...o, pattern }))}
          onAccept={acceptOffer}
          onDismiss={() => setOffer(null)}
        />
      )}
      {notice && !offer && (
        <p className="notice" role="status">{notice}</p>
      )}

      {loading && (
        <div className="panel">
          <div className="skeleton-line" />
          <div className="skeleton-line" />
          <div className="skeleton-line skeleton-line--short" />
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}

      {!loading && transactions.length === 0 && (
        <EmptyState
          title="No transactions yet"
          message="Upload a bank statement or add one by hand to see it appear here."
          onUploadClick={onUploadClick}
          onAddClick={onAddClick}
        />
      )}

      {!loading && !invalidDateRange && transactions.length > 0 && filtered.length === 0 && (
        <div className="panel empty-filtered">
          <p className="muted">No transactions match these filters.</p>
          <button type="button" className="btn btn--secondary" onClick={clearFilters}>
            Clear filters
          </button>
        </div>
      )}

      {!loading && filtered.length > 0 && (
        <div className="bulk-bar">
          <label className="row-select">
            <input
              type="checkbox"
              checked={filtered.every((t) => selected.includes(t.id))}
              onChange={(e) => setSelected(e.target.checked ? filtered.map((t) => t.id) : [])}
              aria-label="Select all shown transactions"
            />
            <span>Select all {filtered.length} shown</span>
          </label>
          {selected.length > 0 && (
            <>
              <span>{selected.length} selected</span>
              <select
                value={bulkCategory}
                onChange={(e) => setBulkCategory(e.target.value)}
                aria-label="Category for the selected transactions"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{categoryLabel(c)}</option>
                ))}
              </select>
              <button type="button" className="btn btn--primary" onClick={applyBulkCategory} disabled={bulkBusy}>
                {bulkBusy ? "Moving..." : "Move selected"}
              </button>
              <button type="button" className="btn btn--text" onClick={() => setSelected([])} disabled={bulkBusy}>
                Clear selection
              </button>
            </>
          )}
        </div>
      )}

      {!loading && filtered.length > 0 && (
        <div className="panel table-panel">
          <table className="transactions-table">
            <thead>
              <tr>
                <th>{sortButton("date", "Date")}</th>
                <th>Description</th>
                <th>Category</th>
                <th>Type</th>
                <th className="amount-col">{sortButton("amount", "Amount")}</th>
                <th className="actions-col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((t) => {
                if (editingId === t.id) {
                  return (
                    <tr key={t.id} className="row-editing">
                      <td className="cell-date">
                        <input
                          type="date"
                          value={editDraft.date}
                          onChange={(e) => setEditDraft((d) => ({ ...d, date: e.target.value }))}
                          aria-invalid={Boolean(editErrors.date)}
                          aria-label="Edit date"
                        />
                        {editErrors.date && <span className="field__error">{editErrors.date}</span>}
                      </td>
                      <td className="cell-description">
                        <input
                          type="text"
                          value={editDraft.description}
                          onChange={(e) => setEditDraft((d) => ({ ...d, description: e.target.value }))}
                          aria-invalid={Boolean(editErrors.description)}
                          aria-label="Edit description"
                        />
                        {editErrors.description && <span className="field__error">{editErrors.description}</span>}
                      </td>
                      <td>
                        <select
                          className="category-select"
                          value={editDraft.category}
                          onChange={(e) => setEditDraft((d) => ({ ...d, category: e.target.value }))}
                          aria-label="Edit category"
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c} value={c}>{categoryLabel(c)}</option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <span className={`badge badge--${t.type.toLowerCase()}`}>
                          {t.type === "INCOME" ? "Income" : "Expense"}
                        </span>
                      </td>
                      <td className="amount-col">
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          className="cell-amount-input"
                          value={editDraft.amount}
                          onChange={(e) => setEditDraft((d) => ({ ...d, amount: e.target.value }))}
                          aria-invalid={Boolean(editErrors.amount)}
                          aria-label="Edit amount"
                        />
                        {editErrors.amount && <span className="field__error">{editErrors.amount}</span>}
                      </td>
                      <td className="actions-col">
                        <div className="row-actions">
                          <button
                            type="button"
                            className="icon-btn icon-btn--confirm"
                            onClick={() => saveEdit(t)}
                            disabled={editSaving}
                            aria-label="Save changes"
                            title="Save"
                          >
                            <CheckCircleIcon width={17} height={17} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={cancelEdit}
                            disabled={editSaving}
                            aria-label="Cancel edit"
                            title="Cancel"
                          >
                            <XIcon width={17} height={17} aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr key={t.id}>
                    <td className="cell-date" data-label="Date">
                      <label className="row-select">
                        <input
                          type="checkbox"
                          checked={selected.includes(t.id)}
                          onChange={() => toggleSelected(t.id)}
                          aria-label={`Select ${t.description}`}
                        />
                        <span>{t.date}</span>
                      </label>
                    </td>
                    <td className="cell-description" data-label="Description">
                      {t.description}
                      {!t.splitGroup && t.type === "EXPENSE" && isMixedStore(t.description) && (
                        <button
                          type="button"
                          className="split-hint"
                          onClick={() => setSplitting(t)}
                          title="Stores like this often sell food and other things in one purchase"
                        >
                          Mixed receipt? Split it
                        </button>
                      )}
                      {t.splitGroup && (
                        <span
                          className="split-badge"
                          title={`Part of a split receipt. Original charge ${formatCurrency(t.splitSourceAmount)}.`}
                        >
                          split
                        </span>
                      )}
                    </td>
                    <td>
                      <select
                        className="category-select"
                        value={t.category ?? "OTHER"}
                        disabled={savingId === t.id}
                        onChange={(e) => handleCategoryChange(t, e.target.value)}
                        aria-label={`Category for ${t.description}`}
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c} value={c}>{categoryLabel(c)}</option>
                        ))}
                      </select>
                      {t.lowConfidence && (
                        <span
                          className="low-confidence-badge"
                          title="Auto-assigned with low confidence - double-check this one"
                        >
                          auto-guessed
                        </span>
                      )}
                    </td>
                    <td>
                      <span className={`badge badge--${t.type.toLowerCase()}`}>
                        {t.type === "INCOME" ? "Income" : "Expense"}
                      </span>
                    </td>
                    <td className={`amount-col amount amount--${t.type.toLowerCase()}`} data-label="Amount">
                      {t.type === "EXPENSE" ? "-" : "+"}{formatCurrency(t.amount)}
                    </td>
                    <td className="actions-col">
                      {deletingId === t.id ? (
                        <div className="row-actions row-actions--confirm">
                          <span className="row-actions__prompt">Delete?</span>
                          <button
                            type="button"
                            className="icon-btn icon-btn--danger"
                            onClick={() => confirmDelete(t.id)}
                            disabled={deleteBusyId === t.id}
                            aria-label={`Confirm delete ${t.description}`}
                            title="Confirm delete"
                          >
                            <CheckCircleIcon width={17} height={17} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => setDeletingId(null)}
                            disabled={deleteBusyId === t.id}
                            aria-label="Cancel delete"
                            title="Cancel"
                          >
                            <XIcon width={17} height={17} aria-hidden="true" />
                          </button>
                        </div>
                      ) : (
                        <div className="row-actions">
                          {t.splitGroup ? (
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => handleJoin(t)}
                              disabled={joiningId === t.id}
                              aria-label={`Join split receipt ${t.description}`}
                              title="Join the split lines back into one transaction"
                            >
                              <JoinIcon width={16} height={16} aria-hidden="true" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => setSplitting(t)}
                              aria-label={`Split ${t.description}`}
                              title="Split into several categories"
                            >
                              <SplitIcon width={16} height={16} aria-hidden="true" />
                            </button>
                          )}
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => startEdit(t)}
                            aria-label={`Edit ${t.description}`}
                            title="Edit"
                          >
                            <EditIcon width={16} height={16} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="icon-btn icon-btn--danger"
                            onClick={() => setDeletingId(t.id)}
                            aria-label={`Delete ${t.description}`}
                            title="Delete"
                          >
                            <TrashIcon width={16} height={16} aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="table-footnote">
            Showing {filtered.length} of {transactions.length} transaction{transactions.length === 1 ? "" : "s"}.
          </p>
        </div>
      )}

      {!loading && (
        <MerchantRules rules={rules} onRemove={removeRule} busyId={ruleBusyId} />
      )}

      {scanning && (
        <ReceiptScanner
          transactions={transactions}
          onClose={() => setScanning(false)}
          onSaved={handleReceiptSaved}
        />
      )}

      {splitting && (
        <SplitDialog
          transaction={splitting}
          onClose={() => setSplitting(null)}
          onSplit={handleSplitDone}
        />
      )}
    </div>
  );
}

export default TransactionList;
