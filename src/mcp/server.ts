// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/**
 * The data and compute tools as a local MCP server (stdio), so an agent client such as Claude Code can
 * do the research with them: the client is the agent, this process only runs the tools.
 *
 * Every call goes through the same ToolRegistry the engine uses, so arguments are checked, references
 * to earlier results ({"ref":"e7"}) are put in place, and results are rendered and kept within budget as
 * they are in the CLI. Results are recorded in one evidence store for the life of the process, so their
 * ids hold across calls and across the client's sub-agents, which share this process.
 */
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { loadSettings } from "../config/settings.js";
import { APP_NAME, type Clock, type JsonValue, VERSION } from "../contracts/index.js";
import { route } from "../data/router.js";
import { dataProviders } from "../engine/factory.js";
import { computeTools, dataTools } from "../tools/catalog.js";
import { EvidenceStore } from "../tools/evidence-store.js";
import { evidenceTool, ToolRegistry } from "../tools/index.js";
import { inputSchema } from "../tools/tool.js";

/** The turn every call is recorded under: the server has no turns, only one long session. */
const TURN = "mcp";

async function main(): Promise<void> {
  const settings = await loadSettings();
  // Problems are said on stderr: stdout is the protocol's.
  for (const problem of settings.problems) process.stderr.write(`${APP_NAME} mcp: ${problem}\n`);

  const clock: Clock = () => new Date();
  const { capabilities: data, available } = route(
    dataProviders(settings.tauricKey ? { tauricKey: settings.tauricKey } : {}, clock),
  );
  const sourced = dataTools(data, clock).map(([, tool]) => tool);
  const compute = computeTools();
  const tools = [...sourced, ...compute, evidenceTool([...sourced, ...compute])];
  const registry = new ToolRegistry(tools);
  const names = new Set(tools.map((tool) => tool.name));
  process.stderr.write(
    `${APP_NAME} mcp: ${tools.length} tools; data from ${settings.tauricKey ? "Tauric, Yahoo and Polymarket" : "Yahoo and Polymarket (no TAURIC_API_KEY)"}; ${available.size} capabilities served\n`,
  );

  const store = new EvidenceStore();
  let calls = 0;

  const server = new Server({ name: "tradingagents", version: VERSION }, { capabilities: { tools: {} } });

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: registry.list().map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: inputSchema(tool) as { type: "object"; [key: string]: unknown },
      annotations: { readOnlyHint: true, openWorldHint: tool.kind === "data" },
    })),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request, extra) => {
    const n = ++calls;
    const callId = `mcp-${n}`;
    const outcome = await registry.execute(
      { callId, name: request.params.name, args: (request.params.arguments ?? {}) as JsonValue },
      names,
      { signal: extra.signal, clock, evidence: store.scope(TURN, callId, n, extra.signal) },
    );
    return {
      content: [{ type: "text" as const, text: outcome.output }],
      ...(outcome.failure ? { isError: true } : {}),
    };
  });

  await server.connect(new StdioServerTransport());
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${APP_NAME} mcp: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
  );
  process.exit(1);
});
