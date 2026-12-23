# Chabiko — Claude Code Notes

@~/.claude/CLAUDE.md
@AGENTS.md

Repository rules live in `AGENTS.md`, imported above. This file adds Claude Code specifics only.

- Claude implements what the Codex lead delegates, in an isolated worktree. The lead owns product decisions, merges and deploys; a fresh read-only Codex session reviews the PR.
- Conversation may follow the user's language; committed technical artifacts are English.
- Use `graphify` for navigation only; do not regenerate or commit `graphify-out/` unless asked.
