import { app, auth, db, migrate, storage } from "flingit";

const ALLOWED_AUTH_DOMAIN = "heyglide.com";

// Only @heyglide.com Google accounts may request publishing tokens.
auth.allow({ domains: [ALLOWED_AUTH_DOMAIN] });

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  "Pragma": "no-cache",
  "Expires": "0",
};

const HOME_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>hostr skill pickup</title>
    <style>
      :root { color-scheme: dark; }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        min-height: 100vh;
        display: grid;
        place-items: center;
        font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        color: #fff;
        background:
          radial-gradient(circle at 20% 20%, #ff7ad9 0 14rem, transparent 28rem),
          radial-gradient(circle at 80% 10%, #5ee7ff 0 12rem, transparent 26rem),
          radial-gradient(circle at 50% 90%, #ffe066 0 10rem, transparent 24rem),
          linear-gradient(135deg, #17112f, #0f172a 55%, #111827);
        overflow: hidden;
      }
      .sparkles {
        position: fixed;
        inset: 0;
        pointer-events: none;
        background-image:
          radial-gradient(circle, rgba(255,255,255,.9) 0 1px, transparent 2px),
          radial-gradient(circle, rgba(255,255,255,.55) 0 1px, transparent 2px);
        background-size: 56px 56px, 91px 91px;
        animation: drift 16s linear infinite;
        opacity: .55;
      }
      @keyframes drift { to { transform: translateY(56px); } }
      main {
        width: min(920px, calc(100vw - 32px));
        padding: 42px;
        border: 1px solid rgba(255,255,255,.22);
        border-radius: 32px;
        background: rgba(15, 23, 42, .72);
        box-shadow: 0 24px 80px rgba(0,0,0,.38), inset 0 1px 0 rgba(255,255,255,.18);
        backdrop-filter: blur(18px);
        position: relative;
      }
      .badge {
        display: inline-flex;
        gap: .5rem;
        align-items: center;
        padding: .45rem .8rem;
        border-radius: 999px;
        background: rgba(255,255,255,.14);
        border: 1px solid rgba(255,255,255,.2);
        font-size: .9rem;
      }
      h1 {
        margin: 22px 0 10px;
        font-size: clamp(2.4rem, 8vw, 5.7rem);
        line-height: .92;
        letter-spacing: -0.07em;
      }
      .lede {
        margin: 0 0 28px;
        color: #dbeafe;
        font-size: clamp(1.05rem, 2.5vw, 1.35rem);
        max-width: 58ch;
      }
      pre {
        margin: 0;
        padding: 24px;
        overflow-x: auto;
        border-radius: 22px;
        border: 1px solid rgba(255,255,255,.18);
        background: #06101f;
        box-shadow: inset 0 0 0 1px rgba(94,231,255,.12);
      }
      code {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
        font-size: clamp(.9rem, 2vw, 1.05rem);
        color: #a7f3d0;
        white-space: pre;
      }
      .hint {
        margin: 18px 0 0;
        color: #fde68a;
      }
      .orb {
        position: absolute;
        right: 28px;
        top: 28px;
        font-size: 4rem;
        animation: bob 2.5s ease-in-out infinite;
      }
      @keyframes bob { 50% { transform: translateY(-10px) rotate(6deg); } }
      .made-with-fling {
        position: fixed;
        left: 16px;
        bottom: 16px;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 7px 11px;
        border-radius: 999px;
        background: rgba(255,255,255,.92);
        color: #64748b;
        text-decoration: none;
        font-size: 12px;
        box-shadow: 0 8px 24px rgba(0,0,0,.18);
      }
    </style>
  </head>
  <body>
    <div class="sparkles"></div>
    <main>
      <div class="orb" aria-hidden="true">🚀</div>
      <div class="badge">✨ hostr skill pickup zone</div>
      <h1>Grab your publishing spell.</h1>
      <p class="lede">Run this with your hostr API token to download your personalized <strong>SKILL.md</strong>.</p>
      <pre><code>curl -H "Authorization: Bearer YOUR_HOSTR_API_TOKEN" \
  https://hostr.flingit.run/SKILL.md</code></pre>
      <p class="hint">Replace <strong>YOUR_HOSTR_API_TOKEN</strong> with the real token. Magic responsibly. 🪄</p>
    </main>
    <a class="made-with-fling" href="https://flingit.io" target="_blank" rel="noopener noreferrer">
      ⚡ Made with Fling
    </a>
  </body>
</html>`;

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
  "- DELETE with the same bearer token removes files under your `/<username>/...` subtree.",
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

migrate("003_user_email", async () => {
  const cols = await db
    .prepare("PRAGMA table_info(users)")
    .all<{ name: string }>();
  const colNames = new Set((cols.results || []).map((r) => r.name));
  if (!colNames.has("email")) {
    await db.prepare("ALTER TABLE users ADD COLUMN email TEXT").run();
  }
  await db
    .prepare(
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email) WHERE email IS NOT NULL",
    )
    .run();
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

function isValidSlug(slug: string): boolean {
  return /^[A-Za-z0-9_-]{3,}$/.test(slug);
}

function newApiKey(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let raw = "";
  for (const byte of bytes) raw += String.fromCharCode(byte);
  return `hostr_${btoa(raw).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")}`;
}

async function currentHeyglideUser(c: Parameters<typeof auth.user>[0]) {
  const user = await auth.user(c);
  if (!user) return null;
  const email = user.email.toLowerCase();
  if (!email.endsWith(`@${ALLOWED_AUTH_DOMAIN}`)) return null;
  return { ...user, email };
}

app.get("/", (c) => {
  return c.html(HOME_HTML, 200, NO_CACHE_HEADERS);
});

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
  return c.text(md, 200, {
    "Content-Type": "text/markdown; charset=utf-8",
    ...NO_CACHE_HEADERS,
  });
});

app.get("/api/me", async (c) => {
  const user = await currentHeyglideUser(c);
  if (!user) {
    return c.json({ authenticated: false }, 200, NO_CACHE_HEADERS);
  }

  const token = await db
    .prepare("SELECT name, api_key FROM users WHERE email = ?")
    .bind(user.email)
    .first<{ name: string; api_key: string }>();

  return c.json(
    {
      authenticated: true,
      email: user.email,
      name: user.name,
      picture: user.picture,
      slug: token?.name ?? null,
      token: token?.api_key ?? null,
    },
    200,
    NO_CACHE_HEADERS,
  );
});

app.get("/api/slugs/:slug", async (c) => {
  const user = await currentHeyglideUser(c);
  if (!user) return c.json({ error: "Not signed in" }, 401, NO_CACHE_HEADERS);

  const slug = c.req.param("slug");
  if (!isValidSlug(slug)) {
    return c.json(
      {
        available: false,
        error: "Use at least 3 letters, numbers, dashes, or underscores.",
      },
      400,
      NO_CACHE_HEADERS,
    );
  }

  const existing = await db
    .prepare("SELECT name FROM users WHERE name = ?")
    .bind(slug)
    .first<{ name: string }>();

  return c.json({ available: !existing }, 200, NO_CACHE_HEADERS);
});

app.post("/api/token", async (c) => {
  const user = await currentHeyglideUser(c);
  if (!user) return c.json({ error: "Not signed in" }, 401, NO_CACHE_HEADERS);

  const existingToken = await db
    .prepare("SELECT name, api_key FROM users WHERE email = ?")
    .bind(user.email)
    .first<{ name: string; api_key: string }>();
  if (existingToken) {
    return c.json(
      { slug: existingToken.name, token: existingToken.api_key },
      200,
      NO_CACHE_HEADERS,
    );
  }

  let body: { slug?: unknown };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Expected JSON body" }, 400, NO_CACHE_HEADERS);
  }

  const slug = typeof body.slug === "string" ? body.slug.trim() : "";
  if (!isValidSlug(slug)) {
    return c.json(
      {
        error: "Use at least 3 letters, numbers, dashes, or underscores.",
      },
      400,
      NO_CACHE_HEADERS,
    );
  }

  const collision = await db
    .prepare("SELECT name FROM users WHERE name = ?")
    .bind(slug)
    .first<{ name: string }>();
  if (collision) {
    return c.json({ error: "That slug is already taken." }, 409, NO_CACHE_HEADERS);
  }

  const apiKey = newApiKey();
  try {
    await db
      .prepare("INSERT INTO users (name, api_key, email) VALUES (?, ?, ?)")
      .bind(slug, apiKey, user.email)
      .run();
  } catch {
    return c.json(
      { error: "That slug was just taken. Please choose another." },
      409,
      NO_CACHE_HEADERS,
    );
  }

  return c.json({ slug, token: apiKey }, 200, NO_CACHE_HEADERS);
});

app.delete("*", async (c) => {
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

  let key = path;
  let file = await storage.head(key);
  if (!file) {
    key = `${path}/index.html`;
    file = await storage.head(key);
  }
  if (!file) return c.notFound();

  await storage.delete(key);
  await db.prepare("DELETE FROM uploads WHERE path = ?").bind(key).run();

  return c.json({ ok: true, path: "/" + key });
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
      ...NO_CACHE_HEADERS,
    },
  });
});
