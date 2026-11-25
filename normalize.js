import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { LIMITS } from "./config.js";

const MODEL = "claude-haiku-5-5";

// Only ANTHROPIC_API_KEY is needed. Without it, entries get the basic cleanup below.
const client = process.env.ANTHROPIC_API_KEY
  ? new Anthropic({ timeout: 20_000, maxRetries: 1 })
  : null;

export const normalizationEnabled = Boolean(client);

// Without the model, at least hide the writer's own name so it doesn't give the answer away.
export function hideName(text, playerName) {
  const parts = String(playerName || "").split(/\s+/).filter((w) => w.length >= 2);
  let t = String(text || "");
  for (const w of parts) {
    const safe = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    t = t.replace(new RegExp(`(^|[^\\p{L}])${safe}('s)?(?=$|[^\\p{L}])`, "giu"), (m, pre, poss) => pre + (poss ? "their" : "someone"));
  }
  return t;
}

/** Cleanup that works with no API: tidy spacing, capitalize, drop trailing periods, cap length. */
export function basicClean(text) {
  let t = String(text || "").replace(/\s+/g, " ").trim();
  t = t.replace(/^["'“”]+|["'“”]+$/g, "").trim();
  t = t.replace(/[.,;:]+$/, "").trim();
  const words = t.split(" ").filter(Boolean);
  if (words.length > LIMITS.hardWordsMax) t = words.slice(0, LIMITS.hardWordsMax).join(" ");
  if (t.length > LIMITS.maxChars) t = t.slice(0, LIMITS.maxChars).trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
}

const ResultSchema = z.object({
  clues: z.array(z.object({ id: z.number(), clue: z.string() })),
});

const SYSTEM = `You tidy up short answers that family members typed into a Thanksgiving party game.
Each answer becomes a Jeopardy clue, and the other players will try to guess WHO wrote it.

Rewrite each answer so it reads cleanly on a game board:
- Fix spelling, grammar and capitalization. Start with a capital letter. No trailing period.
- Turn first person into third person ("I ran my first 5K" becomes "Ran their first 5K"; "my mom's stuffing" becomes "Their mom's stuffing").
- Remove the writer's own name if it appears, so the clue doesn't give the answer away. Keep other people's names.
- Aim for 5 to 10 words; never more than 15. Keep it shorter if the original is short.
- Keep the meaning and the fun. Never add facts, jokes or details that aren't in the original.
- If an answer is offensive, keep its meaning but make it family friendly.

Return one clue per input id, using the same ids.`;

/**
 * Normalize a player's entries.
 * @param {string} playerName
 * @param {{label: string, text: string}[]} entries  label is the category name
 * @returns {Promise<{clues: string[], usedModel: boolean, call: object|null}>}
 *   call describes the attempt for the AI usage log (null when there was nothing to clean).
 */
export async function normalizeEntries(playerName, entries) {
  const fallback = entries.map((e) => basicClean(hideName(e.text, playerName)));
  if (entries.length === 0) return { clues: fallback, usedModel: false, call: null };
  const call = { model: MODEL, entries: entries.length, status: "no_key", inputTokens: 0, outputTokens: 0, ms: 0, error: null };
  if (!client) return { clues: fallback, usedModel: false, call };
  const started = Date.now();

  const input = entries.map((e, i) => ({ id: i, category: e.label, answer: e.text }));

  try {
    const response = await client.messages.parse({
      model: MODEL,
      max_tokens: 4000,
      output_config: { effort: "low", format: zodOutputFormat(ResultSchema) },
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: `The writer's name is ${JSON.stringify(playerName)}.\n\nAnswers:\n${JSON.stringify(input, null, 2)}`,
        },
      ],
    });

    call.ms = Date.now() - started;
    call.inputTokens = response.usage?.input_tokens ?? 0;
    call.outputTokens = response.usage?.output_tokens ?? 0;
    if (response.stop_reason === "refusal" || !response.parsed_output) {
      call.status = "refused";
      call.error = response.stop_reason === "refusal" ? "Declined by the model" : `No usable output (${response.stop_reason})`;
      return { clues: fallback, usedModel: false, call };
    }

    const byId = new Map(response.parsed_output.clues.map((c) => [c.id, c.clue]));
    const clues = entries.map((_, i) => {
      const cleaned = basicClean(byId.get(i) || "");
      return cleaned || fallback[i];
    });
    call.status = "ok";
    return { clues, usedModel: true, call };
  } catch (err) {
    call.ms = Date.now() - started;
    call.status = "error";
    if (err instanceof Anthropic.AuthenticationError) {
      call.error = "API key was rejected";
      console.error("Haiku cleanup skipped: ANTHROPIC_API_KEY was rejected.");
    } else if (err instanceof Anthropic.RateLimitError) {
      call.error = "Rate limited";
      console.error("Haiku cleanup skipped: rate limited.");
    } else if (err instanceof Anthropic.APIError) {
      call.error = `API error ${err.status}`;
      console.error(`Haiku cleanup skipped: API error ${err.status}: ${err.message}`);
    } else {
      call.error = String(err?.message || err).slice(0, 200);
      console.error("Haiku cleanup skipped:", err?.message || err);
    }
    return { clues: fallback, usedModel: false, call };
  }
}
