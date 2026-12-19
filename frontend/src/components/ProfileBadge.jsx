import { useEffect, useRef, useState } from "react";
import { changePassword, newRecoveryCode, resetPassword, saveProfile, updateAccountEmail } from "../api";
import { initials } from "../utils/names";
import { validatePassword } from "../utils/passwordRules";

/**
 * Your profile menu in the top bar.
 * - Main menu: Account details, Password & recovery, Your data, Delete all my data..., Sign out.
 * - Account details: Shows ONLY Full name and Email (with per-row Edit mode; Save appears only when editing) + Back to profile menu.
 * - Password & recovery: Change password + Forgot password + Back to profile menu.
 */
function ProfileBadge({
  fullName,
  email,
  username,
  onSaved,
  onEmailUpdated,
  onOpenYourData,
  onDeleteData,
  onSignOut,
  signOutPending,
}) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState("menu"); // "menu" | "details" | "security"
  const [editingField, setEditingField] = useState(null); // null | "name" | "email"
  const [nameDraft, setNameDraft] = useState("");
  const [emailDraft, setEmailDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [status, setStatus] = useState(null);

  const [securityMode, setSecurityMode] = useState(null); // null | "change" | "forgot" | "code"
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [recoveryCodeInput, setRecoveryCodeInput] = useState("");
  const [freshCode, setFreshCode] = useState(null);

  const wrapperRef = useRef(null);
  const nameInputRef = useRef(null);
  const emailInputRef = useRef(null);

  useEffect(() => {
    if (editingField === "name") nameInputRef.current?.focus();
    if (editingField === "email") emailInputRef.current?.focus();
  }, [editingField]);

  useEffect(() => {
    if (!open) return undefined;
    function onKey(e) {
      if (e.key === "Escape") setOpen(false);
    }
    function onClick(e) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  function openMenu() {
    setView("menu");
    setEditingField(null);
    setSecurityMode(null);
    setError(null);
    setStatus(null);
    setFreshCode(null);
    setOpen(true);
  }

  function openDetails() {
    setView("details");
    setEditingField(null);
    setNameDraft(fullName || "");
    setEmailDraft(email || "");
    setError(null);
    setStatus(null);
  }

  function openSecurity() {
    setView("security");
    setSecurityMode(null);
    setCurrentPassword("");
    setNewPassword("");
    setRecoveryCodeInput("");
    setFreshCode(null);
    setError(null);
    setStatus(null);
  }

  async function saveName(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setStatus(null);
    try {
      const saved = await saveProfile(nameDraft);
      onSaved(saved.fullName);
      setEditingField(null);
      setStatus("Name updated.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function saveEmail(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setStatus(null);
    try {
      const updated = await updateAccountEmail(emailDraft);
      onEmailUpdated?.(updated.email);
      setEditingField(null);
      setStatus("Email updated.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    const pwError = validatePassword(newPassword);
    if (pwError) {
      setError(pwError);
      return;
    }
    setSaving(true);
    setError(null);
    setStatus(null);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setSecurityMode(null);
      setStatus("Password changed.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleForgotPassword(e) {
    e.preventDefault();
    const pwError = validatePassword(newPassword);
    if (pwError) {
      setError(pwError);
      return;
    }
    setSaving(true);
    setError(null);
    setStatus(null);
    try {
      const res = await resetPassword(email, recoveryCodeInput, newPassword);
      setRecoveryCodeInput("");
      setNewPassword("");
      setFreshCode(res.recoveryCode);
      setSecurityMode(null);
      setStatus("Password reset. Save your new recovery code below.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleNewCode(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setStatus(null);
    try {
      const res = await newRecoveryCode(currentPassword);
      setCurrentPassword("");
      setFreshCode(res.recoveryCode);
      setSecurityMode(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const label = fullName ? `Your profile: ${fullName}` : "Add your name";

  return (
    <div className="profile" ref={wrapperRef}>
      <button
        type="button"
        className="profile__button"
        onClick={() => (open ? setOpen(false) : openMenu())}
        aria-expanded={open}
        aria-label={label}
      >
        <span className="profile__avatar" aria-hidden="true">{initials(fullName) || "+"}</span>
        <span className="profile__name">{fullName || "Add your name"}</span>
      </button>

      {open && (
        <div className="profile__panel" role="dialog" aria-label="Your profile">
          {view === "menu" && (
            <>
              <div className="profile__summary">
                <strong className="profile__summary-name">{fullName || "Your profile"}</strong>
                {(username || email) && (
                  <span className="profile__summary-meta">
                    {username ? `@${username}` : email}
                  </span>
                )}
              </div>
              <div className="profile__menu">
                <button type="button" className="profile__menu-item" onClick={openDetails}>
                  Account details
                </button>
                {onOpenYourData && (
                  <button
                    type="button"
                    className="profile__menu-item"
                    onClick={() => {
                      setOpen(false);
                      onOpenYourData();
                    }}
                  >
                    Your data
                  </button>
                )}
                {onDeleteData && (
                  <button
                    type="button"
                    className="profile__danger"
                    onClick={() => {
                      setOpen(false);
                      onDeleteData();
                    }}
                  >
                    Delete all my data...
                  </button>
                )}
                {onSignOut && (
                  <button
                    type="button"
                    className="profile__menu-item profile__menu-item--signout"
                    disabled={signOutPending}
                    onClick={() => {
                      setOpen(false);
                      onSignOut();
                    }}
                  >
                    {signOutPending ? "Signing out..." : "Sign out"}
                  </button>
                )}
              </div>
            </>
          )}

          {view === "details" && (
            <div className="profile__subview">
              <h3 className="profile__subview-title">Account details</h3>
              {status && <p className="profile__status" role="status">{status}</p>}
              {error && <p className="field__error" role="alert">{error}</p>}

              <div className="profile__row">
                <div className="profile__row-header">
                  <span className="profile__row-label">Full name</span>
                  {editingField !== "name" && (
                    <button
                      type="button"
                      className="profile__edit-btn"
                      onClick={() => {
                        setNameDraft(fullName || "");
                        setError(null);
                        setStatus(null);
                        setEditingField("name");
                      }}
                    >
                      Edit
                    </button>
                  )}
                </div>
                {editingField === "name" ? (
                  <form onSubmit={saveName} className="profile__edit-form">
                    <input
                      ref={nameInputRef}
                      type="text"
                      value={nameDraft}
                      maxLength={80}
                      autoComplete="name"
                      aria-label="Full name"
                      onChange={(e) => setNameDraft(e.target.value)}
                    />
                    <div className="profile__actions">
                      <button type="submit" className="btn btn--primary" disabled={saving}>
                        {saving ? "Saving..." : "Save"}
                      </button>
                      <button type="button" className="btn btn--secondary" onClick={() => setEditingField(null)}>
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <p className="profile__row-value">{fullName || "Not set"}</p>
                )}
              </div>

              <div className="profile__row">
                <div className="profile__row-header">
                  <span className="profile__row-label">Email</span>
                  {editingField !== "email" && (
                    <button
                      type="button"
                      className="profile__edit-btn"
                      onClick={() => {
                        setEmailDraft(email || "");
                        setError(null);
                        setStatus(null);
                        setEditingField("email");
                      }}
                    >
                      Edit
                    </button>
                  )}
                </div>
                {editingField === "email" ? (
                  <form onSubmit={saveEmail} className="profile__edit-form">
                    <input
                      ref={emailInputRef}
                      type="email"
                      value={emailDraft}
                      maxLength={254}
                      autoComplete="email"
                      aria-label="Email"
                      required
                      onChange={(e) => setEmailDraft(e.target.value)}
                    />
                    <div className="profile__actions">
                      <button type="submit" className="btn btn--primary" disabled={saving}>
                        {saving ? "Saving..." : "Save"}
                      </button>
                      <button type="button" className="btn btn--secondary" onClick={() => setEditingField(null)}>
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <p className="profile__row-value">{email || "Not set"}</p>
                )}
              </div>

              <button type="button" className="profile__back-btn" onClick={openMenu}>
                Back to profile menu
              </button>
            </div>
          )}

          {view === "security" && (
            <div className="profile__subview">
              <h3 className="profile__subview-title">Password &amp; recovery</h3>
              {status && <p className="profile__status" role="status">{status}</p>}
              {error && <p className="field__error" role="alert">{error}</p>}

              {freshCode && (
                <div className="profile__code-box">
                  <strong>New recovery code:</strong> <code>{freshCode}</code>
                </div>
              )}

              {securityMode === "change" ? (
                <form onSubmit={handleChangePassword} className="profile__edit-form">
                  <label className="profile__row-label" htmlFor="pb-current-pw">Current password</label>
                  <input id="pb-current-pw" type="password" value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)} required maxLength={72} />
                  <label className="profile__row-label" htmlFor="pb-new-pw">New password</label>
                  <input id="pb-new-pw" type="password" value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)} required minLength={8} maxLength={72} />
                  <small>At least 8 chars with uppercase, lowercase, number &amp; special character.</small>
                  <div className="profile__actions">
                    <button type="submit" className="btn btn--primary" disabled={saving}>
                      {saving ? "Saving..." : "Update password"}
                    </button>
                    <button type="button" className="btn btn--secondary" onClick={() => setSecurityMode(null)}>
                      Cancel
                    </button>
                  </div>
                </form>
              ) : securityMode === "forgot" ? (
                <form onSubmit={handleForgotPassword} className="profile__edit-form">
                  <p className="profile__hint">Forgot your password? Reset it using your recovery code.</p>
                  <label className="profile__row-label" htmlFor="pb-rec-code">Recovery code</label>
                  <input id="pb-rec-code" type="text" value={recoveryCodeInput}
                    onChange={(e) => setRecoveryCodeInput(e.target.value)} required maxLength={64} />
                  <label className="profile__row-label" htmlFor="pb-reset-pw">New password</label>
                  <input id="pb-reset-pw" type="password" value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)} required minLength={8} maxLength={72} />
                  <small>At least 8 chars with uppercase, lowercase, number &amp; special character.</small>
                  <div className="profile__actions">
                    <button type="submit" className="btn btn--primary" disabled={saving}>
                      {saving ? "Resetting..." : "Reset password"}
                    </button>
                    <button type="button" className="btn btn--secondary" onClick={() => setSecurityMode(null)}>
                      Cancel
                    </button>
                  </div>
                </form>
              ) : securityMode === "code" ? (
                <form onSubmit={handleNewCode} className="profile__edit-form">
                  <label className="profile__row-label" htmlFor="pb-code-pw">Confirm password</label>
                  <input id="pb-code-pw" type="password" value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)} required maxLength={72} />
                  <div className="profile__actions">
                    <button type="submit" className="btn btn--primary" disabled={saving}>Generate code</button>
                    <button type="button" className="btn btn--secondary" onClick={() => setSecurityMode(null)}>Cancel</button>
                  </div>
                </form>
              ) : (
                <div className="profile__menu">
                  <button type="button" className="profile__menu-item" onClick={() => { setError(null); setSecurityMode("change"); }}>
                    Change password
                  </button>
                  <button type="button" className="profile__menu-item" onClick={() => { setError(null); setSecurityMode("forgot"); }}>
                    Forgot password (use recovery code)
                  </button>
                  <button type="button" className="profile__menu-item" onClick={() => { setError(null); setSecurityMode("code"); }}>
                    Get a new recovery code
                  </button>
                </div>
              )}

              <button type="button" className="profile__back-btn" onClick={openMenu}>
                Back to profile menu
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default ProfileBadge;
