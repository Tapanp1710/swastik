import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabase.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useMeta } from "../lib/seo.js";
import { ADMIN_PATH } from "../adminPath.js";

// only same-site paths: "/x" but not "//evil.com", "/\evil.com", or anything with spaces/control characters
const safeNext = (n) => (typeof n === "string" && /^\/(?![/\\])[^\s\\]*$/.test(n) ? n : ADMIN_PATH);
const nice = (msg) =>
  /invalid login|credentials/i.test(msg) ? "Wrong email or password."
  : /signup|not allowed|not found|user/i.test(msg) ? "This email isn't an admin account."
  : /rate limit|too many|seconds/i.test(msg) ? "A link was sent recently. Please wait a minute and check your inbox (and spam)."
  : msg;

/* Admin sign-in: email + password (set in Admin → Settings), or a one-time emailed link if the password is forgotten.
   Customers don't need accounts (guest checkout). Only existing users can sign in (shouldCreateUser: false);
   the server also checks ADMIN_EMAILS on every admin request. */
export default function Login() {
  useMeta({ title: "Admin sign in | Norurey", path: "/login", noindex: true });
  const { enabled, user } = useAuth();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { if (user) navigate(next, { replace: true }); }, [user, next, navigate]);

  const addrOk = (addr) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr);

  const signIn = async (e) => {
    e.preventDefault();
    setError("");
    const addr = email.trim().toLowerCase();
    if (!addrOk(addr)) return setError("Enter your admin email address.");
    if (!password) return setError("Enter your password.");
    setBusy(true);
    const { error: err } = await supabase.auth.signInWithPassword({ email: addr, password });
    setBusy(false);
    if (err) setError(nice(err.message)); // on success the user effect above opens the admin portal
  };

  const send = async () => {
    setError("");
    const addr = email.trim().toLowerCase();
    if (!addrOk(addr)) return setError("Enter your admin email first, then tap the link again.");
    setBusy(true);
    const { error: err } = await supabase.auth.signInWithOtp({
      email: addr, options: { shouldCreateUser: false, emailRedirectTo: window.location.origin + next }
    });
    setBusy(false);
    if (err) return setError(nice(err.message));
    setSent(true);
  };

  return (
    <div className="auth container">
      <div className="co-panel auth-card">
        <h1>Admin sign in</h1>
        {!enabled ? (
          <p className="muted">Sign-in isn't connected yet.</p>
        ) : sent ? (
          <>
            <p className="lead">Check your inbox at <strong>{email.trim()}</strong>.</p>
            <p className="muted">We've emailed you a sign-in link. Open it on this device to go straight to the admin portal. It works once and expires in an hour. Not there? Check spam.</p>
            <p className="auth-links"><button type="button" className="link-btn" onClick={() => setSent(false)}>Use a different email</button></p>
          </>
        ) : (
          <form onSubmit={signIn} noValidate>
            <p className="muted">For the shop owner.</p>
            <label className="field">
              <span>Admin email</span>
              <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="username" inputMode="email" autoFocus aria-invalid={!!error} />
            </label>
            <label className="field">
              <span>Password</span>
              <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" autoComplete="current-password" aria-invalid={!!error} />
            </label>
            {error && <p className="form-msg is-error">{error}</p>}
            <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
            <p className="auth-links"><button type="button" className="link-btn" onClick={send} disabled={busy}>Forgot password? Email me a sign-in link</button></p>
          </form>
        )}
      </div>
    </div>
  );
}
