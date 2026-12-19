import { useEffect, useState } from "react";
import { accountCredentials, getAccountSession, resetPassword, signOutAccount } from "../api";
import { PASSWORD_RULES, validatePassword } from "../utils/passwordRules";
import RecoveryCode from "./RecoveryCode";
import VerifyEmailScreen from "./VerifyEmailScreen";

// A verification link looks like /verify-email?token=... . Read the token once
// so the screen can be shown whether or not anyone is signed in.
function readVerifyToken() {
  try {
    const url = new URL(window.location.href);
    if (url.pathname === "/verify-email") return url.searchParams.get("token");
  } catch {
    // window.location may be unavailable in some environments; ignore.
  }
  return null;
}

function PasswordRulesList({ password }) {
  return (
    <ul className="password-rules" aria-label="Password requirements">
      {PASSWORD_RULES.map((rule) => {
        const met = password.length > 0 && rule.test(password);
        return (
          <li key={rule.id} className={met ? "password-rules__item password-rules__item--met" : "password-rules__item"}>
            <span aria-hidden="true">{met ? "✓" : "•"}</span> {rule.label}
          </li>
        );
      })}
    </ul>
  );
}

export default function AccountGate({ children }) {
  const [account, setAccount] = useState(undefined);
  const [loadError, setLoadError] = useState("");
  const [retry, setRetry] = useState(0);
  const [creating, setCreating] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [showCode, setShowCode] = useState(null);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [resetNewPassword, setResetNewPassword] = useState("");
  const [verifyToken, setVerifyToken] = useState(() => readVerifyToken());

  useEffect(() => {
    let active = true;
    function sessionExpired() {
      setAccount(null);
    }
    window.addEventListener("kyf-session-expired", sessionExpired);
    getAccountSession().then(
      (session) => { if (active) setAccount(session); },
      () => { if (active) setLoadError("Could not check your session."); },
    );
    return () => {
      active = false;
      window.removeEventListener("kyf-session-expired", sessionExpired);
    };
  }, [retry]);

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    if (creating) {
      const pwError = validatePassword(data.password);
      if (pwError) {
        setError(pwError);
        return;
      }
    }
    setPending(true);
    setError("");
    try {
      const session = creating
        ? await accountCredentials(true, {
            firstName: data.firstName,
            middleName: data.middleName || "",
            lastName: data.lastName,
            username: data.username,
            email: data.email,
            password: data.password,
          })
        : await accountCredentials(false, data.identifier, data.password);
      form.reset();
      setSignupPassword("");
      setAccount(session);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setPending(false);
    }
  }

  async function submitReset(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const { email, recoveryCode, newPassword } = Object.fromEntries(new FormData(form));
    const pwError = validatePassword(newPassword);
    if (pwError) {
      setError(pwError);
      return;
    }
    setPending(true);
    setError("");
    try {
      const result = await resetPassword(email, recoveryCode, newPassword);
      form.reset();
      setResetNewPassword("");
      setShowCode({ email, code: result.recoveryCode, session: null });
    } catch (failure) {
      setError(failure.message);
    } finally {
      setPending(false);
    }
  }

  function finishRecovery() {
    const { session } = showCode;
    setShowCode(null);
    if (session) {
      setAccount(session);
    } else {
      setForgot(false);
      setCreating(false);
      setNotice("Your password was changed. Sign in with the new password.");
    }
  }

  async function signOut() {
    setPending(true);
    setError("");
    try {
      await signOutAccount();
      setCreating(false);
      setAccount(null);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setPending(false);
    }
  }

  function updateEmail(nextEmail) {
    setAccount((prev) => (prev ? { ...prev, email: nextEmail } : prev));
  }

  // Someone arriving from the emailed verification link, signed in or not.
  if (verifyToken) {
    return (
      <VerifyEmailScreen
        token={verifyToken}
        onDone={() => {
          try { window.history.replaceState({}, "", "/"); } catch { /* ignore */ }
          setVerifyToken(null);
          setRetry((value) => value + 1); // re-check the session so the reminder clears
        }}
      />
    );
  }

  if (account) return children({ account, signOut, pending, error, onEmailUpdated: updateEmail });

  return (
    <main className="content-container account-screen">
      <div className="account-layout">
        <aside className="account-showcase" aria-label="KnowYourFinance highlights">
          <span className="account-showcase__badge">Privacy-first personal finance</span>
          <h2 className="account-showcase__title">KnowYourFinance</h2>
          <p className="account-showcase__subtitle">See where every dollar goes—without linking your bank.</p>
          <p className="account-showcase__copy">
            Upload statements, scan receipts, track recurring bills, and plan savings goals in one calm, private workspace.
          </p>
          <div className="account-showcase__preview" aria-hidden="true">
            <div className="account-showcase__metric">
              <span>Safe to spend</span>
              <strong>$2,480.00</strong>
            </div>
            <div className="account-showcase__metric">
              <span>Upcoming bills</span>
              <strong>3 tracked</strong>
            </div>
            <div className="account-showcase__metric">
              <span>Vault mode</span>
              <strong>100% Local</strong>
            </div>
          </div>
          <ul className="account-showcase__list">
            <li>Automatic account-number redaction on upload</li>
            <li>Safe-to-spend &amp; upcoming bill forecasting</li>
            <li>100% local control — export or delete anytime</li>
          </ul>
        </aside>
        <section className="account-card" aria-labelledby="account-title">
        <div className="account-card__brand">
          <span className="account-card__logo" aria-hidden="true">KYF</span>
          <p className="brand__name">KnowYourFinance</p>
        </div>
        <h1 id="account-title">
          {showCode ? "Save your recovery code" : forgot ? "Reset your password" : creating ? "Create an account" : "Sign in"}
        </h1>
        {account === undefined ? (
          loadError ? (
            <>
              <p role="alert">{loadError}</p>
              <button type="button" onClick={() => { setLoadError(""); setRetry(retry + 1); }}>Try again</button>
            </>
          ) : <p role="status">Checking your session…</p>
        ) : showCode ? (
          <RecoveryCode email={showCode.email} code={showCode.code} onDone={finishRecovery}
            doneLabel={showCode.session ? "Continue to my account" : "Go to sign in"} />
        ) : forgot ? (
          <>
            <form className="account-form" onSubmit={submitReset}>
              <p>Enter the email you signed up with and the recovery code you saved, then choose a new password.</p>
              <label htmlFor="reset-email">Email</label>
              <input id="reset-email" name="email" type="email" autoComplete="username" maxLength={254} required />
              <label htmlFor="reset-code">Recovery code</label>
              <input id="reset-code" name="recoveryCode" type="text" autoComplete="off" autoCapitalize="characters"
                spellCheck={false} maxLength={64} required />
              <label htmlFor="reset-password">New password</label>
              <input id="reset-password" name="newPassword" type="password" autoComplete="new-password"
                minLength={8} maxLength={72} required value={resetNewPassword}
                onChange={(e) => setResetNewPassword(e.target.value)} />
              <PasswordRulesList password={resetNewPassword} />
              {error && <p role="alert">{error}</p>}
              <button type="submit" className="btn btn--primary" disabled={pending}>
                {pending ? "Please wait…" : "Reset password"}
              </button>
            </form>
            <button type="button" className="btn btn--secondary" disabled={pending}
              onClick={() => { setError(""); setForgot(false); }}>
              Back to sign in
            </button>
          </>
        ) : (
          <>
            {notice && <p role="status">{notice}</p>}
            <form className="account-form" onSubmit={submit}>
              {creating ? (
                <>
                  <div className="account-form__row">
                    <div>
                      <label htmlFor="signup-first-name">First name</label>
                      <input id="signup-first-name" name="firstName" type="text" autoComplete="given-name" maxLength={40} required />
                    </div>
                    <div>
                      <label htmlFor="signup-middle-name">Middle name (optional)</label>
                      <input id="signup-middle-name" name="middleName" type="text" autoComplete="additional-name" maxLength={40} />
                    </div>
                  </div>
                  <label htmlFor="signup-last-name">Last name</label>
                  <input id="signup-last-name" name="lastName" type="text" autoComplete="family-name" maxLength={40} required />
                  <label htmlFor="signup-username">Username</label>
                  <input id="signup-username" name="username" type="text" autoComplete="username" minLength={3} maxLength={30} required />
                  <label htmlFor="account-email">Email address</label>
                  <input id="account-email" name="email" type="email" autoComplete="email" maxLength={254} required />
                  <label htmlFor="account-password">Password</label>
                  <input id="account-password" name="password" type="password"
                    autoComplete="new-password" minLength={8} maxLength={72} required
                    value={signupPassword} onChange={(e) => setSignupPassword(e.target.value)} />
                  <PasswordRulesList password={signupPassword} />
                </>
              ) : (
                <>
                  <label htmlFor="account-identifier">Username or email address</label>
                  <input id="account-identifier" name="identifier" type="text" autoComplete="username"
                    placeholder="you@example.com or username" maxLength={254} required />
                  <label htmlFor="account-password">Password</label>
                  <input id="account-password" name="password" type="password"
                    placeholder="Enter your password" autoComplete="current-password" maxLength={72} required />
                </>
              )}
              {error && <p role="alert">{error}</p>}
              <button type="submit" className="btn btn--primary" disabled={pending}>
                {pending ? "Please wait…" : creating ? "Create account" : "Sign in"}
              </button>
            </form>
            {!creating && (
              <>
                <button type="button" className="btn btn--secondary" disabled={pending}
                  onClick={() => { setError(""); setNotice(""); setCreating(true); }}>
                  Create an account
                </button>
                <button type="button" className="link-btn" disabled={pending}
                  onClick={() => { setError(""); setNotice(""); setForgot(true); }}>
                  Forgot password?
                </button>
              </>
            )}
          </>
        )}
      </section>
      </div>
    </main>
  );
}
