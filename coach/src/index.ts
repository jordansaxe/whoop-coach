import "dotenv/config";
import { getDb, closeDb } from "./memory/db.js";
import { WhoopMcpClient } from "./mcp/whoop-client.js";
import { createBot } from "./telegram/bot.js";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing required environment variable: ${name}`);
    process.exit(1);
  }
  return value;
}

async function main(): Promise<void> {
  const anthropicKey = requireEnv("ANTHROPIC_API_KEY");
  const telegramToken = requireEnv("TELEGRAM_BOT_TOKEN");
  const allowedUserIdStr = requireEnv("TELEGRAM_ALLOWED_USER_ID");
  const whoopClientId = requireEnv("WHOOP_CLIENT_ID");
  const whoopClientSecret = requireEnv("WHOOP_CLIENT_SECRET");

  void anthropicKey; // used implicitly by @anthropic-ai/sdk via env
  void whoopClientId;
  void whoopClientSecret;

  const allowedUserId = parseInt(allowedUserIdStr, 10);
  if (isNaN(allowedUserId)) {
    console.error("TELEGRAM_ALLOWED_USER_ID must be a number");
    process.exit(1);
  }

  // Initialize SQLite
  console.log("Initializing database...");
  getDb();

  // Connect to WHOOP MCP server
  console.log("Connecting to WHOOP MCP server...");
  const whoopClient = new WhoopMcpClient();
  await whoopClient.connect();
  console.log(`WHOOP tools loaded: ${whoopClient.getTools().map((t) => t.name).join(", ")}`);

  // Start Telegram bot
  console.log("Starting Telegram bot...");
  const bot = createBot(telegramToken, allowedUserId, whoopClient);

  // Graceful shutdown
  const shutdown = async (signal: string): Promise<void> => {
    console.log(`\nReceived ${signal}, shutting down...`);
    await bot.stop();
    await whoopClient.close();
    closeDb();
    process.exit(0);
  };

  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));

  await bot.start({
    onStart: (info) => {
      console.log(`Bot started: @${info.username}`);
      console.log("WHOOP Coach is ready.");
    },
  });
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
