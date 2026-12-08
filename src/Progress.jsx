import { missionTotals, missionXp } from "../shared/missionRules.js";
import React, { useEffect, useState } from "react";
import { api, DEMO_MODE } from "./api.js";
export default function Progress({ user, missions, now }) {
  const [stats, setStats] = useState(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false);
  async function load() {
    if (!user) return;
    setLoading(true);
    setError("");
    try {
      setStats(await api("/stats"));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
  }, [user?.id]);
  const data = { ...(stats || { streak: 0 }), ...missionTotals(missions, now) };
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - 6 + i);
    const date = d.toISOString().slice(0, 10);
    return {
      date,
      label: d.toLocaleDateString("en", { weekday: "short", timeZone: "UTC" }),
      count: missions.filter((m) => m.done && m.completed_at?.startsWith(date))
        .length,
    };
  });
  const max = Math.max(3, ...days.map((d) => d.count));
  return (
    <section className="panel wide-panel" aria-busy={loading}>
      <span className="eyebrow">A RECORD OF YOUR SMALL WINS</span>
      <h2>Your progress, at your pace.</h2>
      <p>
        {user
          ? "Not a race. A reminder of how far you have come."
          : DEMO_MODE
            ? "Allow browser storage to keep your demo progress."
            : "Sign in to start a persistent progress journal."}
      </p>
      {error && (
        <p role="alert" className="error">
          {error}{" "}
          <button className="text-button" onClick={load}>
            Try again
          </button>
        </p>
      )}
      {loading && <p role="status">Gathering your little wins…</p>}
      <div className="stat-grid">
        <div>
          <b>{data.completed}</b>
          <p>Completed missions</p>
        </div>
        <div>
          <b>{data.xp}</b>
          <p>Experience points</p>
        </div>
        <div>
          <b>{data.wellbeing}%</b>
          <p>Wellbeing</p>
        </div>
        <div>
          <b>{data.streak}</b>
          <p>Day streak</p>
        </div>
      </div>
      <section className="activity">
        <h3>Seven days of small steps</h3>
        <p>Completed missions per day · UTC</p>
        <div
          className="activity-chart"
          role="img"
          aria-label={days
            .map((d) => `${d.label}: ${d.count} completed`)
            .join(", ")}
        >
          {days.map((d) => (
            <div key={d.date}>
              <small>{d.count}</small>
              <div className="bar-track">
                <i
                  style={{ height: Math.max(3, (d.count / max) * 100) + "%" }}
                />
              </div>
              <span>{d.label}</span>
            </div>
          ))}
        </div>
      </section>
      <table>
        <caption>Your mission journal</caption>
        <thead>
          <tr>
            <th scope="col">Mission</th>
            <th scope="col">Category</th>
            <th scope="col">Status</th>
            <th scope="col">XP</th>
          </tr>
        </thead>
        <tbody>
          {missions.map((m) => (
            <tr key={m.id}>
              <th scope="row">{m.title}</th>
              <td>{m.category}</td>
              <td>{m.done ? "Complete" : "In progress"}</td>
              <td>{m.done ? missionXp(m) : 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {missions.length === 0 && (
        <p className="empty">
          Your first win is still ahead of you. Start with something small.
        </p>
      )}
    </section>
  );
}
