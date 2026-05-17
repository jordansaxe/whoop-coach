import type { Tool } from "@anthropic-ai/sdk/resources/messages.js";
import type { WhoopMcpClient } from "../mcp/whoop-client.js";
import {
  getUserProfile,
  setProfileValue,
  saveInsight,
  getRecentInsights,
  getNutritionLog,
} from "../memory/store.js";
import { logMeal, lookupNutrition } from "../nutrition/nutritionix.js";

const MEMORY_TOOLS: Tool[] = [
  {
    name: "get_user_profile",
    description:
      "Get Jordan's stored profile: fitness goals, training history, injuries, preferences. Call this at the start of planning sessions.",
    input_schema: {
      type: "object" as const,
      properties: {},
      required: [],
    },
  },
  {
    name: "update_user_profile",
    description:
      "Save or update a key fact about Jordan — goals, injuries, preferences, training background. Call this whenever Jordan mentions something worth remembering.",
    input_schema: {
      type: "object" as const,
      properties: {
        key: {
          type: "string",
          description:
            "Short snake_case key, e.g. 'primary_goal', 'training_days_per_week', 'known_injuries', 'dietary_restrictions'",
        },
        value: {
          type: "string",
          description: "The value to store",
        },
      },
      required: ["key", "value"],
    },
  },
  {
    name: "save_insight",
    description:
      "Save a notable observation or pattern you've spotted. These accumulate over time and inform future coaching. Use type tags: 'recovery', 'sleep', 'nutrition', 'training', 'trend'.",
    input_schema: {
      type: "object" as const,
      properties: {
        type: {
          type: "string",
          description: "Category: recovery | sleep | nutrition | training | trend",
        },
        summary: {
          type: "string",
          description: "Concise observation, e.g. 'HRV has dropped >20% over 5 days — possible accumulated fatigue'",
        },
      },
      required: ["type", "summary"],
    },
  },
  {
    name: "get_recent_insights",
    description:
      "Get saved observations from the past N days. Use this before weekly reviews or when Jordan asks about patterns over time.",
    input_schema: {
      type: "object" as const,
      properties: {
        days: {
          type: "number",
          description: "How many days to look back. Default 14.",
        },
      },
      required: [],
    },
  },
  {
    name: "get_nutrition_log",
    description: "Get Jordan's logged meals for the past N days with macros.",
    input_schema: {
      type: "object" as const,
      properties: {
        days: {
          type: "number",
          description: "How many days to retrieve. Default 7.",
        },
      },
      required: [],
    },
  },
];

const NUTRITION_TOOLS: Tool[] = [
  {
    name: "lookup_nutrition",
    description:
      "Look up nutrition info for any food or meal description. Returns calories, protein, carbs, fat.",
    input_schema: {
      type: "object" as const,
      properties: {
        query: {
          type: "string",
          description:
            "Natural language food description, e.g. '2 scrambled eggs and a slice of toast'",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "log_meal",
    description:
      "Log a meal to Jordan's nutrition tracker. Looks up macros automatically and saves the entry.",
    input_schema: {
      type: "object" as const,
      properties: {
        description: {
          type: "string",
          description: "What Jordan ate, in plain English",
        },
      },
      required: ["description"],
    },
  },
];

export function getAllTools(whoopClient: WhoopMcpClient): Tool[] {
  return [...whoopClient.getTools(), ...MEMORY_TOOLS, ...NUTRITION_TOOLS];
}

export async function executeLocalTool(
  name: string,
  input: Record<string, unknown>,
  chatId: string
): Promise<string | null> {
  switch (name) {
    case "get_user_profile": {
      const profile = getUserProfile();
      return JSON.stringify(
        Object.keys(profile).length > 0 ? profile : { note: "No profile data yet." }
      );
    }

    case "update_user_profile": {
      const key = String(input.key ?? "");
      const value = String(input.value ?? "");
      if (!key) return "Error: key is required";
      setProfileValue(key, value);
      return `Saved: ${key} = ${value}`;
    }

    case "save_insight": {
      const type = String(input.type ?? "general");
      const summary = String(input.summary ?? "");
      if (!summary) return "Error: summary is required";
      saveInsight(type, summary);
      return `Insight saved.`;
    }

    case "get_recent_insights": {
      const days = typeof input.days === "number" ? input.days : 14;
      const insights = getRecentInsights(days);
      if (insights.length === 0) return "No insights in this period.";
      return JSON.stringify(insights.map((i) => ({
        date: i.date,
        type: i.type,
        summary: i.summary,
      })));
    }

    case "get_nutrition_log": {
      const days = typeof input.days === "number" ? input.days : 7;
      const entries = getNutritionLog(chatId, days);
      if (entries.length === 0) return "No nutrition entries logged yet.";
      return JSON.stringify(entries);
    }

    case "lookup_nutrition": {
      const query = String(input.query ?? "");
      if (!query) return "Error: query is required";
      const result = await lookupNutrition(query);
      return JSON.stringify(result);
    }

    case "log_meal": {
      const description = String(input.description ?? "");
      if (!description) return "Error: description is required";
      const result = await logMeal(chatId, description);
      return JSON.stringify(result);
    }

    default:
      return null; // Not a local tool — caller should try WHOOP MCP
  }
}
