import {
  missionTotals,
  missionXp,
  isOverdue,
  localDeadlineValue,
  formatDeadline,
} from "../shared/missionRules.js";
import React, { useEffect, useState, useRef, useCallback } from "react";
import { NavLink, Routes, Route, Link, useLocation } from "react-router-dom";
import Weather from "./Weather.jsx";
import { api, DEMO_MODE } from "./api.js";
import Profile from "./Profile.jsx";
import Companion from "./Companion.jsx";
import Progress from "./Progress.jsx";
import { getMissionMood } from "./companionMood.js";
function Icon({ children }) {
  return (
    <span className="icon" aria-hidden="true">
      {children}
    </span>
  );
}
export default function App() {
  const isSanctuary = useLocation().pathname === "/";
  const [missions, setMissions] = useState([]),
    [filter, setFilter] = useState("All"),
    [showForm, setShowForm] = useState(false),
    [editing, setEditing] = useState(null),
    [notice, setNotice] = useState(""),
    [user, setUser] = useState(null),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [problem, setProblem] = useState(""),
    [soundReady, setSoundReady] = useState(false),
    [soundEnabled, setSoundEnabled] = useState(true),
    [celebration, setCelebration] = useState(0),
    [missionAdded, setMissionAdded] = useState({ serial: 0, category: null }),
    [levelTenPending, setLevelTenPending] = useState(false),
    [dialogue, setDialogue] = useState(null),
    [interaction, setInteraction] = useState(0),
    [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const noticeTimer = useRef(null);
  const showNotice = useCallback((message) => {
    clearTimeout(noticeTimer.current);
    setNotice(message);
    if (message) noticeTimer.current = setTimeout(() => setNotice(""), 3000);
  }, []);
  useEffect(() => () => clearTimeout(noticeTimer.current), []);
  useEffect(() => {
    if (!problem || showForm) return;
    const timer = setTimeout(() => setProblem(""), 3000);
    return () => clearTimeout(timer);
  }, [problem, showForm]);
  const clearLevelTenPending = useCallback(() => setLevelTenPending(false), []);
  const missionMood = {
    ...getMissionMood(missions, user?.created, now),
    ready: !loading,
  };
  function onForecastInteraction() {
    setInteraction((value) => value + 1);
  }
  const dialogRef = useRef(null);
  useEffect(() => {
    if (!showForm) return;
    const previous = document.activeElement;
    dialogRef.current?.showModal();
    return () => {
      dialogRef.current?.close();
      previous?.focus();
    };
  }, [showForm]);
  const { completed: done, xp, wellbeing } = missionTotals(missions, now);
  async function refresh() {
    setLoading(true);
    setProblem("");
    try {
      const result = await api("/auth/me");
      setUser(result.user);
      setMissions(result.user ? (await api("/missions")).missions : []);
    } catch (e) {
      setProblem(e.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    refresh();
    if (!DEMO_MODE) return;
    const sync = (event) => {
      if (event.key === "remy-demo-v1" || event.key === null) refresh();
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  async function onUser(next) {
    setLevelTenPending(false);
    setLoading(true);
    setUser(next);
    setMissions([]);
    setProblem("");
    try {
      if (next) setMissions((await api("/missions")).missions);
    } catch (e) {
      setProblem(e.message);
    } finally {
      setLoading(false);
    }
  }
  async function remove(m) {
    if (busy) return;
    setBusy(true);
    setProblem("");
    try {
      await api("/missions/" + m.id, { method: "DELETE", body: "{}" });
      setMissions((current) => current.filter((x) => x.id !== m.id));
      showNotice("Mission removed. There is always room for a new beginning.");
    } catch (e) {
      setProblem(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function complete(m) {
    if (busy) return;
    setBusy(true);
    setProblem("");
    try {
      const result = await api("/missions/" + m.id, {
        method: "PATCH",
        body: JSON.stringify({ done: !m.done }),
      });
      setMissions((current) =>
        current.map((x) => (x.id === m.id ? result.mission : x)),
      );
      if (!m.done) setCelebration((value) => value + 1);
      if (result.unlocked?.includes("level10")) setLevelTenPending(true);
      showNotice(
        m.done
          ? "Mission reopened."
          : `A little win! +${missionXp(result.mission)} XP for your journey.`,
      );
    } catch (e) {
      setProblem(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function add(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setProblem("");
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const localTime = data.due + "T" + data.dueTime;
      const due = new Date(localTime);
      if (localDeadlineValue(due.toISOString()) !== localTime)
        throw new Error("Choose a valid local deadline time.");
      data.due = due.toISOString();
      data.xp = Number(data.xp);
      delete data.dueTime;
      const result = await api(
        editing ? "/missions/" + editing.id : "/missions",
        {
          method: editing ? "PATCH" : "POST",
          body: JSON.stringify(data),
        },
      );
      setMissions((current) =>
        editing
          ? current.map((m) => (m.id === editing.id ? result.mission : m))
          : [result.mission, ...current],
      );
      if (!editing)
        setMissionAdded((value) => ({
          serial: value.serial + 1,
          category: result.mission.category,
        }));
      if (result.unlocked?.includes("level10")) setLevelTenPending(true);
      setShowForm(false);
      showNotice(
        editing ? "Mission updated." : "Your next little adventure is ready.",
      );
    } catch (e) {
      setProblem(e.message);
    } finally {
      setBusy(false);
    }
  }
  function openForm() {
    if (!user) {
      showNotice(
        DEMO_MODE
          ? "Open Your space to check or reset this browser’s demo storage."
          : "Sign in or create an account from Your space to save your missions.",
      );
      return;
    }
    setEditing(null);
    setProblem("");
    setShowForm(true);
  }
  function editMission(mission) {
    setEditing(mission);
    setProblem("");
    setShowForm(true);
  }
  const deadlineValue = localDeadlineValue(
    editing?.due ||
      new Date(new Date(now).setHours(23, 59, 0, 0)).toISOString(),
  );
  const missionList = (
    <>
      <div className="section-title">
        <h2>
          Your missions{" "}
          <span className="count">
            {missions.filter((m) => !m.done).length}
          </span>
        </h2>
        <button className="text-button" onClick={openForm}>
          ＋
        </button>
      </div>
      <div className="tabs" aria-label="Filter missions">
        {["All", "Mind", "Body", "Life"].map((f) => (
          <button
            key={f}
            className={filter === f ? "selected" : ""}
            onClick={() => setFilter(f)}
            aria-pressed={filter === f}
          >
            {f}
          </button>
        ))}
      </div>
      <div className="mission-list">
        {missions
          .filter((m) => filter === "All" || m.category === filter)
          .map((m) => (
            <article
              className={"mission " + (m.done ? "completed" : "")}
              key={m.id}
            >
              <button
                className="check"
                aria-label={`${m.done ? "Reopen" : "Complete"} ${m.title}`}
                aria-pressed={m.done}
                disabled={busy}
                onClick={() => complete(m)}
              >
                {m.done ? "✓" : ""}
              </button>
              <div>
                <span className={"tag " + m.category.toLowerCase()}>
                  {m.category}
                </span>
                <h3>{m.title}</h3>
                <p>{m.notes}</p>
                <small>
                  {m.done
                    ? "Completed · lovely work"
                    : isOverdue(m, now)
                      ? "Overdue · " + formatDeadline(m.due)
                      : formatDeadline(m.due)}{" "}
                  <span>✧ {missionXp(m)} XP</span>
                </small>
              </div>
              <div className="mission-actions">
                <button
                  className="text-button"
                  aria-label={`Edit ${m.title}`}
                  disabled={busy}
                  onClick={() => editMission(m)}
                >
                  ✎
                </button>
                <button
                  className="delete"
                  aria-label={`Delete ${m.title}`}
                  disabled={busy}
                  onClick={() => remove(m)}
                >
                  ×
                </button>
              </div>
            </article>
          ))}
        {missions.length > 0 &&
          !missions.some((m) => filter === "All" || m.category === filter) && (
            <p className="empty">
              No {filter.toLowerCase()} missions yet. A little room for
              something new.
            </p>
          )}
        {missions.length === 0 && (
          <div className="empty-state">
            <span>⚑</span>
            <h3>
              {loading
                ? "Finding your little adventures…"
                : "Your next chapter is unwritten."}
            </h3>
            <p>
              {user || DEMO_MODE
                ? "Start small. A walk, a page, a moment for yourself. Every mission is a little promise to grow."
                : "A walk. A page. A moment for yourself. Create an account to start your own collection of little wins."}
            </p>
            {!user && !loading && (
              <Link to="/profile" className="guest-cta">
                {DEMO_MODE ? "Open your demo space ↗" : "Begin your journey ↗"}
              </Link>
            )}
          </div>
        )}
      </div>
      <button className="add-mission" onClick={openForm}>
        ＋ Add a new mission
      </button>
    </>
  );
  return (
    <div className={isSanctuary ? "app-shell sanctuary-page" : "app-shell"}>
      <a href="#main" className="skip">
        Skip to content
      </a>
      {DEMO_MODE && (
        <div className="demo-banner" role="note">
          Demo · saved only in this browser.{" "}
          <Link to="/profile">Your space & backup ↗</Link>
        </div>
      )}
      <header className="topbar">
        <Link to="/" className="brand">
          <img
            className="brand-symbol"
            src="/assets/remy-hat.png"
            alt=""
            aria-hidden="true"
          />{" "}
          remy
          <span className="brand-dot">.</span>
        </Link>
        <nav aria-label="Main navigation">
          <NavLink to="/" end>
            <Icon>⌂</Icon>Sanctuary
          </NavLink>
          <NavLink to="/missions">
            <Icon>⚑</Icon>Missions
          </NavLink>
          <NavLink to="/stats">
            <Icon>▥</Icon>Progress
          </NavLink>
        </nav>
        <Link to="/profile" className="account-link">
          <span className="avatar-small">{user?.name?.[0] || "Y"}</span>
          <span>
            {user?.name || "Your space"}
            <small>
              {user
                ? "View profile"
                : DEMO_MODE
                  ? "Demo settings"
                  : "Sign in / register"}
            </small>
          </span>
          <span>⌄</span>
        </Link>
      </header>
      <main id="main">
        <h1 className="sr-only">
          {isSanctuary ? "Your sanctuary" : "Your Remy space"}
        </h1>
        <Routes>
          <Route
            path="/"
            element={
              <div className="dashboard">
                <aside className="left-column">
                  <section className="panel profile-card">
                    <div className="profile-top">
                      <span className="avatar-large">
                        {user?.name?.[0] || "Y"}
                      </span>
                      <span className="level">
                        LVL {Math.floor(xp / 100) + 1}
                      </span>
                    </div>
                    <h2>{user?.name || "Little dreamer"}</h2>
                    <p>Every adventure starts small.</p>
                    <div className="xp-label">
                      <span>Your next chapter</span>
                      <b>{xp % 100} / 100 XP</b>
                    </div>
                    <progress value={xp % 100} max="100" />
                    <Link to="/profile" className="quiet-link">
                      Your profile <span>↗</span>
                    </Link>
                  </section>
                  <section className="panel stats-card">
                    <h2>The little things add up</h2>
                    <div className="mini-stat">
                      <span className="stat-icon">⚑</span>
                      <div>
                        <b>{done}</b>
                        <small>Missions completed</small>
                      </div>
                    </div>
                    <div className="mini-stat">
                      <span className="stat-icon lilac">✧</span>
                      <div>
                        <b>{xp}</b>
                        <small>Experience earned</small>
                      </div>
                    </div>
                    <div className="mini-stat">
                      <span className="stat-icon peach">♡</span>
                      <div>
                        <b>{wellbeing}%</b>
                        <small>Companion wellbeing</small>
                      </div>
                    </div>
                    <Link to="/stats" className="quiet-link">
                      See your progress <span>↗</span>
                    </Link>
                  </section>
                  <section
                    className="dialogue-slot"
                    aria-label="Rem dialogue"
                    aria-live="polite"
                    aria-atomic="true"
                  >
                    {dialogue?.text && (
                      <div className="dialogue-cloud">
                        <span className="dialogue-speaker">Rem</span>
                        <p>{dialogue.text}</p>
                      </div>
                    )}
                  </section>
                </aside>
                <section className="sanctuary">
                  <div className="sanctuary-top">
                    <span>
                      <i className="live-dot" /> YOUR SANCTUARY
                    </span>
                    <span className="pill">
                      ♡{" "}
                      {missionMood.sad ? "Needs a little care" : "Feeling good"}
                    </span>
                  </div>
                  <div className="companion-space">
                    <div className="orbit orbit-one" />
                    <div className="orbit orbit-two" />
                    <span className="floating-leaf leaf-one">✧</span>
                    <span className="floating-leaf leaf-two">✦</span>
                    <Companion
                      missionMood={missionMood}
                      interaction={interaction}
                      celebration={celebration}
                      missionAdded={missionAdded}
                      levelTenPending={levelTenPending}
                      onLevelTenQueued={clearLevelTenPending}
                      onDialogue={setDialogue}
                      onAudioError={showNotice}
                      onSoundReady={setSoundReady}
                      soundEnabled={soundEnabled}
                    />
                    <div className="ground" />
                  </div>
                  <div className="companion-name">
                    <span className="eyebrow">YOUR COMPANION</span>
                    <h2>
                      A moment with Rem<span>✦</span>
                    </h2>
                    <p>Small steps. A happier companion.</p>
                  </div>
                  <div className="wellbeing">
                    <span>♡ Wellbeing</span>
                    <div className="wellbeing-track">
                      <i style={{ width: wellbeing + "%" }} />
                    </div>
                    <b>{wellbeing}%</b>
                  </div>
                  <div className="sanctuary-foot">
                    <span>✧ {done} little wins collected</span>
                    <button
                      className="text-button"
                      data-sound-toggle="true"
                      aria-pressed={soundEnabled}
                      onClick={() =>
                        soundReady
                          ? setSoundEnabled(!soundEnabled)
                          : showNotice(
                              "Rem’s voice will be available when you add the audio assets.",
                            )
                      }
                    >
                      {soundReady
                        ? soundEnabled
                          ? "♫ Sound on"
                          : "♫ Sound off"
                        : "♫ Sound coming soon"}
                    </button>
                  </div>
                </section>
                <aside className="right-column">
                  <section className="panel missions-panel">
                    {missionList}
                  </section>
                  <Weather onInteract={onForecastInteraction} />
                </aside>
              </div>
            }
          />
          <Route
            path="/missions"
            element={
              <section className="panel wide-panel">{missionList}</section>
            }
          />
          <Route
            path="/stats"
            element={<Progress user={user} missions={missions} now={now} />}
          />
          <Route
            path="/profile"
            element={<Profile user={user} onUser={onUser} />}
          />
          <Route
            path="*"
            element={
              <section className="panel wide-panel">
                <h2>A little off the path.</h2>
                <Link to="/">Back to your sanctuary</Link>
              </section>
            }
          />
        </Routes>
        <p className="notice" role="status">
          {notice}
        </p>
        {problem && !showForm && (
          <div role="alert" className="error">
            {problem}{" "}
            <button className="text-button" onClick={refresh}>
              Try again
            </button>
          </div>
        )}
      </main>
      <footer>
        <Link to="/" className="brand">
          remy.
        </Link>
        <span>A little progress. A little magic. Every day.</span>
        <small>Unofficial fan project · Made for small beginnings</small>
      </footer>
      {showForm && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowForm(false);
          }}
        >
          <dialog
            ref={dialogRef}
            onCancel={() => setShowForm(false)}
            aria-labelledby="mission-heading"
          >
            <button
              className="close"
              aria-label="Close mission form"
              onClick={() => setShowForm(false)}
            >
              ×
            </button>
            <span className="eyebrow">ONE SMALL STEP</span>
            <h2 id="mission-heading">
              {editing ? "Edit your mission." : "A new little adventure."}
            </h2>
            <form key={editing?.id || "new"} onSubmit={add}>
              <label>
                What would you like to do?
                <input
                  name="title"
                  defaultValue={editing?.title || ""}
                  placeholder="e.g. Read for 20 minutes"
                  minLength="3"
                  maxLength="100"
                  required
                  autoFocus
                />
              </label>
              <div className="form-row">
                <label>
                  Category
                  <select
                    name="category"
                    defaultValue={editing?.category || "Mind"}
                  >
                    <option>Mind</option>
                    <option>Body</option>
                    <option>Life</option>
                  </select>
                </label>
                <label>
                  Target date
                  <input
                    type="date"
                    name="due"
                    defaultValue={deadlineValue.slice(0, 10)}
                    required
                  />
                </label>
              </div>
              <div className="form-row">
                <label>
                  Deadline time (local)
                  <input
                    type="time"
                    name="dueTime"
                    step="60"
                    defaultValue={deadlineValue.slice(11)}
                    required
                  />
                </label>
                <label>
                  XP reward
                  <input
                    type="number"
                    name="xp"
                    min="1"
                    max="1000"
                    step="1"
                    defaultValue={editing ? missionXp(editing) : 25}
                    required
                  />
                </label>
              </div>
              <small>
                25 XP = 10 wellbeing points gained or lost. Larger rewards carry
                larger stakes.
              </small>
              <label>
                A little motivation
                <textarea
                  name="notes"
                  defaultValue={editing?.notes || ""}
                  placeholder="Why does this matter to you?"
                  maxLength="500"
                />
              </label>
              {problem && (
                <p className="error" role="alert">
                  {problem}
                </p>
              )}
              <button className="primary" disabled={busy}>
                {editing ? "Save mission" : "Add mission"} <span>↗</span>
              </button>
            </form>
          </dialog>
        </div>
      )}
    </div>
  );
}
