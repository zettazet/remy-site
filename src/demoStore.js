import {
  DEFAULT_XP,
  normalizeDeadline,
  validMission,
  missionStatistics,
  missionTotals,
} from "../shared/missionRules.js";
export const DEMO_STORAGE_KEY = "remy-demo-v1";
export function createDemoApi({
  storage,
  now = Date.now,
  randomId = () => crypto.randomUUID(),
}) {
  const fresh = () => ({
    version: 1,
    profile: {
      id: "local-demo",
      name: "Dreamer",
      role: "demo",
      created: new Date(now()).toISOString(),
    },
    missions: [],
    milestones: [],
  });
  function save(state) {
    try {
      storage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
    } catch {
      throw Error(
        "Your browser could not save progress. Allow browser storage or free some space, then retry.",
      );
    }
  }
  function read() {
    let raw;
    try {
      raw = storage.getItem(DEMO_STORAGE_KEY);
    } catch {
      throw Error(
        "Browser storage is unavailable. Allow it to save your demo progress.",
      );
    }
    if (raw === null) {
      const state = fresh();
      save(state);
      return state;
    }
    try {
      const state = JSON.parse(raw);
      if (
        state.version !== 1 ||
        state.profile?.id !== "local-demo" ||
        typeof state.profile.name !== "string" ||
        state.profile.name.length < 2 ||
        state.profile.name.length > 50 ||
        !Number.isFinite(Date.parse(state.profile.created)) ||
        !Array.isArray(state.missions) ||
        state.missions.length > 500 ||
        !Array.isArray(state.milestones) ||
        state.milestones.some((value) => value !== "level10") ||
        state.missions.some(
          (m) =>
            !validMission(m) ||
            typeof m.id !== "string" ||
            typeof m.done !== "boolean" ||
            !Number.isFinite(Date.parse(m.created)) ||
            (m.done && !Number.isFinite(Date.parse(m.completed_at))),
        )
      )
        throw Error();
      state.profile.role = "demo";
      return state;
    } catch {
      throw Error(
        "Saved demo data cannot be read. Open Your space to reset this browser’s demo.",
      );
    }
  }
  return async function request(path, options = {}) {
    const method = (options.method || "GET").toUpperCase();
    if (path === "/demo/reset" && method === "POST") {
      const state = fresh();
      save(state);
      return { user: state.profile };
    }
    const state = read();
    let body = {};
    if (options.body) {
      try {
        body = JSON.parse(options.body);
      } catch {
        throw Error("Invalid mission data.");
      }
    }
    if (path === "/auth/me" && method === "GET") return { user: state.profile };
    if (path === "/profile" && method === "PATCH") {
      if (
        typeof body.name !== "string" ||
        body.name.trim().length < 2 ||
        body.name.length > 50
      )
        throw Error("Name must be 2–50 characters.");
      state.profile.name = body.name.trim();
      save(state);
      return { user: state.profile };
    }
    if (path === "/profile/export" && method === "GET")
      return {
        profile: state.profile,
        missions: state.missions,
        milestones: state.milestones,
      };
    if (path === "/stats" && method === "GET")
      return missionStatistics(state.missions, now());
    if (path === "/missions" && method === "GET")
      return { missions: state.missions };
    if (path === "/missions" && method === "POST") {
      if (state.missions.length >= 500)
        throw Error(
          "Your journal is full (500 missions). Remove old missions first.",
        );
      const mission = {
        title: body.title,
        category: body.category,
        notes: body.notes ?? "",
        due: normalizeDeadline(body.due),
        xp: body.xp ?? DEFAULT_XP,
      };
      if (!validMission(mission))
        throw Error(
          "Check mission title, category, deadline and XP reward (1–1000 whole points).",
        );
      Object.assign(mission, {
        title: mission.title.trim(),
        id: randomId(),
        done: false,
        completed_at: null,
        created: new Date(now()).toISOString(),
      });
      state.missions.unshift(mission);
      save(state);
      return { mission };
    }
    const match = path.match(/^\/missions\/([^/]+)$/);
    if (match) {
      const index = state.missions.findIndex((m) => m.id === match[1]);
      if (index < 0) throw Error("Mission not found.");
      if (method === "DELETE") {
        state.missions.splice(index, 1);
        save(state);
        return null;
      }
      if (method === "PATCH") {
        const allowed = ["done", "title", "category", "notes", "due", "xp"];
        if (
          !Object.keys(body).length ||
          Object.keys(body).some((key) => !allowed.includes(key)) ||
          (Object.hasOwn(body, "done") && typeof body.done !== "boolean")
        )
          throw Error("Provide mission fields or a boolean done value.");
        const old = state.missions[index],
          mission = { ...old, ...body };
        if (!validMission(mission))
          throw Error(
            "Check mission title, category, deadline and XP reward (1–1000 whole points).",
          );
        mission.title = mission.title.trim();
        mission.due = normalizeDeadline(mission.due);
        mission.completed_at = mission.done
          ? old.done
            ? old.completed_at
            : new Date(now()).toISOString()
          : null;
        const before = missionTotals(state.missions, now()).xp;
        state.missions[index] = mission;
        const unlocked = [];
        if (
          before < 900 &&
          missionTotals(state.missions, now()).xp >= 900 &&
          !state.milestones.includes("level10")
        ) {
          state.milestones.push("level10");
          unlocked.push("level10");
        }
        save(state);
        return { mission, unlocked };
      }
    }
    throw Error("This action is unavailable in the browser demo.");
  };
}
let instance;
export function demoApi(path, options) {
  if (!instance) {
    let storage;
    try {
      storage = globalThis.localStorage;
    } catch {
      throw Error(
        "Browser storage is unavailable. Allow it to save your demo progress.",
      );
    }
    instance = createDemoApi({ storage });
  }
  return instance(path, options);
}
