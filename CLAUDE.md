# Fling Project

This is a Fling project - a Small Software platform for building and deploying personal tools with a React frontend, API backend, SQL database, storage, and more.

Read the `fling` skill in detail!

## /SKILL.md is auth'd and per-user

`GET /SKILL.md` requires `Authorization: Bearer <api_key>` and returns a
markdown skill file with the caller's username and token baked in. The
template is hardcoded as `SKILL_TEMPLATE` in `src/worker/index.ts` (with
`{{username}}` / `{{token}}` placeholders).
