import type { Context } from "grammy";
import type { WhoopMcpClient } from "../mcp/whoop-client.js";
import { chat } from "../agent/claude.js";
import { setProfileValue, getUserProfile } from "../memory/store.js";
import { splitMessage, toTelegramHtml } from "./formatter.js";

async function sendResponse(ctx: Context, text: string): Promise<void> {
  const html = toTelegramHtml(text);
  const chunks = splitMessage(html);
  for (const chunk of chunks) {
    await ctx.reply(chunk, { parse_mode: "HTML" });
  }
}

async function handleWithTyping(
  ctx: Context,
  whoopClient: WhoopMcpClient,
  prompt: string
): Promise<void> {
  const chatId = String(ctx.chat?.id ?? "unknown");

  try {
    await ctx.replyWithChatAction("typing");
    const response = await chat(chatId, prompt, whoopClient);
    await sendResponse(ctx, response);
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "An unexpected error occurred.";
    await ctx.reply(`Sorry, something went wrong: ${msg}`);
  }
}

export function makeHandlers(whoopClient: WhoopMcpClient) {
  return {
    /** /start — onboarding */
    async start(ctx: Context): Promise<void> {
      const profile = getUserProfile();
      const isReturning = Object.keys(profile).length > 0;

      if (isReturning) {
        await handleWithTyping(
          ctx,
          whoopClient,
          "The user has come back. Greet them warmly, briefly recall their main goal, and show today's recovery score."
        );
      } else {
        await ctx.reply(
          `Hey Jordan! I'm your WHOOP AI Coach 👋\n\nI have access to your real-time health data — recovery, sleep, workouts, and more — and I'll use it to help you train smarter.\n\nLet's start: what's your main fitness goal right now? (e.g., build strength, improve endurance, lose weight, optimize recovery)`
        );
      }
    },

    /** /today — morning briefing */
    async today(ctx: Context): Promise<void> {
      await handleWithTyping(
        ctx,
        whoopClient,
        "Give me a morning briefing: pull today's recovery score plus the last 7 days of recovery data, check last night's sleep, and tell me what kind of training day this should be. Be specific — include the recovery %, HRV, and RHR. Recommend a specific training focus with intensity guidance."
      );
    },

    /** /workout [type] — plan a session */
    async workout(ctx: Context): Promise<void> {
      const type = ctx.match ? String(ctx.match).trim() : "";
      const prompt = type
        ? `Plan a ${type} workout for today. First check my current recovery score and today's WHOOP data, then build a specific session with sets/reps/rest times appropriate for my recovery state.`
        : "I want to work out today. Check my recovery and suggest what type of session makes the most sense, then give me a specific plan for it.";
      await handleWithTyping(ctx, whoopClient, prompt);
    },

    /** /log [meal] — log nutrition */
    async log(ctx: Context): Promise<void> {
      const meal = ctx.match ? String(ctx.match).trim() : "";
      if (!meal) {
        await ctx.reply(
          "Tell me what you ate! Usage: /log 2 eggs and toast with coffee"
        );
        return;
      }
      await handleWithTyping(
        ctx,
        whoopClient,
        `Log this meal: "${meal}". Look up the nutrition, save it to my log, and give me a quick summary of the macros. If relevant, connect it to my training goals or today's recovery state.`
      );
    },

    /** /week — weekly trend summary */
    async week(ctx: Context): Promise<void> {
      await handleWithTyping(
        ctx,
        whoopClient,
        "Give me a weekly summary. Pull my recovery, sleep, and workout data for the last 7 days. Identify any notable trends — improving, declining, or concerning patterns. What should I focus on this coming week? Save any significant patterns as insights."
      );
    },

    /** /goals — view or update goals */
    async goals(ctx: Context): Promise<void> {
      const update = ctx.match ? String(ctx.match).trim() : "";
      if (update) {
        await handleWithTyping(
          ctx,
          whoopClient,
          `I want to update my goals: "${update}". Save this to my profile and tell me how it might affect my training approach.`
        );
      } else {
        await handleWithTyping(
          ctx,
          whoopClient,
          "Show me my current fitness goals and profile. If goals haven't been set yet, ask me to set them. Suggest any adjustments based on my recent WHOOP data."
        );
      }
    },

    /** /sleep — sleep analysis */
    async sleep(ctx: Context): Promise<void> {
      await handleWithTyping(
        ctx,
        whoopClient,
        "Analyze my sleep over the last 7 days. Pull the data, look at duration, efficiency, and stages. Identify patterns or problems. Give me 2–3 specific, actionable recommendations to improve sleep quality."
      );
    },

    /** Free-form message */
    async message(ctx: Context): Promise<void> {
      const text = ctx.message?.text;
      if (!text) return;

      // Capture onboarding responses (goal setting)
      const profile = getUserProfile();
      const chatId = String(ctx.chat?.id ?? "unknown");
      if (!profile.primary_goal && text.length > 5) {
        setProfileValue("onboarding_in_progress", "true");
      }

      await handleWithTyping(ctx, whoopClient, text);
    },
  };
}
