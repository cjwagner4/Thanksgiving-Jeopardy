import { test } from "node:test";
import assert from "node:assert/strict";
import { generateBoard, nextTeamId, firstTeamId, canTeamPlay } from "../board.js";

const cats = [{ id: 1, label: "Grateful For" }, { id: 2, label: "Favorite Dish" }];
const players = [
  { id: 10, name: "Ann", teamId: 100 },
  { id: 11, name: "Ben", teamId: 100 },
  { id: 12, name: "Cal", teamId: 200 },
];
let sid = 0;
const subs = [];
for (const p of players) for (const c of cats) for (let i = 0; i < 3; i++) {
  subs.push({ id: ++sid, player_id: p.id, category_id: c.id, clue_text: `${p.name} ${c.label} ${i}`, played_count: i === 2 ? 0 : 1, boarded_count: 0 });
}

test("every player appears once in every category", () => {
  const { rows, clues } = generateBoard({ players, submissions: subs, categories: cats, perPlayer: 1 });
  assert.equal(rows, 3);
  assert.equal(clues.length, 6);
  for (const c of cats) {
    const col = clues.filter((x) => x.category === c.label);
    assert.deepEqual(col.map((x) => x.submitter_player_id).sort(), [10, 11, 12]);
    assert.deepEqual(col.map((x) => x.value).sort((a, b) => a - b), [100, 200, 300]);
  }
});

test("unplayed answers are picked first", () => {
  const { clues } = generateBoard({ players, submissions: subs, categories: cats, perPlayer: 1 });
  for (const c of clues) assert.match(c.clue_text, / 2$/);
});

test("two per player doubles the rows", () => {
  const { rows, clues } = generateBoard({ players, submissions: subs, categories: cats, perPlayer: 2 });
  assert.equal(rows, 6);
  assert.equal(clues.length, 12);
});

test("clues are locked to the submitter's team", () => {
  const { clues } = generateBoard({ players, submissions: subs, categories: cats });
  for (const c of clues) assert.equal(c.locked_team_id, players.find((p) => p.id === c.submitter_player_id).teamId);
  const mine = { locked_team_id: 100, used: false };
  assert.equal(canTeamPlay(mine, 100), false);
  assert.equal(canTeamPlay(mine, 200), true);
});

test("turns rotate and skip teams with nothing to pick", () => {
  const teams = [{ id: 100, position: 0 }, { id: 200, position: 1 }, { id: 300, position: 2 }];
  const clues = [{ locked_team_id: 200, used: false }, { locked_team_id: 100, used: true }];
  assert.equal(nextTeamId(teams, clues, 100), 300); // 200 can only see its own clue
  assert.equal(nextTeamId(teams, clues, 300), 100);
  assert.equal(firstTeamId(teams, clues), 100);
  assert.equal(nextTeamId(teams, [{ locked_team_id: 100, used: true }], 100), null);
});
