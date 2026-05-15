# hostr

A tiny static file host. POST any file with a path; it gets served at that path with the original `Content-Type`. Built on [Fling](https://fling.dev) (Cloudflare Workers + R2 + D1).

Live at **https://hostr.flingit.run**.

## What it is

- POST a file with a path → served at that path with the original `Content-Type`.
- GET is public. POST requires a bearer API key.
- Each user has a name and is scoped to `/<their-name>/...` — they can only write under their own subtree.
- Uploads overwrite by path (no overwrite check). `created_at` is preserved across overwrites; `modified_at` is bumped.
- DELETE requires a bearer API key and is scoped to the caller's `/<username>/...` subtree.
- No list endpoint.
- Per-user Claude Code skill served at `/SKILL.md` (auth'd, with the caller's name and token baked in).

## API

### Upload (auth'd)

```
POST /<username>/<path>
Authorization: Bearer <api_key>
Content-Type: <type>

<bytes>
```

Returns `200 {"ok":true,"path":...,"contentType":...,"size":...}`.

Path rules: must start with the caller's username; segments cannot be `.` or `..`; consecutive `/`s collapse.

### Serve (public)

```
GET /<username>/<path>
```

- Exact match wins.
- Trailing slash is ignored.
- Fallback: if no exact match, tries `<path>/index.html`.

### Delete (auth'd)

```
DELETE /<username>/<path>
Authorization: Bearer <api_key>
```

Deletes only files under the caller's own `/<username>/...` subtree. Exact match wins; if no exact match exists, it tries `<path>/index.html`.

### Personalized skill

```
GET /SKILL.md
Authorization: Bearer <api_key>
```

Returns a markdown skill file with the caller's username and token rendered into it. Save it as `~/.claude/skills/hostr/SKILL.md` and Claude Code will use it to publish files on your behalf.

## Streaming

Uploads and downloads stream end-to-end: the request body is handed straight to R2, and the R2 body stream is handed straight to the response. Constant memory, no buffering.

## Provisioning users

There is no signup endpoint — users are inserted directly into the database:

```bash
npx fling --prod db sql \
  "INSERT INTO users (name, api_key) VALUES ('<name>', '<long-random-key>')"
```

## Schema

```
users(name PK, api_key UNIQUE, created_at)
uploads(path PK, user_name, content_type, size, created_at, modified_at)
```

## Local development

```bash
npm install
npm start   # worker on :3210, vite on :5173
```

The worker handles all paths (not just `/api/*`), so curl the worker port directly when testing:

```bash
curl -X POST -H "Authorization: Bearer <key>" -H "Content-Type: text/html" \
  --data-binary @page.html http://localhost:3210/<username>/page.html
```

## Deploy

```bash
npx fling it
```

## Layout

- `src/worker/index.ts` — entire backend: migrations, routes, skill template.
- `src/react-app/` — stub frontend (unused; the worker catches all paths).
