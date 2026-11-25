import { POINT_STEP } from "./config.js";

export function shuffle(list, rand = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Build a board from the players in a game.
 * Every player gets `perPlayer` clues in every category, so each column has
 * players.length * perPlayer rows. For each player, items that have never been
 * played come first, then items that have never been on a board, then the rest.
 * When every item a player has in a category has been played, their least-played
 * item comes back, so no one drops out of a column while they have anything there.
 *
 * @param {object} opts
 * @param {{id:number, name:string, teamId:number}[]} opts.players
 * @param {{id:number, player_id:number, category_id:number, clue_text:string, played_count?:number, boarded_count?:number}[]} opts.submissions
 * @param {{id:number, label:string}[]} opts.categories  in column order
 * @param {number} opts.perPlayer     clues per player per category (1 or 2)
 * @returns {{rows:number, clues:object[]}}
 */
export function generateBoard({ players, submissions, categories, perPlayer = 1, rand = Math.random }) {
  const clues = [];
  let rows = 0;

  categories.forEach((category, col) => {
    const picked = [];
    for (const p of players) {
      const mine = shuffle(
        submissions.filter((s) => s.player_id === p.id && s.category_id === category.id),
        rand
      ).sort(
        (a, b) =>
          (a.played_count || 0) - (b.played_count || 0) ||
          (a.boarded_count || 0) - (b.boarded_count || 0)
      );
      picked.push(...mine.slice(0, perPlayer).map((s) => ({ s, p })));
    }
    // A column is as tall as the players who have something in it. A player with nothing in a category
    // (say it was added after they submitted) is the only one ever left out of that column.
    rows = Math.max(rows, picked.length);
    shuffle(picked, rand).forEach(({ s, p }, row) => {
      clues.push({
        category: category.label,
        col,
        row,
        value: (row + 1) * POINT_STEP,
        submission_id: s.id,
        clue_text: s.clue_text,
        answer_name: p.name,
        submitter_player_id: p.id,
        locked_team_id: p.teamId,
      });
    });
  });

  return { rows, clues };
}

/** A team may pick or guess a clue only if the clue wasn't written by someone on that team. */
export function canTeamPlay(clue, teamId) {
  return !clue.used && clue.locked_team_id !== teamId;
}

/**
 * The team that picks next: the next team in rotation after `currentTeamId`
 * that still has a clue it's allowed to play. Returns null when the board is done.
 */
export function nextTeamId(teams, clues, currentTeamId) {
  const ordered = [...teams].sort((a, b) => a.position - b.position);
  if (!ordered.length) return null;
  const start = Math.max(0, ordered.findIndex((t) => t.id === currentTeamId));
  for (let step = 1; step <= ordered.length; step++) {
    const team = ordered[(start + step) % ordered.length];
    if (clues.some((c) => canTeamPlay(c, team.id))) return team.id;
  }
  return null;
}

/** First team (by position) that has something to play. */
export function firstTeamId(teams, clues) {
  const ordered = [...teams].sort((a, b) => a.position - b.position);
  const t = ordered.find((team) => clues.some((c) => canTeamPlay(c, team.id)));
  return t ? t.id : null;
}
