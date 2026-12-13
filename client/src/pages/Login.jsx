import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabase.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useMeta } from "../lib/seo.js";

const ten = (v) => v.replace(/\D/g, "").replace(/^(91)(?=\d{10}$)/, "").slice(0, 10);
const nice = (msg) =>
  /expired|invalid/i.test(msg) ? "That code is wrong or has expired. Try again or resend it."
  : /rate limit|too many|seconds/i.test(msg) ? "Too many attempts. Please wait a minute and try again."
  : /provider|sms|unsupported|disabled/i.test(msg) ? "We couldn't send the code right now. Please try again shortly, or message us on WhatsApp."
  : msg;

// only same-site paths: "/x" but not "//evil.com", "/\evil.com", or anything with spaces/control characters
const safeNext = (n) => (typeof n === "string" && /^\/(?![/\\])[^\s\\]*$/.test(n) ? n : "/account");

/* Sign in with mobile OTP (Supabase Auth). New numbers get an account automatically. */
export default function Login() {
  useMeta({ title: "Sign in | NORURE", path: "/login", noindex: true });
  const { enabled, user } = useAuth();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const navigate = useNavigate();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [wait, setWait] = useState(0); // resend cooldown, seconds

  useEffect(() => { if (user) navigate(next, { replace: true }); }, [user, next, navigate]);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const send = async (e) => {
    e?.preventDefault();
    setError("");
    if (!/^[6-9]\d{9}$/.test(phone)) return setError("Enter a valid 10-digit mobile number.");
    setBusy(true);
    const { error: err } = await supabase.auth.signInWithOtp({ phone: "+91" + phone });
    setBusy(false);
    if (err) return setError(nice(err.message));
    setSent(true);
    setCode("");
    setWait(30);
  };

  const verify = async (e) => {
    e.preventDefault();
    setError("");
    if (!/^\d{6}$/.test(code)) return setError("Enter the 6-digit code.");
    setBusy(true);
    const { error: err } = await supabase.auth.verifyOtp({ phone: "+91" + phone, token: code, type: "sms" });
    setBusy(false);
    if (err) setError(nice(err.message)); // success: onAuthStateChange sets the user, the effect above navigates
  };

  return (
    <div className="auth container">
      <div className="co-panel auth-card">
        <h1>Sign in</h1>
        {!enabled ? (
          <p className="muted">Sign-in is being switched on. Please try again shortly.</p>
        ) : !sent ? (
          <form onSubmit={send} noValidate>
            <p className="muted">Sign in with your mobile number to place orders and track them. We'll send a one-time code by SMS.</p>
            <label className="field">
              <span>Mobile number</span>
              <div className="phone-input">
                <span>+91</span>
                <input value={phone} onChange={(e) => setPhone(ten(e.target.value))} type="tel" inputMode="numeric"
                  autoComplete="tel-national" placeholder="98765 43210" autoFocus aria-invalid={!!error} />
              </div>
            </label>
            {error && <p className="form-msg is-error">{error}</p>}
            <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy ? "Sending…" : "Send code"}</button>
            <p className="muted small center">By continuing you agree to our <Link to="/terms">terms</Link> and <Link to="/privacy">privacy policy</Link>.</p>
          </form>
        ) : (
          <form onSubmit={verify} noValidate>
            <p className="muted">Enter the 6-digit code sent to <strong>+91 {phone}</strong>.</p>
            <label className="field">
              <span>Code</span>
              <input className="otp-input" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric" autoComplete="one-time-code" placeholder="••••••" autoFocus aria-invalid={!!error} />
            </label>
            {error && <p className="form-msg is-error">{error}</p>}
            <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy ? "Checking…" : "Verify and sign in"}</button>
            <p className="auth-links">
              <button type="button" className="link-btn" onClick={() => { setSent(false); setError(""); }}>Change number</button>
              <button type="button" className="link-btn" onClick={send} disabled={wait > 0 || busy}>{wait > 0 ? `Resend in ${wait}s` : "Resend code"}</button>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
