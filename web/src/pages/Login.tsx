import { type FormEvent, useState } from "react";
import { neon } from "../lib/neon";
import { SakuraCorner } from "./Sakura";

export function Login({ onSignedIn }: { onSignedIn: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    const { error } = await neon!.auth.signInWithPassword({
      email: String(form.get("email")).trim(),
      password: String(form.get("password")),
    });
    setBusy(false);
    if (!error) return onSignedIn();
    setError(
      error.code === "invalid_credentials"
        ? "That email and password don't match."
        : "Couldn't sign in. Check your connection and try again.",
    );
  }

  return (
    <main className="page login">
      <SakuraCorner />
      <form className="paper taped" onSubmit={signIn}>
        <h1>Our Year</h1>
        <label>
          Email
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <label>
          Password
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="button" disabled={busy}>{busy ? "Opening..." : "Open"}</button>
      </form>
    </main>
  );
}
