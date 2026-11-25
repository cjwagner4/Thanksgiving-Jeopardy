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

test("every player is in every column, unused items first", () => {
  const many = Array.from({ length: 10 }, (_, i) => ({ id: 500 + i, name: `P${i}`, teamId: 900 + (i % 3) }));
  const cats4 = [1, 2, 3, 4].map((id) => ({ id, label: `C${id}` }));
  let n = 0;
  const rows = [];
  for (const p of many) for (const c of cats4) for (let i = 0; i < 4; i++) {
    rows.push({ id: ++n, player_id: p.id, category_id: c.id, clue_text: `${p.id}-${c.id}-${i}`, played_count: i === 3 ? 0 : 2, boarded_count: 1 });
  }
  for (let round = 0; round < 20; round++) {
    const { rows: r, clues } = generateBoard({ players: many, submissions: rows, categories: cats4 });
    assert.equal(r, 10);
    for (const c of cats4) {
      const col = clues.filter((x) => x.category === c.label);
      assert.deepEqual(col.map((x) => x.submitter_player_id).sort(), many.map((p) => p.id).sort());
      for (const x of col) assert.match(x.clue_text, /-3$/); // the unplayed one
    }
  }
});

test("a player whose items are all played reuses their least-played one", () => {
  const subs2 = [
    { id: 1, player_id: 10, category_id: 1, clue_text: "a-old", played_count: 3, boarded_count: 3 },
    { id: 2, player_id: 10, category_id: 1, clue_text: "a-less", played_count: 1, boarded_count: 1 },
    { id: 3, player_id: 11, category_id: 1, clue_text: "b-new", played_count: 0, boarded_count: 0 },
  ];
  const { rows, clues } = generateBoard({ players: players.slice(0, 2), submissions: subs2, categories: cats.slice(0, 1) });
  assert.equal(rows, 2);
  assert.deepEqual(clues.map((c) => c.clue_text).sort(), ["a-less", "b-new"]);
});

test("a player with nothing in a category is the only one skipped, and rows fit the tallest column", () => {
  const subs3 = subs.filter((s) => !(s.player_id === 12 && s.category_id === 2));
  const { rows, clues } = generateBoard({ players, submissions: subs3, categories: cats });
  assert.equal(rows, 3);
  assert.equal(clues.filter((c) => c.category === "Grateful For").length, 3);
  const dish = clues.filter((c) => c.category === "Favorite Dish");
  assert.deepEqual(dish.map((c) => c.submitter_player_id).sort(), [10, 11]);
});

test("twelve one-player teams each get a clue in every column", () => {
  const twelve = Array.from({ length: 12 }, (_, i) => ({ id: 700 + i, name: `T${i}`, teamId: 800 + i }));
  const s12 = twelve.flatMap((p, i) => cats.flatMap((c) => [0, 1].map((k) => ({ id: 1000 + i * 10 + c.id * 2 + k, player_id: p.id, category_id: c.id, clue_text: `${p.id}/${c.id}/${k}` }))));
  const { rows, clues } = generateBoard({ players: twelve, submissions: s12, categories: cats });
  assert.equal(rows, 12);
  for (const c of cats) assert.equal(new Set(clues.filter((x) => x.category === c.label).map((x) => x.locked_team_id)).size, 12);
  const teams = twelve.map((p, i) => ({ id: p.teamId, position: i }));
  assert.equal(nextTeamId(teams, clues.map((c) => ({ ...c, used: false })), 811), 800);
});
