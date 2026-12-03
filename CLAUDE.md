# TradingAgents in Claude Code

This repo can run inside Claude Code: Claude Code is the research agent, and a local MCP server
(`src/mcp/server.ts`) serves TradingAgents' data and compute tools. The specialists are subagents in
`.claude/agents/`, and the research skills are in `.claude/skills/`.

## Setup
1. `npm ci && npm run build` builds `dist/mcp/server.js`, which `.mcp.json` starts as the `tradingagents` server.
2. Set `TAURIC_API_KEY` in the environment Claude Code starts from, or store it with `tradingagents key tauric`. Without a key, only quotes, price history and prediction markets are served (Yahoo, Polymarket).
3. Restart Claude Code and check `/mcp` shows `tradingagents` connected.

Then ask a question, or run a skill: `/full-analysis NVDA`, `/technical-analysis AAPL`, `/macro-outlook`.

## Working on it
- `.claude/agents/` and every `.claude/skills/*` holding the generated marker are generated from `specs/`. Edit `specs/`, then run `npm run claude:sync`; never edit the generated files.
- After changing `src/`, run `npm run build` and reconnect the server (`/mcp`).
- Checks: `npm run typecheck && npm run lint`.
