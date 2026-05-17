// Telegram message length limit
const MAX_LENGTH = 4096;

/**
 * Split a long message into Telegram-sized chunks, breaking on newlines
 * where possible to avoid cutting mid-sentence.
 */
export function splitMessage(text: string): string[] {
  if (text.length <= MAX_LENGTH) return [text];

  const chunks: string[] = [];
  let remaining = text;

  while (remaining.length > MAX_LENGTH) {
    // Find the last newline within the limit
    let splitAt = remaining.lastIndexOf("\n", MAX_LENGTH);
    if (splitAt <= 0) splitAt = MAX_LENGTH;

    chunks.push(remaining.slice(0, splitAt).trim());
    remaining = remaining.slice(splitAt).trim();
  }

  if (remaining.length > 0) {
    chunks.push(remaining);
  }

  return chunks;
}

/**
 * Escape characters that have special meaning in Telegram MarkdownV2.
 * Used only for dynamic values (names, numbers) inserted into MarkdownV2 templates.
 */
export function escapeMd(text: string): string {
  return text.replace(/[_*[\]()~`>#+\-=|{}.!\\]/g, "\\$&");
}

/**
 * Convert basic markdown to Telegram-compatible HTML for parse_mode="HTML".
 * Handles bold (**text** or __text__), italic (*text* or _text_), and code blocks.
 */
export function toTelegramHtml(markdown: string): string {
  return markdown
    // Code blocks
    .replace(/```[\w]*\n?([\s\S]*?)```/g, "<pre>$1</pre>")
    // Inline code
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    // Bold (**text** or __text__)
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    .replace(/__(.+?)__/g, "<b>$1</b>")
    // Italic (*text* or _text_) — must come after bold
    .replace(/\*([^*\n]+)\*/g, "<i>$1</i>")
    .replace(/_([^_\n]+)_/g, "<i>$1</i>")
    // Escape any remaining < > & that aren't part of our tags
    .replace(/&(?!(?:amp|lt|gt|quot|apos);)/g, "&amp;")
    .replace(/<(?!\/?(?:b|i|code|pre|a|s|u)\b)/g, "&lt;");
}
