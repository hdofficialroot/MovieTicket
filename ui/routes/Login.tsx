import { useState } from "react";
import { Link, Navigate, useLocation } from "react-router";

import { ApiError, signIn, signUp } from "@/lib/api";
import { useSession } from "@/lib/use-session";

/** Every kind of account signs in here. What opens afterwards depends on its role. */
export default function Login({ creating = false }: { creating?: boolean }) {
  const session = useSession();
  const location = useLocation();
  const [error, setError] = useState<null | string>(null);
  const [busy, setBusy] = useState(false);

  const from = (location.state as { from?: string } | null)?.from;

  if (session)
    return <Navigate to={from ?? (session.role === "manager" ? "/manage" : "/")} replace />;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const field = (name: string) => String(form.get(name) ?? "");
    setBusy(true);
    setError(null);

    try {
      // The redirect above takes over once there is a session.
      if (creating)
        await signUp({ name: field("name").trim(), email: field("email").trim(), password: field("password") });
      else
        await signIn(field("login").trim(), field("password"));
    }
    catch (cause) {
      // Shown inline rather than as a toast: the error belongs next to the fields it is
      // about, and it should stay on screen while they are corrected.
      setError(cause instanceof ApiError ? cause.message : "Something went wrong. Try again.");
      setBusy(false);
    }
  }

  return (
    <section className="page auth">
      <form className="card stack" onSubmit={handleSubmit}>
        <h1>{creating ? "Create your account" : "Sign in"}</h1>
        {from?.startsWith("/shows/") && <p className="muted">Your seats are waiting on the next page.</p>}

        {creating
          ? (
              <>
                <label className="field">
                  Name
                  <input className="input" name="name" autoComplete="name" required maxLength={120} />
                </label>
                <label className="field">
                  Email
                  <input className="input" name="email" type="email" autoComplete="email" required />
                </label>
              </>
            )
          : (
              <label className="field">
                Email or username
                <input className="input" name="login" autoComplete="username" autoCapitalize="none" required />
              </label>
            )}

        <label className="field">
          Password
          <input
            className="input"
            name="password"
            type="password"
            autoComplete={creating ? "new-password" : "current-password"}
            minLength={creating ? 8 : undefined}
            required
          />
          {creating && <span className="muted small">At least 8 characters</span>}
        </label>

        {error && <p className="alert" role="alert">{error}</p>}

        <button className="button button--primary" type="submit" disabled={busy}>
          {busy ? "One moment…" : creating ? "Create account" : "Sign in"}
        </button>

        <p className="muted">
          {creating ? "Already have an account? " : "New here? "}
          <Link to={creating ? "/login" : "/signup"} state={location.state}>
            {creating ? "Sign in" : "Create an account"}
          </Link>
        </p>

        {/* Compiled out of a production build, along with the credentials. */}
        {import.meta.env.DEV && !creating && (
          <p className="muted small">
            Seeded for development:
            {" "}
            <code>customer / customer12345</code>
            {" "}
            <code>manager / manager12345</code>
            {" "}
            <code>admin / admin12345</code>
          </p>
        )}
      </form>
    </section>
  );
}
