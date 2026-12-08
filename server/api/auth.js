import {
  randomUUID,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { publicUser } from "../store.js";
const scrypt = promisify(scryptCallback);
export function mountAuth(app, { db, requireUser, limitAuth, session }) {
  app.get("/api/health", (req, res) => res.json({ status: "ok" }));
  app.get("/api/auth/me", (req, res) =>
    res.json({ user: publicUser(req.user) }),
  );
  app.post("/api/auth/register", limitAuth, async (req, res, next) => {
    try {
      const { name, email, password } = req.body || {};
      if (
        typeof name !== "string" ||
        name.trim().length < 2 ||
        name.length > 50 ||
        typeof email !== "string" ||
        email.length > 254 ||
        !/^\S+@\S+\.\S+$/.test(email) ||
        typeof password !== "string" ||
        password.length < 10 ||
        password.length > 128
      )
        return res
          .status(400)
          .json({
            error:
              "Use a name (2–50 characters), valid email, and password (10–128 characters).",
          });
      const normalized = email.trim().toLowerCase();
      if (db.prepare("SELECT id FROM users WHERE email=?").get(normalized))
        return res
          .status(409)
          .json({ error: "That email is already registered." });
      const salt = randomBytes(16).toString("hex"),
        hash = (await scrypt(password, salt, 64)).toString("hex");
      const role =
        db.prepare("SELECT COUNT(*) as count FROM users").get().count === 0
          ? "admin"
          : "member";
      const user = {
        id: randomUUID(),
        name: name.trim(),
        email: normalized,
        password: salt + ":" + hash,
        role,
        created: new Date().toISOString(),
      };
      try {
        db.prepare(
          "INSERT INTO users(id,name,email,password,role,created) VALUES(?,?,?,?,?,?)",
        ).run(
          user.id,
          user.name,
          user.email,
          user.password,
          user.role,
          user.created,
        );
      } catch (e) {
        if (e.code?.includes("CONSTRAINT"))
          return res
            .status(409)
            .json({ error: "That email is already registered." });
        throw e;
      }
      res.status(201).json({ user: session(res, user) });
    } catch (e) {
      next(e);
    }
  });
  app.post("/api/auth/login", limitAuth, async (req, res, next) => {
    try {
      const { email, password } = req.body || {};
      if (
        typeof email !== "string" ||
        typeof password !== "string" ||
        password.length > 128
      )
        return res
          .status(400)
          .json({ error: "Enter your email and password." });
      const user = db
        .prepare("SELECT * FROM users WHERE email=?")
        .get(email.trim().toLowerCase());
      const [salt, hash] = (
        user?.password || "0".repeat(32) + ":" + "0".repeat(128)
      ).split(":");
      const actual = await scrypt(password, salt, 64);
      if (
        !user ||
        user.disabled ||
        !timingSafeEqual(actual, Buffer.from(hash, "hex"))
      )
        return res
          .status(401)
          .json({ error: "Email or password is incorrect." });
      res.json({ user: session(res, user) });
    } catch (e) {
      next(e);
    }
  });
  app.post("/api/auth/logout", (req, res) => {
    db.prepare("DELETE FROM sessions WHERE token=?").run(
      req.sessionToken || "",
    );
    res.clearCookie("remy_session", { path: "/" });
    res.json({ ok: true });
  });
}
