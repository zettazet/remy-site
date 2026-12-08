import React, { useState } from "react";
import DemoProfile from "./DemoProfile.jsx";
import { api, DEMO_MODE } from "./api.js";
export default function Profile(props) {
  return DEMO_MODE ? <DemoProfile {...props} /> : <AccountProfile {...props} />;
}
function AccountProfile({ user, onUser }) {
  const [mode, setMode] = useState("login"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [users, setUsers] = useState(null);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = Object.fromEntries(new FormData(e.currentTarget));
      const result = await api(user ? "/profile" : "/auth/" + mode, {
        method: user ? "PATCH" : "POST",
        body: JSON.stringify(data),
      });
      onUser(result.user);
      setMessage(
        user
          ? "Profile updated."
          : "Welcome home. Your progress will be saved on this server.",
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    setBusy(true);
    try {
      await api("/auth/logout", { method: "POST", body: "{}" });
      onUser(null);
      setUsers(null);
      setMessage("Signed out. See you soon.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function admin(path, options) {
    setBusy(true);
    setError("");
    try {
      if (path) await api(path, options);
      setUsers((await api("/admin/users")).users);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel wide-panel">
      <span className="eyebrow">YOUR OWN LITTLE SPACE</span>
      <h2>{user ? `Hello, ${user.name}.` : "Good things begin here."}</h2>
      <p>
        {user
          ? "A home for your goals, your progress, and your companion."
          : "Sign in to keep your little wins safe. Guest mode is a preview; create an account to save missions."}
      </p>
      {!user && (
        <div className="auth-tabs">
          <button
            aria-pressed={mode === "login"}
            onClick={() => {
              setMode("login");
              setError("");
            }}
          >
            Sign in
          </button>
          <button
            aria-pressed={mode === "register"}
            onClick={() => {
              setMode("register");
              setError("");
            }}
          >
            Create account
          </button>
        </div>
      )}
      <form className="auth-form" onSubmit={submit}>
        {(user || mode === "register") && (
          <label>
            Display name
            <input
              key={user?.id || "new"}
              name="name"
              defaultValue={user?.name || ""}
              minLength="2"
              maxLength="50"
              autoComplete="nickname"
              required
            />
          </label>
        )}
        {!user && (
          <>
            <label>
              Email
              <input
                name="email"
                type="email"
                autoComplete="email"
                maxLength="254"
                required
              />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                autoComplete={
                  mode === "register" ? "new-password" : "current-password"
                }
                minLength={mode === "register" ? 10 : 1}
                maxLength="128"
                required
              />
            </label>
            {mode === "register" && (
              <p className="password-note">
                Use at least 10 characters. The first account is the site
                administrator.
              </p>
            )}
          </>
        )}
        <button className="primary" disabled={busy}>
          {busy
            ? "One moment…"
            : user
              ? "Save profile"
              : mode === "register"
                ? "Create your account ↗"
                : "Welcome back ↗"}
        </button>
      </form>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <p role="status">{message}</p>
      {user && (
        <div className="profile-actions">
          <button onClick={logout} disabled={busy}>
            Sign out
          </button>
          <a href="/api/profile/export" download>
            Download your progress ↓
          </a>
          {user.role === "admin" && (
            <button onClick={() => admin()} disabled={busy}>
              Manage accounts
            </button>
          )}
        </div>
      )}
      {users && (
        <section>
          <h3>Account administration</h3>
          <p>
            The first registered user manages account access and mission
            content.
          </p>
          <div className="admin-table">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <th scope="row">
                      {u.name}
                      <small className="admin-email">{u.email}</small>
                    </th>
                    <td>{u.role}</td>
                    <td>{u.disabled ? "Disabled" : "Active"}</td>
                    <td>
                      {u.id !== user.id && (
                        <button
                          disabled={busy}
                          onClick={() =>
                            admin("/admin/users/" + u.id, {
                              method: "PATCH",
                              body: JSON.stringify({ disabled: !u.disabled }),
                            })
                          }
                        >
                          {u.disabled ? "Enable" : "Disable"}
                        </button>
                      )}
                      <button
                        disabled={busy}
                        onClick={() => {
                          if (
                            window.confirm(
                              `Delete all missions for ${u.name}? This cannot be undone.`,
                            )
                          )
                            admin("/admin/users/" + u.id + "/missions", {
                              method: "DELETE",
                              body: "{}",
                            });
                        }}
                      >
                        Clear missions
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </section>
  );
}
