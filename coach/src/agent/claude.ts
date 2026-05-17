import Anthropic from "@anthropic-ai/sdk";
import type {
  MessageParam,
  ToolUseBlock,
  ToolResultBlockParam,
} from "@anthropic-ai/sdk/resources/messages.js";
import type { WhoopMcpClient } from "../mcp/whoop-client.js";
import { buildSystemPrompt } from "./prompts.js";
import { getAllTools, executeLocalTool } from "./tools.js";
import {
  getUserProfile,
  getRecentInsights,
  getRecentMessages,
  saveMessage,
  saveToolUse,
} from "../memory/store.js";

const MAX_TOOL_ROUNDS = 10;
const MODEL = "claude-sonnet-4-6";

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

export async function chat(
  chatId: string,
  userMessage: string,
  whoopClient: WhoopMcpClient
): Promise<string> {
  // Persist user message
  saveMessage(chatId, "user", userMessage);

  // Build context
  const profile = getUserProfile();
  const insights = getRecentInsights(14);
  const systemPrompt = buildSystemPrompt(profile, insights);

  // Load conversation history (last 20 exchanges)
  const history = getRecentMessages(chatId, 40);
  const messages: MessageParam[] = history.map((m) => ({
    role: m.role,
    content: m.content,
  }));

  // The current user message is already in history, but we need to make sure
  // the API sees it as the last message
  if (
    messages.length === 0 ||
    messages[messages.length - 1].role !== "user" ||
    messages[messages.length - 1].content !== userMessage
  ) {
    messages.push({ role: "user", content: userMessage });
  }

  const tools = getAllTools(whoopClient);
  let responseText = "";

  // Agentic loop — handle tool calls until end_turn
  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const response = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 4096,
      system: systemPrompt,
      messages,
      tools,
    });

    // Collect any text from this response
    const textBlocks = response.content.filter((b) => b.type === "text");
    if (textBlocks.length > 0) {
      responseText = textBlocks.map((b) => ("text" in b ? b.text : "")).join("");
    }

    if (response.stop_reason === "end_turn") {
      break;
    }

    if (response.stop_reason !== "tool_use") {
      break;
    }

    // Process all tool use blocks
    const toolUseBlocks = response.content.filter(
      (b): b is ToolUseBlock => b.type === "tool_use"
    );

    if (toolUseBlocks.length === 0) break;

    // Add assistant's response (with tool use) to messages
    messages.push({ role: "assistant", content: response.content });

    // Execute each tool and collect results
    const toolResults: ToolResultBlockParam[] = [];

    for (const toolUse of toolUseBlocks) {
      const input = toolUse.input as Record<string, unknown>;
      let resultContent: string;

      try {
        // Try local tools first
        const localResult = await executeLocalTool(toolUse.name, input, chatId);

        if (localResult !== null) {
          resultContent = localResult;
        } else {
          // Fall through to WHOOP MCP
          resultContent = await whoopClient.callTool(toolUse.name, input);
        }
      } catch (err) {
        resultContent = `Error: ${err instanceof Error ? err.message : String(err)}`;
      }

      // Persist tool call result
      saveToolUse(chatId, toolUse.id, toolUse.name, resultContent);

      toolResults.push({
        type: "tool_result",
        tool_use_id: toolUse.id,
        content: resultContent,
      });
    }

    // Add tool results to messages and continue
    messages.push({ role: "user", content: toolResults });
  }

  // Persist final assistant response
  if (responseText) {
    saveMessage(chatId, "assistant", responseText);
  }

  return responseText || "I wasn't able to generate a response. Please try again.";
}
