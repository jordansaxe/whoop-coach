import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import type { Tool } from "@anthropic-ai/sdk/resources/messages.js";
import { createRequire } from "module";

const require = createRequire(import.meta.url);

function resolveWhoopMcpPath(): string {
  if (process.env.WHOOP_MCP_PATH) return process.env.WHOOP_MCP_PATH;
  // Resolve from the installed npm package
  return require.resolve("whoop-ai-mcp");
}

export class WhoopMcpClient {
  private client: Client;
  private transport: StdioClientTransport;
  private tools: Tool[] = [];

  constructor() {
    const mcpPath = resolveWhoopMcpPath();

    this.transport = new StdioClientTransport({
      command: "node",
      args: [mcpPath],
      env: {
        ...process.env,
        WHOOP_CLIENT_ID: process.env.WHOOP_CLIENT_ID ?? "",
        WHOOP_CLIENT_SECRET: process.env.WHOOP_CLIENT_SECRET ?? "",
      },
    });

    this.client = new Client(
      { name: "whoop-coach", version: "0.1.0" },
      { capabilities: {} }
    );
  }

  async connect(): Promise<void> {
    await this.client.connect(this.transport);
    await this.refreshTools();
  }

  async close(): Promise<void> {
    await this.client.close();
  }

  getTools(): Tool[] {
    return this.tools;
  }

  async callTool(name: string, input: Record<string, unknown>): Promise<string> {
    const result = await this.client.callTool({ name, arguments: input });

    if (result.isError) {
      throw new Error(`WHOOP tool ${name} failed: ${JSON.stringify(result.content)}`);
    }

    const content = result.content as Array<{ type: string; text?: string }>;
    const textContent = content
      .filter((c) => c.type === "text" && typeof c.text === "string")
      .map((c) => c.text as string)
      .join("\n");

    return textContent;
  }

  private async refreshTools(): Promise<void> {
    const response = await this.client.listTools();

    this.tools = response.tools.map((t) => ({
      name: t.name,
      description: t.description ?? "",
      input_schema: t.inputSchema as Tool["input_schema"],
    }));
  }
}
