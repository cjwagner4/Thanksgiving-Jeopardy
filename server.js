import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { query, withTransaction, migrate } from "./db.js";
import { seedOnStartupIfAsked } from "./seed.js";
import { DEFAULT_CATEGORIES, LIMITS, TEAM_PRESETS, AI_PRICING, wordCount } from "./config.js";
import { heuristicSplit, normalizeEntries, normalizationEnabled } from "./normalize.js";
import { generateBoard, canTeamPlay, nextTeamId, firstTeamId } from "./board.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json({ limit: "200kb" }));
app.use(express.static(path.join(here, "public"), { extensions: ["html"] }));

class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
const bad = (msg, details) => new HttpError(400, msg, details);

const cleanName = (s) => String(s || "").replace(/\s+/g, " ").trim().slice(0, 40);
const nameKey = (s) => cleanName(s).toLowerCase().replace(/[^a-z0-9]/g, "");
const toInt = (v) => {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : null;
};

// ---------- Families ----------

// Four letters, skipping I and O so codes are easy to read aloud.
const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
function randomCode() {
  let c = "";
  for (let i = 0; i < 4; i++) c += CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)];
  return c;
}

async function createFamily(rawName) {
  const name = cleanName(rawName);
  if (!name) throw bad("Give your family a name.");
  for (let attempt = 0; attempt < 20; attempt++) {
    const code = randomCode();
    const { rows } = await query(
      "INSERT INTO families (name, code) VALUES ($1, $2) ON CONFLICT (code) DO NOTHING RETURNING id, name, code",
      [name, code]
    );
    if (rows.length) {
      const fam = rows[0];
      for (const [i, c] of DEFAULT_CATEGORIES.entries()) {
        await query("INSERT INTO categories (family_id, label, prompt, example, position) VALUES ($1, $2, $3, $4, $5)", [
          fam.id,
          c.label,
          c.prompt,
          c.example,
          i,
        ]);
      }
      return fam;
    }
  }
  throw new HttpError(500, "Couldn't make a unique code. Try again.");
}

async function familyCategories(familyId, db = { query }) {
  const { rows } = await db.query(
    "SELECT id, label, prompt, example, position FROM categories WHERE family_id = $1 ORDER BY position, id",
    [familyId]
  );
  return rows;
}

// Every family-scoped request sends the family code in a header.
async function family(req, _res, next) {
  const code = String(req.get("x-family-code") || "").trim().toUpperCase();
  if (!code) return next(new HttpError(401, "Join or create a family first."));
  const { rows } = await query("SELECT id, name, code FROM families WHERE code = $1", [code]);
  if (!rows.length) return next(new HttpError(401, "That family code isn't recognized."));
  req.family = rows[0];
  next();
}

// The admin page stays locked until ADMIN_CODE is set on the server, and then needs that code.
function admin(req, _res, next) {
  const required = process.env.ADMIN_CODE;
  if (!required) return next(new HttpError(403, "Admin is turned off. Set ADMIN_CODE on the server to turn it on."));
  if (req.get("x-admin-code") !== required) return next(new HttpError(401, "Admin code required."));
  next();
}

// Rename a family and/or give it a fresh code. Used by the family's own settings and by admin.
async function updateFamily(id, { name, newCode } = {}) {
  if (name !== undefined) {
    const clean = cleanName(name);
    if (!clean) throw bad("Name can't be empty.");
    await query("UPDATE families SET name = $1 WHERE id = $2", [clean, id]);
  }
  if (newCode) {
    for (let attempt = 0; attempt < 20; attempt++) {
      try {
        await query("UPDATE families SET code = $1 WHERE id = $2", [randomCode(), id]);
        break;
      } catch (err) {
        if (err.code !== "23505") throw err; // unique violation: try another code
      }
    }
  }
  const { rows } = await query("SELECT id, name, code FROM families WHERE id = $1", [id]);
  if (!rows.length) throw new HttpError(404, "Family not found.");
  return rows[0];
}

app.get("/api/config", (_req, res) => {
  res.json({ limits: LIMITS, teamPresets: TEAM_PRESETS, normalization: normalizationEnabled });
});

app.post("/api/families", async (req, res) => {
  res.status(201).json(await createFamily(req.body?.name));
});

