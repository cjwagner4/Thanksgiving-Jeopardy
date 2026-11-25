// A ready-to-play test family: 10 players who have each answered every default category.
// Runs once on startup when SEED_TEST_FAMILY=1 is set, or any time with `npm run seed:test`.
// No AI calls are made, so seeding costs nothing.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { query, withTransaction, migrate } from "./db.js";
import { DEFAULT_CATEGORIES } from "./config.js";
import { basicClean } from "./normalize.js";

export const TEST_FAMILY_NAME = "Test Family (Demo)";

// Answers per player, in the order of DEFAULT_CATEGORIES:
// Grateful For, Proud Of, Looking Forward To, Favorite Dish, Thanksgiving Memory, Family Tradition, Food Hot Take.
const PLAYERS = {
  "Turkey Tom": [
    ["A backyard smoker that finally holds steady heat", "Neighbors who return my folding chairs every year"],
    ["Smoking a brisket for fourteen hours without sleeping", "Coaching the rec league team to a winning season"],
    ["Opening day of fishing season up north", "Building a pizza oven next to the grill"],
    ["Smoked turkey with a maple bourbon glaze", "Cornbread stuffing with plenty of sausage and sage"],
    ["The year the deep fryer boiled over everywhere", "Watching overtime football while the pies cooled"],
    ["Carving the bird while everyone critiques my technique", "The backyard flag football game before dinner"],
    ["Turkey is better on the grill than in ovens", "Dark meat is the only meat worth eating"],
  ],
  "Cranberry Carol": [
    ["Thirty years of students who still send cards", "A garden that finally beat the deer this summer"],
    ["Growing tomatoes bigger than my own fist", "Teaching my grandson to read chapter books"],
    ["A quiet week at the lake in June", "Planting a whole row of heirloom pumpkins"],
    ["Homemade cranberry relish with orange zest and pecans", "Green beans fresh from the garden with almonds"],
    ["Hosting twenty two people in a tiny apartment", "The snowstorm that kept everyone here for three days"],
    ["Everyone writes one thankful note for the jar", "Saying grace while holding hands around the table"],
    ["Pecan pie is far too sweet to enjoy", "Leftovers taste better than the actual dinner does"],
  ],
  "Pumpkin Pete": [
    ["Fast wifi so my games never lag anymore", "A little brother who lets me win sometimes"],
    ["Hitting the top rank in my favorite game", "Passing chemistry after almost failing the first test"],
    ["Getting my driver's license this coming spring", "The new console coming out next year"],
    ["Mac and cheese with the crunchy breadcrumb top", "Dinner rolls dipped straight into the gravy boat"],
    ["The year the dog stole a whole drumstick", "Beating grandpa at chess for the very first time"],
    ["Kids table gaming tournament after the dishes", "Racing my cousins to the leftover pie"],
    ["Pumpkin pie tastes like wet cinnamon cardboard honestly", "Cranberry sauce should only come from the can"],
  ],
  "Stuffing Sue": [
    ["Coworkers who cover my night shifts during holidays", "Healthy knees that still run every single morning"],
    ["Running my first full marathon in under five hours", "Finishing my nursing certification while working full time"],
    ["A real vacation with my phone turned off", "Running the Turkey Trot with my whole family"],
    ["Mom's classic stuffing baked outside the bird", "Roasted brussels sprouts with balsamic and bacon bits"],
    ["Working a holiday shift and eating dinner at midnight", "The first Thanksgiving after moving across the country"],
    ["The early morning Turkey Trot before cooking starts", "Everyone naps during the second football game"],
    ["Stuffing cooked inside the turkey is just soggy", "Sweet potatoes do not need any marshmallows on top"],
  ],
  "Gravy Gary": [
    ["A wife who laughs at every one of my jokes", "A boat that starts on the very first try"],
    ["Catching a twenty pound catfish on light line", "My gravy winning the church cook-off two years running"],
    ["Retiring early and fishing every single weekday", "Teaching my granddaughter how to bait a hook"],
    ["Giblet gravy poured over absolutely everything on my plate", "Mashed potatoes with a full stick of butter"],
    ["The year I forgot to thaw the turkey", "Telling the same pilgrim joke for twenty years straight"],
    ["Dad joke competition while the turkey rests", "Pouring the gravy with a ceremonial ladle and speech"],
    ["Gravy counts as a beverage at this table", "Turkey without gravy is just sad dry chicken"],
  ],
  "Pie Patty": [
    ["A new puppy who sleeps through the night", "My oven that bakes four pies at once"],
    ["Opening my own little bakery stand downtown", "Finally mastering a flaky all butter pie crust"],
    ["Selling pies at the holiday craft fair", "Taking the puppy on her first beach trip"],
    ["Bourbon pecan pie with a lattice crust on top", "Apple crumble pie with a scoop of vanilla ice cream"],
    ["Dropping a whole pumpkin pie on the porch steps", "Baking eleven pies the night before Thanksgiving"],
    ["Pie for breakfast the morning after the feast", "Everyone votes on the best pie of the year"],
    ["Store bought crust is fine and nobody can tell", "Whipped cream from a can beats homemade every time"],
  ],
  "Yam Yolanda": [
    ["A new apartment with a view of the mountains", "Friends who visited me in Denver this summer"],
    ["Moving across the country for my dream job", "Hiking my first fourteen thousand foot peak this year"],
    ["Backpacking through Portugal with my best friend", "Learning to ski before the season ends"],
    ["Candied yams with brown sugar and a little cayenne", "Spicy collard greens with smoked turkey wings"],
    ["Spending the holiday in Lisbon eating grilled sardines", "The first Friendsgiving I hosted in a tiny kitchen"],
    ["Video calling the cousins who live overseas", "Taking a long walk after dinner every year"],
    ["Yams and sweet potatoes are not the same thing", "Thanksgiving dinner should always have something spicy"],
  ],
  "Biscuit Bob": [
    ["Fifty two years with the love of my life", "A workshop full of tools and sawdust"],
    ["Building a cradle for my newest great grandchild", "Fixing the old tractor without calling a mechanic"],
    ["Our anniversary trip to the Smoky Mountains", "Finishing the rocking chair I started last winter"],
    ["Buttermilk biscuits with honey butter fresh from the oven", "Oyster stuffing just like my mother used to make"],
    ["Eating turkey in an army mess hall overseas", "The year all the grandkids came home at once"],
    ["Telling the story of how I met grandma", "Watching the parade with coffee and cinnamon rolls"],
    ["Biscuits are better than dinner rolls, no contest", "Oyster stuffing deserves way more respect than it gets"],
  ],
  "Cider Cindy": [
    ["Roommates who feed me when I forget dinner", "Professors who extended my deadline during finals week"],
    ["Scoring the winning goal in the conference semifinal", "Making the dean's list while playing college soccer"],
    ["Studying abroad in Spain next semester", "Graduating and getting my own apartment finally"],
    ["Hot apple cider with a cinnamon stick", "Sweet potato casserole with the crunchy pecan topping"],
    ["My first Thanksgiving home from college, so tired", "Teaching grandma how to send emoji texts"],
    ["Making the cider together on Thanksgiving morning", "Taking a giant family photo on the stairs"],
    ["Apple pie is better than pumpkin pie, sorry", "Thanksgiving deserves more songs than Christmas does"],
  ],
  "Drumstick Dave": [
    ["A healthy baby girl who smiles at everyone", "Grandparents who babysit so we can sleep"],
    ["Surviving the first three months of being a dad", "Assembling the crib without any leftover screws"],
    ["My daughter's very first taste of mashed potatoes", "Sleeping more than four hours in a row"],
    ["Turkey drumsticks eaten caveman style with both hands", "Instant mashed potatoes, because I can't cook"],
    ["Setting off the smoke alarm making rolls", "Bringing store bought pie and pretending I baked it"],
    ["Being banned from the kitchen every single year", "Handing out drumsticks to anyone who asks nicely"],
    ["Instant mashed potatoes are honestly just as good", "Thanksgiving dinner at noon is way too early"],
  ],
};

