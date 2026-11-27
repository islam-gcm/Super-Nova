import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { endpoints, sessionToken } from "../api/client";
import Brand from "../components/Brand";
import SceneBackdrop from "../components/SceneBackdrop";
import { errorMessage } from "../lib/format";

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (!token) return setError("This reset link is incomplete.");
    if (password !== confirm) return setError("Passwords do not match.");
    setBusy(true);
    setError("");
    try {
      const response = await endpoints.auth.resetPassword({ token, password });
      sessionToken.clear();
      setMessage(response.data.message);
    } catch (requestError) { setError(errorMessage(requestError)); }
    finally { setBusy(false); }
  }

  return <div className="auth-page"><SceneBackdrop /><main className="auth-layout"><section className="auth-message"><Brand /><h1>Choose a new password.</h1><p>The link is valid for 30 minutes and can be used once.</p></section><section className="auth-form-panel"><h2>Reset password</h2>{message ? <p role="status">{message} <Link to="/login">Log in</Link></p> : <form className="stacked-form" onSubmit={submit}><label className="field"><span>New password</span><input type="password" autoComplete="new-password" minLength="10" required value={password} onChange={(event) => setPassword(event.target.value)} /></label><small>Use at least 10 characters, including uppercase, lowercase, and a number.</small><label className="field"><span>Confirm password</span><input type="password" autoComplete="new-password" required value={confirm} onChange={(event) => setConfirm(event.target.value)} /></label>{error && <div className="inline-error" role="alert">{error}</div>}<button className="button button-primary button-wide" disabled={busy || !token}>{busy ? "Updating..." : "Update password"}</button></form>}<div className="auth-help"><Link to="/login">Back to login</Link></div></section></main></div>;
}
