import { getDb } from "./db.js";

export interface Message {
  role: "user" | "assistant";
  content: string;
}

export interface Insight {
  id: number;
  date: string;
  type: string;
  summary: string;
  raw_data: string | null;
  created_at: number;
}

export interface NutritionEntry {
  description: string;
  calories: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  logged_at: number;
}

// --- Conversations ---

export function saveMessage(
  chatId: string,
  role: "user" | "assistant",
  content: string
): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO conversations (chat_id, role, content) VALUES (?, ?, ?)`
  ).run(chatId, role, content);
}

export function saveToolUse(
  chatId: string,
  toolUseId: string,
  toolName: string,
  resultContent: string
): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO conversations (chat_id, role, content, tool_use_id, tool_name)
     VALUES (?, 'tool', ?, ?, ?)`
  ).run(chatId, resultContent, toolUseId, toolName);
}

export function getRecentMessages(chatId: string, limit = 40): Message[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT role, content FROM conversations
       WHERE chat_id = ? AND role IN ('user', 'assistant')
       ORDER BY timestamp DESC LIMIT ?`
    )
    .all(chatId, limit) as { role: string; content: string }[];

  return rows
    .reverse()
    .map((r) => ({ role: r.role as "user" | "assistant", content: r.content }));
}

// --- User Profile ---

export function getUserProfile(): Record<string, string> {
  const db = getDb();
  const rows = db
    .prepare(`SELECT key, value FROM user_profile ORDER BY key`)
    .all() as { key: string; value: string }[];
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

export function setProfileValue(key: string, value: string): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO user_profile (key, value, updated_at)
     VALUES (?, ?, unixepoch())
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(key, value);
}

// --- Insights ---

export function saveInsight(
  type: string,
  summary: string,
  rawData?: string
): void {
  const db = getDb();
  const date = new Date().toISOString().split("T")[0] as string;
  db.prepare(
    `INSERT INTO insights (date, type, summary, raw_data) VALUES (?, ?, ?, ?)`
  ).run(date, type, summary, rawData ?? null);
}

export function getRecentInsights(days = 14): Insight[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT * FROM insights
       WHERE created_at > unixepoch() - (? * 86400)
       ORDER BY created_at DESC`
    )
    .all(days) as unknown as Insight[];
}

// --- Nutrition Log ---

export function logNutrition(
  chatId: string,
  entry: Omit<NutritionEntry, "logged_at">
): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO nutrition_log (chat_id, description, calories, protein_g, carbs_g, fat_g)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    chatId,
    entry.description,
    entry.calories ?? null,
    entry.protein_g ?? null,
    entry.carbs_g ?? null,
    entry.fat_g ?? null
  );
}

export function getNutritionLog(chatId: string, days = 7): NutritionEntry[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT description, calories, protein_g, carbs_g, fat_g, logged_at
       FROM nutrition_log
       WHERE chat_id = ? AND logged_at > unixepoch() - (? * 86400)
       ORDER BY logged_at DESC`
    )
    .all(chatId, days) as unknown as NutritionEntry[];
}
