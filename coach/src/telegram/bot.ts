import { Bot } from "grammy";
import type { WhoopMcpClient } from "../mcp/whoop-client.js";
import { makeHandlers } from "./handlers.js";

export function createBot(
  token: string,
  allowedUserId: number,
  whoopClient: WhoopMcpClient
): Bot {
  const bot = new Bot(token);
  const handlers = makeHandlers(whoopClient);

  // Guard: only respond to the allowed user
  bot.use(async (ctx, next) => {
    const userId = ctx.from?.id;
    if (userId !== allowedUserId) {
      await ctx.reply("This is a private bot.");
      return;
    }
    await next();
  });

  bot.command("start", handlers.start);
  bot.command("today", handlers.today);
  bot.command("workout", handlers.workout);
  bot.command("log", handlers.log);
  bot.command("week", handlers.week);
  bot.command("goals", handlers.goals);
  bot.command("sleep", handlers.sleep);

  // Help command
  bot.command("help", async (ctx) => {
    await ctx.reply(
      `<b>WHOOP Coach Commands</b>\n\n` +
        `/today — Morning briefing: recovery + training recommendation\n` +
        `/workout [type] — Plan a session (e.g. /workout push day)\n` +
        `/sleep — Analyze your recent sleep\n` +
        `/week — Weekly trend summary\n` +
        `/goals [update] — View or update your goals\n` +
        `/log [meal] — Log food (e.g. /log 2 eggs and oatmeal)\n\n` +
        `Or just ask me anything!`,
      { parse_mode: "HTML" }
    );
  });

  // Free-form messages
  bot.on("message:text", handlers.message);

  // Error handler
  bot.catch((err) => {
    console.error("Bot error:", err);
  });

  return bot;
}
