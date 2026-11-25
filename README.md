# Thanksgiving Jeopardy

A light, phone-friendly party game. Everyone in the family submits short answers to a few categories ("Grateful For", "Food Hot Take" and so on). Then teams play a Jeopardy-style board built from those answers, and the question for every clue is: **who wrote this?**

## How it plays

1. **Families.** Someone creates a family and gets a four-letter code plus an invite link (`/join?family=...&code=...`) that logs people straight in to the submit page. Others can also join with the family name and code. Submissions, categories and games all belong to one family. Once logged in, a family can rename itself, get a new code (which turns off the old code and old links), and edit its categories and players under **Family settings**.
2. **Submit.** Each person enters their name and 2 to 5 answers per category, aiming for 5 to 10 words each. People can come back under the same name to edit. If an `ANTHROPIC_API_KEY` is set, Claude Haiku tidies each answer into a short third-person clue and strips the writer's name. Without a key the raw text is kept, lightly cleaned, with the writer's name hidden. Each box is for one thing. If someone types a list into one box, Haiku splits it into separate answers in the same category (without a key, lists on separate lines or split by semicolons or bullets are split). Anything past the category's limit of 5 is left out, and the person is told.
3. **Play.** The host picks any number of teams, from 2 up to one per player, and puts up to 12 ready players on them. The whole board is always on screen, phone or TV. The board has one column per category and at least one clue from every player in every category (or two each, for 6 players or fewer). Answers that haven't been played yet are used first. When everything a player wrote in a category has been played, their least-played answer comes back, so a player only drops out of a column if they wrote nothing in that category.
4. **Guessing.** The team whose turn it is picks a clue and guesses who wrote it. A wrong guess can be stolen by another team. A team can never pick, guess or steal a clue written by one of its own players, so nobody is asked about their own answer.
5. **Scoring.** Correct guesses earn the clue's value. Wrong guesses lose points only if the host turns on the classic penalty. The host can adjust scores, set whose turn it is and end the game.

Other pages: **Stats** (how many answers are still unplayed, by category and by player) and **Family settings** (name, code, invite link, categories, players).

**Test family.** `npm run seed:test` adds "Test Family (Demo)": 10 players who have answered every default category, ready to play, with no AI calls. On Railway, set `SEED_TEST_FAMILY=1` on the web service and it seeds once on the next start (the code and invite path are in the deploy logs); it won't come back if you delete it later.

**AI usage.** Each Haiku cleanup call is logged with its family, tokens and result. Admin has an AI usage page with totals, a per-family breakdown, the last 14 days, recent calls and an estimated cost.

**Admin** lives at `/admin` and isn't linked from family screens. It manages every family and stays turned off until `ADMIN_CODE` is set on the server; then it asks for that code.

## Deploy on Railway

One web service and one Postgres service.

1. Create a Railway project and add a **PostgreSQL** database.
2. Add a service from this GitHub repo. Railway detects Node and runs `npm start` (see `railway.json`).
3. On the web service, set these variables:
   - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}` (a reference to the database service). **Required.**
   - `ANTHROPIC_API_KEY`: optional. Turns on Haiku cleanup of answers.
   - `ADMIN_CODE`: the password for `/admin`. Admin stays turned off until this is set.
4. Generate a public domain for the web service.

Tables are created automatically on startup. New families start with seven default categories, which each family can edit.

## Run locally

```
npm install
DATABASE_URL=postgres://localhost:5432/tj npm start
```

Then open http://localhost:3000. Run the board tests with `npm test`.

## Stack

Node 22, Express 5, `pg`, plain HTML/CSS/JS (no build step), and `@anthropic-ai/sdk` for the optional cleanup.
