import { mountAuth } from "./api/auth.js";
import { mountMissions } from "./api/missions.js";
import { mountProfile } from "./api/profile.js";
import express from "express";
import { randomBytes, createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { openStore, publicUser, listMissions, statistics } from "./store.js";
const digest = (token) => createHash("sha256").update(token).digest("hex");
export function createApp({ dataDir, distDir = resolve("dist") } = {}) {
  const db = openStore(dataDir),
    app = express();
  app.disable("x-powered-by");
  app.locals.db = db;
  app.use((req, res, next) => {
    res.set({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "same-origin",
      "X-Frame-Options": "DENY",
      "Content-Security-Policy":
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' blob: https://api.open-meteo.com; media-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
    });
    next();
  });
  app.use(express.json({ limit: "32kb" }));
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (["POST", "PATCH", "DELETE", "PUT"].includes(req.method)) {
      const origin = req.get("origin");
      if (origin) {
        try {
          if (new URL(origin).host !== req.get("host"))
            return res
              .status(403)
              .json({ error: "Cross-origin write rejected." });
        } catch {
          return res.status(403).json({ error: "Invalid origin." });
        }
      }
      if (!req.is("application/json"))
        return res.status(415).json({ error: "Use application/json." });
    }
    next();
  });
  app.use((req, res, next) => {
    const raw = req.headers.cookie
      ?.split(";")
      .map((s) => s.trim())
      .find((s) => s.startsWith("remy_session="))
      ?.slice(13);
    req.sessionToken = raw ? digest(raw) : null;
    req.user = req.sessionToken
      ? db
          .prepare(
            "SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token=? AND s.expires>? AND u.disabled=0",
          )
          .get(req.sessionToken, Date.now())
      : null;
    next();
  });
  const requireUser = (req, res, next) =>
    req.user
      ? next()
      : res.status(401).json({ error: "Sign in to save your progress." });
  const attempts = new Map();
  const limitAuth = (req, res, next) => {
    const key = req.ip;
    const now = Date.now();
    let item = attempts.get(key);
    if (!item || item.reset < now) {
      item = { count: 0, reset: now + 15 * 60e3 };
      attempts.set(key, item);
    }
    if (attempts.size > 10000)
      for (const [k, v] of attempts) if (v.reset < now) attempts.delete(k);
    if (++item.count > 30)
      return res
        .status(429)
        .json({ error: "Too many attempts. Try again in 15 minutes." });
    next();
  };
  function session(res, user) {
    db.prepare("DELETE FROM sessions WHERE expires<?").run(Date.now());
    const token = randomBytes(32).toString("hex");
    db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
      digest(token),
      user.id,
      Date.now() + 7 * 86400e3,
    );
    res.cookie("remy_session", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.COOKIE_SECURE === "true",
      maxAge: 7 * 86400e3,
      path: "/",
    });
    return publicUser(user);
  }
  mountAuth(app, { db, requireUser, limitAuth, session });
  mountMissions(app, { db, requireUser });
  mountProfile(app, { db, requireUser });
  app.get("/api/openapi.json", (req, res) =>
    res.sendFile(resolve("docs/openapi.json")),
  );
  app.use("/api", (req, res) =>
    res.status(404).json({ error: "Endpoint not found." }),
  );
  app.use("/labs", express.static(resolve("labs")));
  app.use(express.static(distDir, { index: false }));
  app.get("/{*path}", (req, res, next) => {
    try {
      let html = readFileSync(resolve(distDir, "index.html"), "utf8");
      res.set("Cache-Control", "no-store");
      const isProfile = req.path === "/profile",
        isStats = req.path === "/stats";
      if (isProfile || isStats) {
        const data = req.user
          ? statistics(listMissions(db, req.user.id))
          : null;
        const markup = renderToStaticMarkup(
          React.createElement(
            "aside",
            {
              className: "server-context",
              "aria-label": "Server-rendered account summary",
            },
            React.createElement(
              "span",
              null,
              isProfile
                ? req.user
                  ? `Signed in as ${req.user.name} · ${req.user.role} · Your progress is stored securely on this server.`
                  : "Your progress deserves a home. Register or sign in to save it."
                : data
                  ? `${data.completed} completed · ${data.xp} XP · ${data.streak} day streak`
                  : "Sign in to keep a persistent progress journal.",
            ),
            React.createElement(
              "small",
              null,
              ` · Rendered on the server at ${new Date().toISOString().slice(11, 16)} UTC`,
            ),
          ),
        );
        html = html.replace("</body>", markup + "</body>");
      }
      res
        .status(
          ["/", "/missions", "/profile", "/stats"].includes(req.path)
            ? 200
            : 404,
        )
        .type("html")
        .send(html);
    } catch (e) {
      next(e);
    }
  });
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.type === "entity.parse.failed")
      return res.status(400).json({ error: "Invalid JSON." });
    if (err.type === "entity.too.large")
      return res.status(413).json({ error: "Request is too large." });
    console.error("Request failed:", err.message);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  });
  return app;
}
