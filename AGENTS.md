# Project Instructions

This file contains behavioral rules for AI agents working on `backend-blueprints`.

## Safety Rules

### Git Operations

- **NEVER push to `master` or `main` without explicit user confirmation.** Always ask first and state which branch + remote you're pushing to.
- **NEVER `git push --force` or `git push --force-with-lease` without explicit user confirmation.** Explain why a force push is needed.
- **NEVER `git push` after a rebase or amend without explicit warning.** State: "This rewrites history on the remote."
- **NEVER discard or delete work from other agents/users.** If you encounter unexpected changes, assume they're in-progress work from someone else.
- **NEVER use `--no-verify` to bypass hooks.** If a hook blocks an action, stop and ask the user.

### File Operations

- **NEVER run destructive commands** (`rm -rf`, `DROP TABLE`, `git reset --hard`) without explicit confirmation.
- **NEVER create documentation files** (`.md`, `README`, etc.) unless explicitly requested.
- **PREFER editing existing files over creating new ones.**

### Implementation Rules

- **NEVER start implementing unless the user explicitly asks for implementation.** Questions like "analyze", "explain", or "investigate" are research-only — no code changes, no todos.
- **NEVER override user preferences.** If the user says "don't use X", don't use X — even if it seems like the better choice.
- **MINIMAL fixes only.** When fixing a bug, change the minimum required. Do NOT refactor surrounding code.
- **NEVER suppress type errors** with `as any`, `@ts-ignore`, or `@ts-expect-error`.

## Project Conventions

### Structure

- `skills/` — AI agent skill definitions (SKILL.md files). These are the primary deliverable.
- `examples/` — Complete working implementations. Not shipped to npm.
- `tools/` — CLI scaffolding tools. Requires Bun.
- `.githooks/` — Distributable git hooks. Activate with `git config core.hooksPath .githooks`.

### Coding Standards

- TypeScript strict mode. No `any`.
- Framework-agnostic core. Business logic never imports Hono, Express, or Fastify.
- DO NOT annotate route schemas with `TSchemaDefinition` — it breaks literal type inference.

### Branches

- `master` — Stable, publish-ready. Skills + examples only.
- `feature/*` — Work in progress. CLI tools, experimental features.

## Setup for Contributors

After cloning, activate the project's git guardrails:

```bash
git config core.hooksPath .githooks
```

This prevents accidental pushes to `master`/`main` and protects against history rewrites.
