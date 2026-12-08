import { randomUUID } from "node:crypto";
import {
  normalizeDeadline,
  DEFAULT_XP,
  validMission,
  missionTotals,
} from "../../shared/missionRules.js";
import { listMissions } from "../store.js";
const validationMessage =
  "Check title (3–100 characters), category, notes, deadline and XP reward (1–1000 whole points).";
export function mountMissions(app, { db, requireUser }) {
  app.get("/api/missions", requireUser, (req, res) =>
    res.json({ missions: listMissions(db, req.user.id) }),
  );
  app.post("/api/missions", requireUser, (req, res) => {
    const {
      title,
      category,
      notes = "",
      due,
      xp = DEFAULT_XP,
    } = req.body || {};
    if (!validMission({ title, category, notes, due, xp }))
      return res.status(400).json({ error: validationMessage });
    if (listMissions(db, req.user.id).length >= 500)
      return res.status(400).json({
        error:
          "Your journal is full (500 missions). Remove old missions first.",
      });
    const id = randomUUID();
    db.prepare(
      "INSERT INTO missions(id,user_id,title,category,notes,due,xp,created) VALUES(?,?,?,?,?,?,?,?)",
    ).run(
      id,
      req.user.id,
      title.trim(),
      category,
      notes,
      normalizeDeadline(due),
      xp,
      new Date().toISOString(),
    );
    res.status(201).json({
      mission: listMissions(db, req.user.id).find((m) => m.id === id),
    });
  });
  app.patch("/api/missions/:id", requireUser, (req, res) => {
    const body = req.body || {};
    const allowed = ["done", "title", "category", "notes", "due", "xp"];
    if (
      !Object.keys(body).length ||
      Object.keys(body).some((key) => !allowed.includes(key)) ||
      (Object.hasOwn(body, "done") && typeof body.done !== "boolean")
    ) {
      return res
        .status(400)
        .json({ error: "Provide mission fields or a boolean done value." });
    }
    const mission = db
      .prepare("SELECT * FROM missions WHERE id=? AND user_id=?")
      .get(req.params.id, req.user.id);
    if (!mission) return res.status(404).json({ error: "Mission not found." });
    const next = { ...mission, ...body };
    if (!validMission(next))
      return res.status(400).json({ error: validationMessage });
    const done = Object.hasOwn(body, "done") ? body.done : !!mission.done;
    const previousXp = missionTotals(listMissions(db, req.user.id)).xp;
    const unlocked = [];
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare(
        "UPDATE missions SET done=?,completed_at=?,title=?,category=?,notes=?,due=?,xp=? WHERE id=?",
      ).run(
        done ? 1 : 0,
        done
          ? mission.done
            ? mission.completed_at
            : new Date().toISOString()
          : null,
        next.title.trim(),
        next.category,
        next.notes,
        normalizeDeadline(next.due),
        next.xp,
        mission.id,
      );
      const currentXp = missionTotals(listMissions(db, req.user.id)).xp;
      if (previousXp < 900 && currentXp >= 900) {
        const earned = db
          .prepare(
            "INSERT OR IGNORE INTO milestones(user_id,name,earned_at) VALUES(?,?,?)",
          )
          .run(req.user.id, "level10", new Date().toISOString());
        if (earned.changes) unlocked.push("level10");
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    res.json({
      mission: listMissions(db, req.user.id).find((m) => m.id === mission.id),
      unlocked,
    });
  });
  app.delete("/api/missions/:id", requireUser, (req, res) => {
    const result = db
      .prepare("DELETE FROM missions WHERE id=? AND user_id=?")
      .run(req.params.id, req.user.id);
    if (!result.changes)
      return res.status(404).json({ error: "Mission not found." });
    res.status(204).end();
  });
}
