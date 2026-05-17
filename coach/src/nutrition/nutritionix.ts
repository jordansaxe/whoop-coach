import { logNutrition, getNutritionLog, type NutritionEntry } from "../memory/store.js";

const BASE_URL = "https://trackapi.nutritionix.com/v2";

interface NutritionixFood {
  food_name: string;
  nf_calories: number | null;
  nf_protein: number | null;
  nf_total_carbohydrate: number | null;
  nf_total_fat: number | null;
  serving_qty: number;
  serving_unit: string;
}

interface NutritionixResponse {
  foods: NutritionixFood[];
}

export interface ParsedNutrition {
  description: string;
  calories: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  items: Array<{
    name: string;
    calories: number | null;
    serving: string;
  }>;
}

export async function lookupNutrition(query: string): Promise<ParsedNutrition> {
  const appId = process.env.NUTRITIONIX_APP_ID;
  const apiKey = process.env.NUTRITIONIX_API_KEY;

  if (!appId || !apiKey) {
    return {
      description: query,
      calories: null,
      protein_g: null,
      carbs_g: null,
      fat_g: null,
      items: [],
    };
  }

  const response = await fetch(`${BASE_URL}/natural/nutrients`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-app-id": appId,
      "x-app-key": apiKey,
    },
    body: JSON.stringify({ query }),
  });

  if (!response.ok) {
    throw new Error(`Nutritionix API error: ${response.status} ${response.statusText}`);
  }

  const data = (await response.json()) as NutritionixResponse;

  const totals = data.foods.reduce(
    (acc, food) => ({
      calories: (acc.calories ?? 0) + (food.nf_calories ?? 0),
      protein: (acc.protein ?? 0) + (food.nf_protein ?? 0),
      carbs: (acc.carbs ?? 0) + (food.nf_total_carbohydrate ?? 0),
      fat: (acc.fat ?? 0) + (food.nf_total_fat ?? 0),
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );

  return {
    description: query,
    calories: Math.round(totals.calories),
    protein_g: Math.round(totals.protein * 10) / 10,
    carbs_g: Math.round(totals.carbs * 10) / 10,
    fat_g: Math.round(totals.fat * 10) / 10,
    items: data.foods.map((f) => ({
      name: f.food_name,
      calories: f.nf_calories ? Math.round(f.nf_calories) : null,
      serving: `${f.serving_qty} ${f.serving_unit}`,
    })),
  };
}

export async function logMeal(
  chatId: string,
  description: string
): Promise<ParsedNutrition> {
  const nutrition = await lookupNutrition(description);
  logNutrition(chatId, {
    description: nutrition.description,
    calories: nutrition.calories,
    protein_g: nutrition.protein_g,
    carbs_g: nutrition.carbs_g,
    fat_g: nutrition.fat_g,
  });
  return nutrition;
}

export function getNutritionSummary(
  chatId: string,
  days = 3
): { entries: NutritionEntry[]; dailyAvgCalories: number | null } {
  const entries = getNutritionLog(chatId, days);
  const withCalories = entries.filter((e) => e.calories !== null);
  const dailyAvgCalories =
    withCalories.length > 0
      ? Math.round(
          withCalories.reduce((s, e) => s + (e.calories ?? 0), 0) /
            Math.min(days, withCalories.length)
        )
      : null;
  return { entries, dailyAvgCalories };
}
