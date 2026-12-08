export const DEFAULT_XP = 25;
export const MAX_XP = 1000;
export function missionXp(mission) {
  return Number.isInteger(mission.xp) && mission.xp >= 1 && mission.xp <= MAX_XP
    ? mission.xp
    : DEFAULT_XP;
}
export function normalizeDeadline(value) {
  if (typeof value !== "string") return null;
  const candidate = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value + "T23:59:59.999Z"
    : value;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(candidate))
    return null;
  const time = Date.parse(candidate);
  return Number.isFinite(time) && new Date(time).toISOString() === candidate
    ? candidate
    : null;
}
export function isOverdue(mission, now = Date.now()) {
  const due = normalizeDeadline(mission.due);
  return !mission.done && due !== null && Date.parse(due) <= now;
}
export function missionTotals(missions, now = Date.now()) {
  const completed = missions.filter((m) => m.done);
  const missed = missions.filter((m) => isOverdue(m, now));
  const xp = completed.reduce((sum, m) => sum + missionXp(m), 0);
  const missedXp = missed.reduce((sum, m) => sum + missionXp(m), 0);
  return {
    completed: completed.length,
    total: missions.length,
    xp,
    level: Math.floor(xp / 100) + 1,
    overdue: missed.length,
    wellbeing:
      Math.round(Math.max(0, Math.min(100, 50 + (xp - missedXp) * 0.4)) * 10) /
      10,
  };
}
export function localDeadlineValue(value) {
  const date = new Date(normalizeDeadline(value) || value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
export function formatDeadline(value) {
  const due = normalizeDeadline(value);
  return due
    ? new Date(due).toLocaleString([], {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : value;
}

export function validMission({ title, category, notes, due, xp }) {
  return (
    typeof title === "string" &&
    title.trim().length >= 3 &&
    title.length <= 100 &&
    ["Mind", "Body", "Life"].includes(category) &&
    typeof notes === "string" &&
    notes.length <= 500 &&
    normalizeDeadline(due) !== null &&
    Number.isInteger(xp) &&
    xp >= 1 &&
    xp <= MAX_XP
  );
}
export function missionStatistics(missions, now = Date.now()) {
  const totals = missionTotals(missions, now);
  const today = new Date(now).toISOString().slice(0, 10);
  const days = new Set(
    missions
      .filter((m) => m.done)
      .map((m) => m.completed_at?.slice(0, 10))
      .filter(Boolean),
  );
  let streak = 0;
  const day = new Date(today + "T12:00:00Z");
  if (!days.has(today)) day.setUTCDate(day.getUTCDate() - 1);
  while (days.has(day.toISOString().slice(0, 10))) {
    streak++;
    day.setUTCDate(day.getUTCDate() - 1);
  }
  return { ...totals, streak };
}