app.post("/api/families/join", async (req, res) => {
  const code = String(req.body?.code || "").trim().toUpperCase();
  const name = nameKey(req.body?.name);
  const { rows } = await query("SELECT id, name, code FROM families WHERE code = $1", [code]);
  if (!rows.length || (name && nameKey(rows[0].name) !== name)) {
    throw new HttpError(404, "No family matches that name and code.");
  }
  res.json(rows[0]);
});

app.get("/api/family", family, async (req, res) => {
  res.json({ ...req.family, categories: await familyCategories(req.family.id) });
});

// A family that's logged in (name + code) can rename itself or get a new code.
app.patch("/api/family", family, async (req, res) => {
  const { name, newCode } = req.body || {};
  const updated = await updateFamily(req.family.id, { name, newCode: Boolean(newCode) });
  res.json({ ...updated, categories: await familyCategories(updated.id) });
});

// ---------- Categories (each family has its own) ----------

const cleanText = (s, max) => String(s || "").replace(/\s+/g, " ").trim().slice(0, max);

app.get("/api/categories", family, async (req, res) => {
  res.json(await familyCategories(req.family.id));
});

app.post("/api/categories", family, async (req, res) => {
  const label = cleanText(req.body?.label, 30);
  if (!label) throw bad("Give the category a name.");
  const cats = await familyCategories(req.family.id);
  if (cats.length >= LIMITS.maxCategories) throw bad(`A family can have up to ${LIMITS.maxCategories} categories.`);
  if (cats.some((c) => c.label.toLowerCase() === label.toLowerCase())) throw bad("You already have that category.");
  const position = cats.length ? Math.max(...cats.map((c) => c.position)) + 1 : 0;
  const { rows } = await query(
    "INSERT INTO categories (family_id, label, prompt, example, position) VALUES ($1, $2, $3, $4, $5) RETURNING id, label, prompt, example, position",
    [req.family.id, label, cleanText(req.body?.prompt, 80), cleanText(req.body?.example, 80), position]
  );
  res.status(201).json(rows[0]);
});

app.patch("/api/categories/:id", family, async (req, res) => {
  const id = toInt(req.params.id);
  const cats = await familyCategories(req.family.id);
  const cat = cats.find((c) => c.id === id);
  if (!cat) throw new HttpError(404, "Category not found.");
  const label = req.body?.label !== undefined ? cleanText(req.body.label, 30) : cat.label;
  if (!label) throw bad("Give the category a name.");
  if (cats.some((c) => c.id !== id && c.label.toLowerCase() === label.toLowerCase())) throw bad("You already have that category.");
  const prompt = req.body?.prompt !== undefined ? cleanText(req.body.prompt, 80) : cat.prompt;
  const example = req.body?.example !== undefined ? cleanText(req.body.example, 80) : cat.example;
  // move: -1 or 1 swaps with the neighbor
  const move = toInt(req.body?.move);
  await withTransaction(async (db) => {
    await db.query("UPDATE categories SET label = $1, prompt = $2, example = $3 WHERE id = $4", [label, prompt, example, id]);
    if (move === -1 || move === 1) {
      const idx = cats.findIndex((c) => c.id === id);
      const other = cats[idx + move];
      if (other) {
        const order = cats.map((c) => c.id);
        [order[idx], order[idx + move]] = [order[idx + move], order[idx]];
        for (const [i, cid] of order.entries()) await db.query("UPDATE categories SET position = $1 WHERE id = $2", [i, cid]);
      }
    }
  });
  res.json(await familyCategories(req.family.id));
});

app.delete("/api/categories/:id", family, async (req, res) => {
  const cats = await familyCategories(req.family.id);
  if (cats.length <= LIMITS.minCategories) throw bad("Keep at least one category.");
  // Removing a category removes its answers too. Games already made keep their copies.
  await query("DELETE FROM categories WHERE id = $1 AND family_id = $2", [toInt(req.params.id), req.family.id]);
  res.json(await familyCategories(req.family.id));
});

// ---------- Admin ----------

app.get("/api/admin/status", (_req, res) => res.json({ enabled: Boolean(process.env.ADMIN_CODE) }));

app.get("/api/admin/families", admin, async (_req, res) => {
  const { rows } = await query(`
    SELECT f.id, f.name, f.code, f.created_at,
      (SELECT count(*)::int FROM players p WHERE p.family_id = f.id) AS players,
      (SELECT count(*)::int FROM submissions s JOIN players p ON p.id = s.player_id WHERE p.family_id = f.id) AS submissions,
      (SELECT count(*)::int FROM games g WHERE g.family_id = f.id) AS games
    FROM families f ORDER BY f.created_at DESC`);
  res.json(rows);
});

