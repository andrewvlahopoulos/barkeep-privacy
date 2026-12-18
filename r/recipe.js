// Shows the recipe carried in the link, for people who don't have BarKeep.
//
// The format is defined by `RecipeLink.swift` in the app: #1.<base64url JSON>. Change both together,
// and keep old links working;
// scripts/check_recipe_link_page.mjs in the app's repo checks this file against the app's test links. Anyone can make a link, so everything goes in as plain text
// (textContent, never innerHTML) and the app's size limits apply here too.
(() => {
  const $ = (id) => document.getElementById(id);
  const plurals = new Map(Object.entries({
    dash: "dashes", drop: "drops", barspoon: "barspoons", slice: "slices", wedge: "wedges", sprig: "sprigs",
    leaf: "leaves", pinch: "pinches", twist: "twists", rinse: "rinses",
  }));

  // Same cleaning as the app: no control or invisible formatting characters (joiners stay, for emoji
  // and Persian), and lengths counted in code points.
  const text = (value, max, keepLines = false) => {
    if (typeof value !== "string" || /\p{Cs}/u.test(value)) throw new Error("not text");
    const clean = value
      .replace(/\r\n?/g, "\n")
      .replace(keepLines ? /\t/g : /[\t\n]/g, " ")
      .replace(/(?![\n\u200C\u200D])[\p{Cc}\p{Cf}]/gu, "")
      .trim();
    if ([...clean].length > max) throw new Error("too long");
    return clean;
  };

  function read(fragment) {
    const match = /^#1\.([A-Za-z0-9_-]+)=*$/.exec(decodeURIComponent(fragment));
    if (!match || match[1].length > 24000) throw new Error("not a recipe link");
    const binary = atob(match[1].replace(/-/g, "+").replace(/_/g, "/"));
    const json = new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
    const data = JSON.parse(json);
    if (!Array.isArray(data.x) || data.x.length > 40) throw new Error("bad ingredients");
    const recipe = {
      name: text(data.n, 200),
      instructions: text(data.i, 4000, true),
      detail: [data.g, data.r].filter((v) => v != null).map((v) => text(v, 200)).filter(Boolean).join(" \u00B7 "),
      ingredients: data.x.filter((row) => {
        // Types are checked on every row, as the app does; limits only on the named ones.
        if (typeof row.a !== "number" || typeof row.c !== "string" || typeof row.u !== "string"
          || (row.o != null && typeof row.o !== "boolean")) throw new Error("bad ingredient");
        return text(row.n, Infinity);
      }).map((row) => {
        if (row.a < 0 || row.a > 10000) throw new Error("bad amount");
        return { name: text(row.n, 200), unit: text(row.u, 60), amount: row.a, optional: row.o === true };
      }),
    };
    if (!recipe.name || !recipe.ingredients.length) throw new Error("empty");
    return recipe;
  }

  function show() {
    let recipe = null;
    try { recipe = read(location.hash); } catch { /* shown as a problem below */ }
    $("recipe").hidden = !recipe;
    $("problem").hidden = !!recipe;
    $("open").hidden = !recipe;
    document.title = recipe ? `${recipe.name} · BarKeep` : "A recipe from BarKeep";
    if (!recipe) return;

    $("name").textContent = recipe.name;
    $("detail").textContent = recipe.detail;
    $("detail").hidden = !recipe.detail;
    $("ingredients").replaceChildren(...recipe.ingredients.map((row) => {
      const item = document.createElement("li");
      const name = document.createElement("span");
      const amount = document.createElement("span");
      name.textContent = row.optional ? `${row.name} (optional)` : row.name;
      const unit = row.amount > 1 ? plurals.get(row.unit.toLowerCase()) ?? row.unit : row.unit;
      amount.textContent = `${row.amount.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${unit}`.trim();
      item.append(name, amount);
      return item;
    }));
    $("method").hidden = !recipe.instructions;
    $("instructions").textContent = recipe.instructions;
    // Only reached when iOS kept the link in the browser, as some apps' built-in browsers do.
    $("open").href = `barkeep://recipe${location.hash}`;
  }

  addEventListener("hashchange", show);
  show();
})();
