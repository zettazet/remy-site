import React, { useState } from "react";
import { api } from "./api.js";
export default function DemoProfile({ user, onUser }) {
  const [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { user: next } = await api("/profile", {
        method: "PATCH",
        body: JSON.stringify(
          Object.fromEntries(new FormData(event.currentTarget)),
        ),
      });
      await onUser(next);
      setMessage("Name saved in this browser.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function download() {
    setError("");
    try {
      const data = await api("/profile/export");
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "remy-demo-progress.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError(e.message);
    }
  }
  async function reset() {
    if (
      !window.confirm(
        "Reset this browser’s demo? Your missions and progress will be removed. Download a backup first if you want to keep a copy.",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      const result = await api("/demo/reset", { method: "POST", body: "{}" });
      await onUser(result.user);
      setMessage("A fresh start. This browser’s demo has been reset.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel wide-panel">
      <span className="eyebrow">YOUR DEMO SPACE</span>
      <h2>{user ? `Hello, ${user.name}.` : "Your browser demo."}</h2>
      <p>
        No account needed. Missions and progress stay in this browser on this
        device. Clearing site data or private browsing can remove them; they do
        not sync between devices.
      </p>
      {user && (
        <form className="auth-form" onSubmit={submit}>
          <label>
            Display name
            <input
              key={user.name}
              name="name"
              defaultValue={user.name}
              minLength="2"
              maxLength="50"
              required
              autoComplete="nickname"
            />
          </label>
          <button className="primary" disabled={busy}>
            Save profile
          </button>
        </form>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <p role="status">{message}</p>
      <div className="profile-actions">
        <button onClick={download} disabled={busy || !user}>
          Download your progress ↓
        </button>
        <button onClick={reset} disabled={busy}>
          Reset demo
        </button>
      </div>
      <p className="password-note">
        The download is a readable backup. Importing backups is not available
        yet.
      </p>
    </section>
  );
}