app.post("/api/admin/families", admin, async (req, res) => {
  res.status(201).json(await createFamily(req.body?.name));
});

app.patch("/api/admin/families/:id", admin, async (req, res) => {
  res.json(await updateFamily(toInt(req.params.id), req.body || {}));
});

app.delete("/api/admin/families/:id", admin, async (req, res) => {
  await query("DELETE FROM families WHERE id = $1", [toInt(req.params.id)]);
  res.status(204).end();
});

// ---------- AI usage ----------

async function logAiCall(fam, playerName, c) {
  try {
    await query(
      `INSERT INTO ai_calls (family_id, family_name, player_name, model, entries, status, input_tokens, output_tokens, duration_ms, error)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [fam.id, fam.name, playerName, c.model, c.entries, c.status, c.inputTokens, c.outputTokens, c.ms, c.error]
    );
  } catch (err) {
    console.error("Couldn't log AI call:", err.message);
  }
}

const costOf = (input, output) => (input * AI_PRICING.inputPerMTok + output * AI_PRICING.outputPerMTok) / 1e6;

app.get("/api/admin/ai", admin, async (_req, res) => {
  // Every query reads ai_calls as "a", so these names never clash with the families table.
  const sums = `count(*)::int AS calls,
      count(*) FILTER (WHERE a.status = 'ok')::int AS ok,
      count(*) FILTER (WHERE a.status = 'refused')::int AS refused,
      count(*) FILTER (WHERE a.status = 'error')::int AS errors,
      count(*) FILTER (WHERE a.status = 'no_key')::int AS no_key,
      coalesce(sum(a.entries), 0)::int AS entries,
      coalesce(sum(a.entries) FILTER (WHERE a.status = 'ok'), 0)::int AS cleaned,
      coalesce(sum(a.input_tokens), 0)::bigint AS input_tokens,
      coalesce(sum(a.output_tokens), 0)::bigint AS output_tokens,
      max(a.created_at) AS last_at`;
  const [{ rows: [totals] }, { rows: byFamily }, { rows: byDay }, { rows: recent }] = await Promise.all([
    query(`SELECT ${sums}, coalesce(avg(a.duration_ms) FILTER (WHERE a.status = 'ok'), 0)::int AS avg_ms FROM ai_calls a`),
    query(`SELECT coalesce(f.name, a.family_name, 'Deleted family') AS family, ${sums}
           FROM ai_calls a LEFT JOIN families f ON f.id = a.family_id
           GROUP BY 1 ORDER BY input_tokens DESC, calls DESC`),
    query(`SELECT to_char(date_trunc('day', a.created_at), 'YYYY-MM-DD') AS day, ${sums}
           FROM ai_calls a WHERE a.created_at > now() - interval '14 days' GROUP BY 1 ORDER BY 1 DESC`),
    query(`SELECT a.created_at, coalesce(f.name, a.family_name) AS family, a.player_name, a.entries, a.status,
                  a.input_tokens, a.output_tokens, a.duration_ms, a.error
           FROM ai_calls a LEFT JOIN families f ON f.id = a.family_id ORDER BY a.created_at DESC LIMIT 50`),
  ]);
  const withCost = (r) => ({ ...r, input_tokens: Number(r.input_tokens), output_tokens: Number(r.output_tokens), cost: costOf(Number(r.input_tokens), Number(r.output_tokens)) });
  res.json({
    enabled: normalizationEnabled,
    pricing: AI_PRICING,
    totals: withCost(totals),
    byFamily: byFamily.map(withCost),
    byDay: byDay.map(withCost),
    recent: recent.map((r) => ({ ...r, cost: costOf(r.input_tokens, r.output_tokens) })),
  });
});

// ---------- Players and submissions ----------

async function playersWithCounts(familyId) {
  const cats = await familyCategories(familyId);
  const { rows: players } = await query(
    "SELECT id, name, updated_at FROM players WHERE family_id = $1 ORDER BY lower(name)",
    [familyId]
  );
  const { rows: counts } = await query(
    `SELECT s.player_id, s.category_id, count(*)::int AS n
     FROM submissions s JOIN players p ON p.id = s.player_id
     WHERE p.family_id = $1 GROUP BY s.player_id, s.category_id`,
    [familyId]
  );
  return players.map((p) => {
    const c = Object.fromEntries(cats.map((k) => [k.id, 0]));
    for (const row of counts) if (row.player_id === p.id && row.category_id in c) c[row.category_id] = row.n;
    const complete = cats.every((k) => c[k.id] >= LIMITS.minPerCategory);
    return { ...p, counts: c, complete };
  });
}

app.get("/api/players", family, async (req, res) => {
  res.json(await playersWithCounts(req.family.id));
});

app.get("/api/players/lookup", family, async (req, res) => {
  const key = nameKey(req.query.name);
  const { rows } = await query("SELECT id, name FROM players WHERE family_id = $1 AND name_key = $2", [
    req.family.id,
    key,
  ]);
  if (!rows.length) return res.json({ found: false });
  res.json({ found: true, player: rows[0], entries: await entriesFor(rows[0].id) });
});

async function entriesFor(playerId, db = { query }) {
  const { rows } = await db.query(
    "SELECT category_id, raw_text, clue_text FROM submissions WHERE player_id = $1 ORDER BY category_id, position, id",
    [playerId]
  );
  const entries = {};
  for (const s of rows) (entries[s.category_id] ||= []).push({ text: s.raw_text, clue: s.clue_text });
  return entries;
}

function validateEntries(body, cats) {
  const errors = {};
  const name = cleanName(body?.name);
  if (!name) errors.name = "Add your name.";
  else if (!nameKey(name)) errors.name = "Use at least one letter or number in your name.";

  const list = [];
  for (const cat of cats) {
    const key = cat.id;
    const raw = Array.isArray(body?.entries?.[key]) ? body.entries[key] : [];
    // Keep line breaks for now: they tell the splitter where one thing ends and the next begins.
    const items = raw
      .map((t) => String(t || "").split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n"))
      .filter(Boolean);
    // A short category still saves; the player just isn't ready to play until it has enough.
    if (items.length > LIMITS.maxPerCategory) {
      errors[key] = `No more than ${LIMITS.maxPerCategory}.`;
    } else if (items.some((t) => t.length > LIMITS.maxChars)) {
      errors[key] = `Keep each answer under ${LIMITS.maxChars} characters.`;
    }
    items.forEach((text, position) => list.push({ category_id: key, label: cat.label, text, position }));
  }
  return { name, list, errors };
}

// How many more answers each category needs before this player is ready to play.
function shortAfter(entries, cats) {
  const out = {};
  for (const c of cats) {
    const need = LIMITS.minPerCategory - (entries?.[c.id]?.length || 0);
    if (need > 0) out[c.id] = need;
  }
  return out;
}

app.post("/api/submissions", family, async (req, res) => {
  const cats = await familyCategories(req.family.id);
  const { name, list, errors } = validateEntries(req.body, cats);
  if (Object.keys(errors).length) {
    // Reasons only, never the answers themselves, so a failed save can be diagnosed from the logs.
    const why = Object.entries(errors).map(([k, v]) => `${cats.find((c) => String(c.id) === String(k))?.label || k}: ${v}`);
    console.log(`Submission not saved (${req.family.name}): ${why.join("; ")}`);
    throw bad("Some answers need another look.", errors);
  }
  if (!list.length) throw bad("Add at least one answer before saving.");

  const key = nameKey(name);
  const { rows: existingPlayer } = await query(
    "SELECT id FROM players WHERE family_id = $1 AND name_key = $2",
    [req.family.id, key]
  );

  // Keep entries that didn't change, so their game history and cleanup survive an edit.
  let keep = new Map();
  if (existingPlayer.length) {
    const { rows } = await query("SELECT id, category_id, raw_text, clue_text FROM submissions WHERE player_id = $1", [
      existingPlayer[0].id,
    ]);
    keep = new Map(rows.map((r) => [`${r.category_id}\u0000${r.raw_text}`, r]));
  }
  const fresh = list.filter((e) => !keep.has(`${e.category_id}\u0000${e.text}`));
  const { results, usedModel, call } = await normalizeEntries(name, fresh);
  if (call) await logAiCall(req.family, name, call);
  const partsFor = new Map(fresh.map((e, i) => [e, results[i].parts]));

  // One thing per box: an answer that held several things becomes several answers in the same category,
  // up to the category's limit. Kept answers stay as they are.
  const final = [];
  const splits = [];
  const dropped = {};
  for (const cat of cats) {
    const seenText = new Set();
    const out = [];
    for (const e of list.filter((x) => x.category_id === cat.id)) {
      const parts = keep.has(`${e.category_id}\u0000${e.text}`) ? [{ text: e.text, keep: true }] : partsFor.get(e);
      if (parts.length > 1) splits.push({ category_id: cat.id, from: e.text, into: parts.map((p) => p.text) });
      for (const p of parts) {
        const k = p.text.toLowerCase();
        if (seenText.has(k)) continue;
        seenText.add(k);
        out.push({ category_id: cat.id, text: p.text, clue: p.clue, keep: Boolean(p.keep) });
      }
    }
    if (out.length > LIMITS.maxPerCategory) dropped[cat.id] = out.length - LIMITS.maxPerCategory;
    out.slice(0, LIMITS.maxPerCategory).forEach((x, position) => final.push({ ...x, position }));
  }

  const result = await withTransaction(async (db) => {
    let playerId;
    if (existingPlayer.length) {
      playerId = existingPlayer[0].id;
      await db.query("UPDATE players SET name = $1, updated_at = now() WHERE id = $2", [name, playerId]);
    } else {
      const { rows } = await db.query(
        "INSERT INTO players (family_id, name, name_key) VALUES ($1, $2, $3) RETURNING id",
        [req.family.id, name, key]
      );
      playerId = rows[0].id;
    }

    const keptIds = [];
    for (const e of final.filter((x) => x.keep)) {
      const k = `${e.category_id}\u0000${e.text}`;
      const old = keep.get(k);
      if (old) {
        keptIds.push(old.id);
        await db.query("UPDATE submissions SET position = $1 WHERE id = $2", [e.position, old.id]);
        keep.delete(k);
      }
    }
    await db.query("DELETE FROM submissions WHERE player_id = $1 AND NOT (id = ANY($2::int[]))", [playerId, keptIds]);
    for (const e of final.filter((x) => !x.keep)) {
      await db.query(
        "INSERT INTO submissions (player_id, category_id, raw_text, clue_text, position) VALUES ($1, $2, $3, $4, $5)",
        [playerId, e.category_id, e.text, e.clue, e.position]
      );
    }
    return { playerId, entries: await entriesFor(playerId, db) };
  });

  res.status(201).json({ player: { id: result.playerId, name }, entries: result.entries, cleanedByAI: usedModel, splits, dropped, short: shortAfter(result.entries, cats) });
});

app.delete("/api/players/:id", family, async (req, res) => {
  await query("DELETE FROM players WHERE id = $1 AND family_id = $2", [toInt(req.params.id), req.family.id]);
  res.status(204).end();
});

// ---------- Stats ----------

app.get("/api/stats", family, async (req, res) => {
  const { rows } = await query(
    `SELECT s.id, s.category_id, p.name AS player,
       EXISTS (SELECT 1 FROM clues c WHERE c.submission_id = s.id AND c.used) AS played,
       EXISTS (SELECT 1 FROM clues c WHERE c.submission_id = s.id) AS boarded
     FROM submissions s JOIN players p ON p.id = s.player_id
     WHERE p.family_id = $1`,
    [req.family.id]
  );
  const { rows: g } = await query(
    "SELECT count(*)::int AS games, count(*) FILTER (WHERE status = 'finished')::int AS finished FROM games WHERE family_id = $1",
    [req.family.id]
  );
  const tally = (list) => ({
    total: list.length,
    played: list.filter((r) => r.played).length,
    unplayed: list.filter((r) => !r.played).length,
  });
  const cats = await familyCategories(req.family.id);
  const byCategory = cats.map((c) => ({ id: c.id, label: c.label, ...tally(rows.filter((r) => r.category_id === c.id)) }));
  const names = [...new Set(rows.map((r) => r.player))].sort((a, b) => a.localeCompare(b));
  const byPlayer = names.map((name) => ({ name, ...tally(rows.filter((r) => r.player === name)) }));
  res.json({ ...tally(rows), players: names.length, games: g[0].games, finishedGames: g[0].finished, byCategory, byPlayer });
});

// ---------- Games ----------

async function loadGame(gameId, familyId) {
  const { rows: games } = await query("SELECT * FROM games WHERE id = $1 AND family_id = $2", [gameId, familyId]);
  if (!games.length) throw new HttpError(404, "Game not found.");
  const game = games[0];
  const { rows: teams } = await query("SELECT * FROM teams WHERE game_id = $1 ORDER BY position", [gameId]);
  const { rows: members } = await query(
    "SELECT team_id, player_id, player_name FROM team_players WHERE game_id = $1 ORDER BY player_name",
    [gameId]
  );
  const { rows: clues } = await query("SELECT * FROM clues WHERE game_id = $1 ORDER BY col_idx, row_idx", [gameId]);
  return { game, teams, members, clues };
}

function publicState({ game, teams, members, clues }) {
  return {
    game: {
      id: game.id,
      name: game.name,
      rows: game.rows_per_category,
      categories: game.categories,
      wrongPenalty: game.wrong_penalty,
      currentTeamId: game.current_team_id,
      status: game.status,
    },
    teams: teams.map((t) => ({
      id: t.id,
      name: t.name,
      color: t.color,
      score: t.score,
      players: members.filter((m) => m.team_id === t.id).map((m) => ({ id: m.player_id, name: m.player_name })),
    })),
    players: members
      .map((m) => ({ id: m.player_id, name: m.player_name, teamId: m.team_id }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    clues: clues.map((c) => ({
      id: c.id,
      category: c.category,
      col: c.col_idx,
      row: c.row_idx,
      value: c.value,
      text: c.clue_text,
      lockedTeamId: c.locked_team_id,
      used: c.used,
      attempts: c.result?.attempts || [],
      // The answer stays on the server until the clue is finished.
      answer: c.used ? c.answer_name : null,
    })),
  };
}

app.get("/api/games", family, async (req, res) => {
  const { rows } = await query(
    `SELECT g.id, g.name, g.status, g.created_at,
       (SELECT count(*)::int FROM clues c WHERE c.game_id = g.id) AS clues,
       (SELECT count(*)::int FROM clues c WHERE c.game_id = g.id AND c.used) AS played
     FROM games g WHERE g.family_id = $1 ORDER BY g.created_at DESC`,
    [req.family.id]
  );
  res.json(rows);
});

app.post("/api/games", family, async (req, res) => {
  const body = req.body || {};
  const teamsIn = Array.isArray(body.teams) ? body.teams : [];
  if (teamsIn.length < LIMITS.minTeams || teamsIn.length > LIMITS.maxTeams) {
    throw bad(`Use ${LIMITS.minTeams} to ${LIMITS.maxTeams} teams.`);
  }

  const roster = await playersWithCounts(req.family.id);
  const rosterById = new Map(roster.map((p) => [p.id, p]));
  const seen = new Set();
  const teams = teamsIn.map((t, i) => {
    const ids = (Array.isArray(t.playerIds) ? t.playerIds : []).map(toInt);
    for (const id of ids) {
      const p = rosterById.get(id);
      if (!p) throw bad("One of the players isn't in this family.");
      if (!p.complete) throw bad(`${p.name} hasn't finished submitting yet.`);
      if (seen.has(id)) throw bad(`${p.name} is on two teams.`);
      seen.add(id);
    }
    if (!ids.length) throw bad("Every team needs at least one player.");
    const preset = TEAM_PRESETS[i % TEAM_PRESETS.length];
    return {
      name: cleanName(t.name) || preset.name,
      color: /^#[0-9a-f]{6}$/i.test(t.color || "") ? t.color : preset.color,
      playerIds: ids,
    };
  });
  if (seen.size > LIMITS.maxPlayersPerGame) throw bad(`A game can have up to ${LIMITS.maxPlayersPerGame} players.`);

  const perPlayer = toInt(body.perPlayer) === 2 ? 2 : 1;
  if (seen.size * perPlayer > LIMITS.maxRows) throw bad(`Two clues each only works with ${LIMITS.maxRows / 2} players or fewer.`);

  const playerIds = [...seen];
  const { rows: subs } = await query(
    `SELECT s.id, s.player_id, s.category_id, s.clue_text,
       (SELECT count(*)::int FROM clues c WHERE c.submission_id = s.id AND c.used) AS played_count,
       (SELECT count(*)::int FROM clues c WHERE c.submission_id = s.id) AS boarded_count
     FROM submissions s WHERE s.player_id = ANY($1::int[])`,
    [playerIds]
  );

  const cats = await familyCategories(req.family.id);
  const state = await withTransaction(async (db) => {
    const name = cleanName(body.name) || `Thanksgiving ${new Date().getFullYear()}`;
    const { rows: g } = await db.query(
      `INSERT INTO games (family_id, name, rows_per_category, per_player, wrong_penalty, categories)
       VALUES ($1, $2, 0, $3, $4, $5) RETURNING id`,
      [req.family.id, name, perPlayer, Boolean(body.wrongPenalty), JSON.stringify(cats.map((c) => c.label))]
    );
    const gameId = g[0].id;

    const teamRows = [];
    for (const [i, t] of teams.entries()) {
      const { rows } = await db.query(
        "INSERT INTO teams (game_id, name, color, position) VALUES ($1, $2, $3, $4) RETURNING id, position",
        [gameId, t.name, t.color, i]
      );
      teamRows.push(rows[0]);
      for (const pid of t.playerIds) {
        await db.query("INSERT INTO team_players (game_id, team_id, player_id, player_name) VALUES ($1, $2, $3, $4)", [
          gameId,
          rows[0].id,
          pid,
          rosterById.get(pid).name,
        ]);
      }
    }

    const players = teams.flatMap((t, i) =>
      t.playerIds.map((pid) => ({ id: pid, name: rosterById.get(pid).name, teamId: teamRows[i].id }))
    );
    const board = generateBoard({ players, submissions: subs, categories: cats, perPlayer });
    for (const c of board.clues) {
      await db.query(
        `INSERT INTO clues (game_id, category, col_idx, row_idx, value, submission_id, clue_text, answer_name, submitter_player_id, locked_team_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [gameId, c.category, c.col, c.row, c.value, c.submission_id, c.clue_text, c.answer_name, c.submitter_player_id, c.locked_team_id]
      );
    }
    const first = firstTeamId(teamRows, board.clues.map((c) => ({ ...c, used: false })));
    await db.query("UPDATE games SET rows_per_category = $1, current_team_id = $2 WHERE id = $3", [board.rows, first, gameId]);
    return gameId;
  });

  res.status(201).json(publicState(await loadGame(state, req.family.id)));
});

app.get("/api/games/:id", family, async (req, res) => {
  res.json(publicState(await loadGame(toInt(req.params.id), req.family.id)));
});

// Advance the turn after a clue is finished; ends the game when nobody can play.
async function finishClue(db, gameId, clueId, result) {
  await db.query("UPDATE clues SET used = true, result = $1 WHERE id = $2", [JSON.stringify(result), clueId]);
  const { rows: g } = await db.query("SELECT current_team_id, status FROM games WHERE id = $1", [gameId]);
  if (g[0].status === "finished") return; // peeking at leftover clues after the game
  const { rows: teams } = await db.query("SELECT id, position FROM teams WHERE game_id = $1", [gameId]);
  const { rows: clues } = await db.query("SELECT locked_team_id, used FROM clues WHERE game_id = $1", [gameId]);
  const next = nextTeamId(teams, clues, g[0].current_team_id);
  await db.query("UPDATE games SET current_team_id = $1, status = $2 WHERE id = $3", [
    next,
    next === null ? "finished" : "active",
    gameId,
  ]);
}

app.post("/api/games/:id/clues/:clueId/guess", family, async (req, res) => {
  const gameId = toInt(req.params.id);
  const clueId = toInt(req.params.clueId);
  const teamId = toInt(req.body?.teamId);
  const guessId = toInt(req.body?.playerId);

  const outcome = await withTransaction(async (db) => {
    const { rows: g } = await db.query("SELECT * FROM games WHERE id = $1 AND family_id = $2 FOR UPDATE", [
      gameId,
      req.family.id,
    ]);
    if (!g.length) throw new HttpError(404, "Game not found.");
    if (g[0].status === "finished") throw bad("This game is over.");
    const { rows: c } = await db.query("SELECT * FROM clues WHERE id = $1 AND game_id = $2", [clueId, gameId]);
    if (!c.length) throw new HttpError(404, "Clue not found.");
    const clue = c[0];
    if (clue.used) throw bad("That clue has already been played.");
    if (!canTeamPlay(clue, teamId)) throw bad("A team can't answer a clue written by one of its own players.");

    const attempts = clue.result?.attempts || [];
    if (!attempts.length && teamId !== g[0].current_team_id) throw bad("The team that picked the clue answers first.");
    if (attempts.some((a) => a.teamId === teamId)) throw bad("This team already guessed on this clue.");

    const { rows: guessRows } = await db.query(
      "SELECT player_id, player_name FROM team_players WHERE game_id = $1 AND player_id = $2",
      [gameId, guessId]
    );
    if (!guessRows.length) throw bad("Pick a player from this game.");

    const correct = guessId === clue.submitter_player_id;
    const delta = correct ? clue.value : g[0].wrong_penalty ? -clue.value : 0;
    if (delta) await db.query("UPDATE teams SET score = score + $1 WHERE id = $2 AND game_id = $3", [delta, teamId, gameId]);

    attempts.push({ teamId, guessPlayerId: guessId, guessName: guessRows[0].player_name, correct, delta });
    const result = { attempts, winnerTeamId: correct ? teamId : null };

    const { rows: teams } = await db.query("SELECT id FROM teams WHERE game_id = $1", [gameId]);
    const stealable = teams.filter((t) => t.id !== clue.locked_team_id && !attempts.some((a) => a.teamId === t.id));

    if (correct || stealable.length === 0) {
      await finishClue(db, gameId, clueId, result);
    } else {
      await db.query("UPDATE clues SET result = $1 WHERE id = $2", [JSON.stringify(result), clueId]);
    }
    return { correct, delta, done: correct || stealable.length === 0 };
  });

  const state = publicState(await loadGame(gameId, req.family.id));
  res.json({ ...outcome, state });
});

// Nobody got it (or the host skips): reveal the answer and move on.
app.post("/api/games/:id/clues/:clueId/close", family, async (req, res) => {
  const gameId = toInt(req.params.id);
  const clueId = toInt(req.params.clueId);
  await withTransaction(async (db) => {
    const { rows: g } = await db.query("SELECT id FROM games WHERE id = $1 AND family_id = $2 FOR UPDATE", [
      gameId,
      req.family.id,
    ]);
    if (!g.length) throw new HttpError(404, "Game not found.");
    const { rows: c } = await db.query("SELECT used, result FROM clues WHERE id = $1 AND game_id = $2", [clueId, gameId]);
    if (!c.length) throw new HttpError(404, "Clue not found.");
    if (!c[0].used) {
      await finishClue(db, gameId, clueId, { attempts: c[0].result?.attempts || [], winnerTeamId: null });
    }
  });
  res.json(publicState(await loadGame(gameId, req.family.id)));
});

app.post("/api/games/:id/score", family, async (req, res) => {
  const gameId = toInt(req.params.id);
  const delta = toInt(req.body?.delta);
  if (!delta || Math.abs(delta) > 100000) throw bad("Pick an amount.");
  await loadGame(gameId, req.family.id);
  await query("UPDATE teams SET score = score + $1 WHERE id = $2 AND game_id = $3", [delta, toInt(req.body?.teamId), gameId]);
  res.json(publicState(await loadGame(gameId, req.family.id)));
});

app.post("/api/games/:id/turn", family, async (req, res) => {
  const gameId = toInt(req.params.id);
  const teamId = toInt(req.body?.teamId);
  const state = await loadGame(gameId, req.family.id);
  if (!state.teams.some((t) => t.id === teamId)) throw bad("That team isn't in this game.");
  await query("UPDATE games SET current_team_id = $1 WHERE id = $2", [teamId, gameId]);
  res.json(publicState(await loadGame(gameId, req.family.id)));
});

app.post("/api/games/:id/finish", family, async (req, res) => {
  const gameId = toInt(req.params.id);
  await loadGame(gameId, req.family.id);
  await query("UPDATE games SET status = 'finished' WHERE id = $1", [gameId]);
  res.json(publicState(await loadGame(gameId, req.family.id)));
});

app.delete("/api/games/:id", family, async (req, res) => {
  await query("DELETE FROM games WHERE id = $1 AND family_id = $2", [toInt(req.params.id), req.family.id]);
  res.status(204).end();
});

// ---------- Errors ----------

app.use("/api", (_req, _res, next) => next(new HttpError(404, "Not found.")));

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  const status = err.status || (err.type === "entity.parse.failed" ? 400 : 500);
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? "Something went wrong on our end." : err.message, details: err.details });
});

const port = Number(process.env.PORT) || 3000;
await migrate();
await seedOnStartupIfAsked();
app.listen(port, () => {
  console.log(`Thanksgiving Jeopardy is running on port ${port}`);
  console.log(normalizationEnabled ? "Haiku cleanup is on." : "Haiku cleanup is off (no ANTHROPIC_API_KEY).");
});
