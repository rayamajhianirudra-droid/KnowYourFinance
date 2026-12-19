import { useEffect, useState } from "react";
import { accountCredentials, getAccountSession, resetPassword, signOutAccount } from "../api";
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

// The free cloud server sleeps after a quiet spell and takes up to about a
// minute to wake. While it does, the first session check fails or times out.
// Instead of showing an error at once, keep asking every few seconds and tell
// the person what is happening. Give up after two minutes.
const WAKE_UP_RETRY_MS = 4_000;
const WAKE_UP_LIMIT_MS = 120_000;

export default function AccountGate({ children, wakeUpRetryMs = WAKE_UP_RETRY_MS, wakeUpLimitMs = WAKE_UP_LIMIT_MS }) {
  const [account, setAccount] = useState(undefined);
  const [loadError, setLoadError] = useState("");
  const [waking, setWaking] = useState(false);
  const [retry, setRetry] = useState(0);
  const [creating, setCreating] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [showCode, setShowCode] = useState(null);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [verifyToken, setVerifyToken] = useState(() => readVerifyToken());

  useEffect(() => {
    let active = true;
    function sessionExpired() {
      setAccount(null);
    }
    window.addEventListener("kyf-session-expired", sessionExpired);
    const started = Date.now();
    let timer;
    function check() {
      getAccountSession().then(
        (session) => {
          if (!active) return;
          setWaking(false);
          setAccount(session);
        },
        () => {
          if (!active) return;
          if (Date.now() - started < wakeUpLimitMs) {
            setWaking(true);
            timer = setTimeout(check, wakeUpRetryMs);
          } else {
            setWaking(false);
            setLoadError("Could not reach the server. Check your connection and try again.");
          }
        },
      );
    }
    check();
    return () => {
      active = false;
      clearTimeout(timer);
      window.removeEventListener("kyf-session-expired", sessionExpired);
    };
  }, [retry, wakeUpRetryMs, wakeUpLimitMs]);

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const { email, password } = Object.fromEntries(new FormData(form));
    setPending(true);
    setError("");
    try {
      const session = await accountCredentials(creating, email, password);
      form.reset();
      if (session.recoveryCode) {
        setShowCode({ email: session.email, code: session.recoveryCode, session });
      } else {
        setAccount(session);
      }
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
    setPending(true);
    setError("");
    try {
      const result = await resetPassword(email, recoveryCode, newPassword);
      form.reset();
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

  if (account) return children({ account, signOut, pending, error });

  return (
    <main className="content-container account-screen">
      <section className="account-card" aria-labelledby="account-title">
        <p className="brand__name">KnowYourFinance</p>
        <h1 id="account-title">{showCode ? "Save your recovery code" : forgot ? "Reset your password" : creating ? "Create an account" : "Sign in"}</h1>
        {account === undefined ? (
          loadError ? (
            <>
              <p role="alert">{loadError}</p>
              <button type="button" onClick={() => { setLoadError(""); setRetry(retry + 1); }}>Try again</button>
            </>
          ) : waking ? (
            <p role="status">
              Waking up the server. The first visit after a quiet spell can take up to a minute.
            </p>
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
                minLength={12} maxLength={72} required />
              <small>Use at least 12 characters, up to 72 bytes.</small>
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
              <label htmlFor="account-email">Email</label>
              <input id="account-email" name="email" type="email" autoComplete="username" maxLength={254} required />
              <label htmlFor="account-password">Password</label>
              <input id="account-password" name="password" type="password"
                autoComplete={creating ? "new-password" : "current-password"} minLength={creating ? 12 : undefined}
                maxLength={72} required />
              {creating && <small>Use at least 12 characters, up to 72 bytes.</small>}
              {error && <p role="alert">{error}</p>}
              <button type="submit" className="btn btn--primary" disabled={pending}>
                {pending ? "Please wait…" : creating ? "Create account" : "Sign in"}
              </button>
            </form>
            <button type="button" className="btn btn--secondary" disabled={pending}
              onClick={() => { setError(""); setNotice(""); setCreating(!creating); }}>
              {creating ? "Back to sign in" : "Create an account"}
            </button>
            {!creating && (
              <button type="button" className="link-btn" disabled={pending}
                onClick={() => { setError(""); setNotice(""); setForgot(true); }}>
                Forgot password?
              </button>
            )}
          </>
        )}
      </section>
    </main>
  );
}
