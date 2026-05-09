import { app, db, migrate, storage } from "flingit";

const SKILL_TEMPLATE = [
  "---",
  "name: hostr",
  "description: Publish HTML or other static files at https://hostr.flingit.run/{{username}}/<path>. Use when the user wants to share, host, or get a public URL for a file.",
  "---",
  "",
  "# hostr",
  "",
  "Publish to `https://hostr.flingit.run/{{username}}/<path>`. Anyone can GET; only you can POST.",
  "",
  "```bash",
  "curl -X POST \\",
  "  -H \"Authorization: Bearer {{token}}\" \\",
  "  -H \"Content-Type: text/html\" \\",
  "  --data-binary @file.html \\",
  "  \"https://hostr.flingit.run/{{username}}/<path>\"",
  "```",
  "",
  "- Always set `Content-Type` to match the file. Use `--data-binary @file` to preserve bytes.",
  "- Re-POSTing to a path overwrites it — there is no overwrite check.",
  "- For folder-style URLs, upload `<path>/index.html`; it serves at both `/<path>` and `/<path>/`.",
  "",
].join("\n");

migrate("001_users_and_uploads", async () => {
  await db.prepare(`
    CREATE TABLE IF NOT EXISTS users (
      name TEXT PRIMARY KEY,
      api_key TEXT NOT NULL UNIQUE,
      created_at TEXT DEFAULT (datetime('now'))
    )
  `).run();
  await db.prepare(`
    CREATE TABLE IF NOT EXISTS uploads (
      path TEXT PRIMARY KEY,
      user_name TEXT NOT NULL,
      content_type TEXT NOT NULL,
      size INTEGER NOT NULL,
      uploaded_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `).run();
  await db.prepare(
    `CREATE INDEX IF NOT EXISTS idx_uploads_user ON uploads(user_name)`,
  ).run();
});

migrate("002_timestamps", async () => {
  const cols = await db
    .prepare("PRAGMA table_info(uploads)")
    .all<{ name: string }>();
  const colNames = new Set((cols.results || []).map((r) => r.name));
  if (!colNames.has("created_at")) {
    await db
      .prepare("ALTER TABLE uploads ADD COLUMN created_at TEXT")
      .run();
    if (colNames.has("uploaded_at")) {
      await db
        .prepare(
          "UPDATE uploads SET created_at = uploaded_at WHERE created_at IS NULL",
        )
        .run();
    } else {
      await db
        .prepare(
          "UPDATE uploads SET created_at = datetime('now') WHERE created_at IS NULL",
        )
        .run();
    }
  }
  if (!colNames.has("modified_at")) {
    await db
      .prepare("ALTER TABLE uploads ADD COLUMN modified_at TEXT")
      .run();
    await db
      .prepare(
        "UPDATE uploads SET modified_at = created_at WHERE modified_at IS NULL",
      )
      .run();
  }
});

function normalizePath(raw: string): string | null {
  let s = decodeURIComponent(raw).replace(/\/+/g, "/");
  if (s.startsWith("/")) s = s.slice(1);
  while (s.endsWith("/")) s = s.slice(0, -1);
  if (!s) return "";
  for (const seg of s.split("/")) {
    if (seg === "" || seg === "." || seg === "..") return null;
  }
  return s;
}

function bearerToken(auth: string | undefined): string | null {
  if (!auth) return null;
  const m = auth.match(/^Bearer\s+(\S+)$/i);
  return m ? m[1] : null;
}

app.get("/SKILL.md", async (c) => {
  const apiKey = bearerToken(c.req.header("authorization"));
  if (!apiKey) {
    return c.json({ error: "Missing Authorization: Bearer <api_key>" }, 401);
  }
  const user = await db
    .prepare("SELECT name FROM users WHERE api_key = ?")
    .bind(apiKey)
    .first<{ name: string }>();
  if (!user) return c.json({ error: "Invalid API key" }, 401);

  const md = SKILL_TEMPLATE.replaceAll("{{username}}", user.name).replaceAll(
    "{{token}}",
    apiKey,
  );
  return c.text(md, 200, { "Content-Type": "text/markdown; charset=utf-8" });
});

app.post("*", async (c) => {
  const url = new URL(c.req.url);
  if (url.pathname.startsWith("/api/")) return c.notFound();

  const apiKey = bearerToken(c.req.header("authorization"));
  if (!apiKey) {
    return c.json({ error: "Missing Authorization: Bearer <api_key>" }, 401);
  }
  const user = await db
    .prepare("SELECT name FROM users WHERE api_key = ?")
    .bind(apiKey)
    .first<{ name: string }>();
  if (!user) return c.json({ error: "Invalid API key" }, 401);

  const path = normalizePath(url.pathname);
  if (path === null) return c.json({ error: "Invalid path" }, 400);
  if (!path) return c.json({ error: "Path required" }, 400);

  const firstSegment = path.split("/")[0];
  if (firstSegment !== user.name) {
    return c.json({ error: `Path must start with /${user.name}` }, 403);
  }

  const contentType =
    c.req.header("content-type") || "application/octet-stream";
  const stream = c.req.raw.body;
  if (!stream) return c.json({ error: "Empty body" }, 400);

  const result = await storage.put(path, stream, { contentType });

  await db
    .prepare(
      `INSERT INTO uploads (path, user_name, content_type, size, created_at, modified_at)
       VALUES (?, ?, ?, ?, datetime('now'), datetime('now'))
       ON CONFLICT(path) DO UPDATE SET
         user_name = excluded.user_name,
         content_type = excluded.content_type,
         size = excluded.size,
         modified_at = datetime('now')`,
    )
    .bind(path, user.name, contentType, result.size)
    .run();

  return c.json({
    ok: true,
    path: "/" + path,
    contentType,
    size: result.size,
  });
});

app.get("*", async (c) => {
  const url = new URL(c.req.url);
  if (url.pathname.startsWith("/api/")) return c.notFound();

  const path = normalizePath(url.pathname);
  if (path === null) return c.notFound();

  let file = path ? await storage.get(path) : null;
  if (!file) {
    const indexKey = path ? `${path}/index.html` : "index.html";
    file = await storage.get(indexKey);
  }
  if (!file) return c.notFound();

  return new Response(file.body, {
    headers: {
      "Content-Type": file.contentType || "application/octet-stream",
      "Content-Length": String(file.size),
    },
  });
});
