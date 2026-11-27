import { useState } from "react";
import { Link } from "react-router-dom";
import { endpoints } from "../api/client";
import Brand from "../components/Brand";
import SceneBackdrop from "../components/SceneBackdrop";
import { errorMessage } from "../lib/format";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await endpoints.auth.forgotPassword({ email });
      setMessage(response.data.message);
    } catch (requestError) { setError(errorMessage(requestError)); }
    finally { setBusy(false); }
  }

  return <div className="auth-page"><SceneBackdrop /><main className="auth-layout"><section className="auth-message"><Brand /><h1>Reset your password.</h1><p>We will send a reset link to the email on your member account.</p></section><section className="auth-form-panel"><h2>Forgot password</h2><form className="stacked-form" onSubmit={submit}><label className="field"><span>Email address</span><input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>{error && <div className="inline-error" role="alert">{error}</div>}{message && <p role="status">{message}</p>}<button className="button button-primary button-wide" disabled={busy}>{busy ? "Sending..." : "Send reset link"}</button></form><div className="auth-help"><Link to="/login">Back to login</Link></div></section></main></div>;
}
