import { listMissions, publicUser, statistics } from "../store.js";
export function mountProfile(app, { db, requireUser }) {
  app.patch("/api/profile", requireUser, (req, res) => {
    const name = req.body?.name;
    if (typeof name !== "string" || name.trim().length < 2 || name.length > 50)
      return res.status(400).json({ error: "Name must be 2–50 characters." });
    db.prepare("UPDATE users SET name=? WHERE id=?").run(
      name.trim(),
      req.user.id,
    );
    res.json({
      user: publicUser(
        db.prepare("SELECT * FROM users WHERE id=?").get(req.user.id),
      ),
    });
  });
  app.get("/api/stats", requireUser, (req, res) =>
    res.json(statistics(listMissions(db, req.user.id))),
  );
  app.get("/api/profile/export", requireUser, (req, res) =>
    res
      .attachment("remy-progress.json")
      .json({
        profile: publicUser(req.user),
        missions: listMissions(db, req.user.id),
      }),
  );
  app.get("/api/admin/users", requireUser, (req, res) => {
    if (req.user.role !== "admin")
      return res.status(403).json({ error: "Administrator access required." });
    res.json({
      users: db
        .prepare("SELECT id,name,email,role,disabled,created FROM users")
        .all(),
    });
  });
  app.patch("/api/admin/users/:id", requireUser, (req, res) => {
    if (req.user.role !== "admin")
      return res.status(403).json({ error: "Administrator access required." });
    if (req.params.id === req.user.id)
      return res
        .status(400)
        .json({ error: "You cannot disable your own account." });
    if (typeof req.body?.disabled !== "boolean")
      return res.status(400).json({ error: "disabled must be a boolean." });
    const r = db
      .prepare("UPDATE users SET disabled=? WHERE id=?")
      .run(req.body.disabled ? 1 : 0, req.params.id);
    if (!r.changes)
      return res.status(404).json({ error: "Account not found." });
    if (req.body.disabled)
      db.prepare("DELETE FROM sessions WHERE user_id=?").run(req.params.id);
    res.json({ ok: true });
  });
  app.delete("/api/admin/users/:id/missions", requireUser, (req, res) => {
    if (req.user.role !== "admin")
      return res.status(403).json({ error: "Administrator access required." });
    db.prepare("DELETE FROM missions WHERE user_id=?").run(req.params.id);
    res.json({ ok: true });
  });
}
