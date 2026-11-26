// Game rules in one place, shared with the browser through /api/config.

// Every new family starts with these; each family can add, edit or remove its own.
export const DEFAULT_CATEGORIES = [
  { key: "gratitude", label: "Grateful For", prompt: "Something you're thankful for", example: "My sister driving four hours to be here" },
  { key: "proud", label: "Proud Of", prompt: "Something you're proud of this year", example: "Finally finishing the backyard deck" },
  { key: "forward", label: "Looking Forward To", prompt: "Something you're looking forward to", example: "Our first trip to Japan next spring" },
  { key: "dish", label: "Favorite Dish", prompt: "Your must-have Thanksgiving dish", example: "Grandma's sweet potato casserole with marshmallows" },
  { key: "memory", label: "Thanksgiving Memory", prompt: "A Thanksgiving you'll never forget", example: "The year the turkey caught fire" },
  { key: "tradition", label: "Family Tradition", prompt: "A tradition you love (or tolerate)", example: "Watching the parade in pajamas" },
  { key: "hottake", label: "Food Hot Take", prompt: "A controversial food opinion", example: "Canned cranberry sauce beats homemade" },
];

export const LIMITS = {
  minPerCategory: 2,
  maxPerCategory: 5,
  targetWordsMin: 5,
  targetWordsMax: 10,
  // One word is fine ("Coffee"): each box holds one thing. Longer answers are never rejected;
  // a clue is trimmed to hardWordsMax words, and maxChars is the only hard cap.
  hardWordsMin: 1,
  hardWordsMax: 15,
  maxChars: 140,
  minTeams: 2,
  // Any number of teams, from 2 up to one per player.
  maxTeams: 12,
  minCategories: 1,
  maxCategories: 10,
  maxPlayersPerGame: 12,
  // Each column has one clue per player (or two with small groups), so up to 12 rows.
  maxRows: 12,
};

export const POINT_STEP = 100;

export const TEAM_PRESETS = [
  { name: "Turkeys", color: "#B5542C" },
  { name: "Pilgrims", color: "#3F5E4A" },
  { name: "Pumpkins", color: "#D9822B" },
  { name: "Cranberries", color: "#8E2C3C" },
  { name: "Acorns", color: "#7A5230" },
  { name: "Harvest Moons", color: "#3F5F78" },
  { name: "Pie Crusts", color: "#C8962E" },
  { name: "Plums", color: "#6B3F6E" },
  { name: "Wishbones", color: "#6B7F4F" },
  { name: "Maple Leaves", color: "#A23B1C" },
  { name: "Gravy Boats", color: "#4A3426" },
  { name: "Corn Cobs", color: "#9E8A1F" },
];

export function wordCount(text) {
  return String(text || "").trim().split(/\s+/).filter(Boolean).length;
}

// Claude Haiku 5.5 list price per million tokens, for prompts of 100K tokens or fewer (ours are tiny).
export const AI_PRICING = { model: "claude-haiku-5-5", inputPerMTok: 0.1, outputPerMTok: 0.5 };