const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const randomCode = () => Array.from({ length: 4 }, () => CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)]).join("");
const nameKey = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");

export const testPlayers = PLAYERS;

// Creates the family and all its answers in one transaction. Returns { id, name, code, players, answers }.
export async function seedTestFamily(name = TEST_FAMILY_NAME) {
  return withTransaction(async (db) => {
    let fam;
    for (let i = 0; i < 20 && !fam; i++) {
      const { rows } = await db.query(
        "INSERT INTO families (name, code) VALUES ($1, $2) ON CONFLICT (code) DO NOTHING RETURNING id, name, code",
        [name, randomCode()]
      );
      fam = rows[0];
    }
    if (!fam) throw new Error("Couldn't make a unique code.");

    const catIds = [];
    for (const [i, c] of DEFAULT_CATEGORIES.entries()) {
      const { rows } = await db.query(
        "INSERT INTO categories (family_id, label, prompt, example, position) VALUES ($1, $2, $3, $4, $5) RETURNING id",
        [fam.id, c.label, c.prompt, c.example, i]
      );
      catIds.push(rows[0].id);
    }

    let answers = 0;
    for (const [player, perCategory] of Object.entries(PLAYERS)) {
      const { rows } = await db.query("INSERT INTO players (family_id, name, name_key) VALUES ($1, $2, $3) RETURNING id", [
        fam.id,
        player,
        nameKey(player),
      ]);
      for (const [ci, list] of perCategory.entries()) {
        for (const [pos, text] of list.entries()) {
          await db.query(
            "INSERT INTO submissions (player_id, category_id, raw_text, clue_text, position) VALUES ($1, $2, $3, $4, $5)",
            [rows[0].id, catIds[ci], text, basicClean(text), pos]
          );
          answers++;
        }
      }
    }
    return { ...fam, players: Object.keys(PLAYERS).length, answers };
  });
}

// Startup hook: seeds once per database, so deleting the test family later doesn't bring it back.
export async function seedOnStartupIfAsked() {
  if (process.env.SEED_TEST_FAMILY !== "1") return;
  await query("CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
  const { rows } = await query(
    "INSERT INTO app_meta (key, value) VALUES ('test_family_seeded', now()::text) ON CONFLICT (key) DO NOTHING RETURNING key"
  );
  if (!rows.length) {
    console.log("SEED_TEST_FAMILY is set, but the test family was already seeded once. Remove the variable.");
    return;
  }
  try {
    const fam = await seedTestFamily();
    console.log(`Seeded "${fam.name}" with code ${fam.code}: ${fam.players} players, ${fam.answers} answers.`);
    console.log(`Invite path: /join?family=${encodeURIComponent(fam.name)}&code=${fam.code}`);
  } catch (err) {
    await query("DELETE FROM app_meta WHERE key = 'test_family_seeded'");
    console.error("Seeding the test family failed:", err.message);
  }
}

// `npm run seed:test` seeds a fresh copy right away.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await migrate();
  const fam = await seedTestFamily();
  console.log(`Seeded "${fam.name}" with code ${fam.code}: ${fam.players} players, ${fam.answers} answers.`);
  console.log(`Invite path: /join?family=${encodeURIComponent(fam.name)}&code=${fam.code}`);
  process.exit(0);
}
