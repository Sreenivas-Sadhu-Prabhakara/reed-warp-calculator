# Reed & warp calculator for handloom weavers

A free, single-page calculator for setting a loom. You enter the **reed count, cloth width, EPI/PPI,
warp length and yarn counts**. It gives you the **total ends**, a **dent-by-dent denting plan**, the
**warp and weft yarn weight**, and a **yarn purchase figure** rounded up to the packs you buy. It is
part of **Open MSME**, a set of open-source tools for micro and small businesses in **India and the
Philippines**.

Live tool: <https://sreenivas-sadhu-prabhakara.github.io/reed-warp-calculator/>

## What it does

- **Ends:** body ends = EPI × cloth width, plus the extra selvedge ends on each side.
- **Denting plan:** the tool converts the reed count (Stockport dents per 2 in, metric dents per 10 cm,
  or dents per inch) to dents per inch. It then works out how many ends each dent must take once the
  ends sit wider in the reed (width contraction). If that number is not whole, it finds the shortest
  repeat of up to 8 dents that comes within 1%, for example `2-2-3-2-3` (12 ends in 5 dents). It spreads
  the heavier dents evenly, and skips dents for open setts. You also get the number of full repeats and
  leftover ends, the dents and reed space used, and the EPI the plan actually gives. A list shows which
  reed count would dent the same EPI evenly at 1, 2, 3 or 4 ends per dent.
- **Lengths:** cloth length = (warp length − loom waste) × (1 − take-up %). Picks = PPI × cloth length.
- **Yarn weight:** each count (Ne, Nm, tex or denier, with plies) is converted to tex.
  Warp = ends × warp length × tex. Weft = picks × reed space × tex. Your wastage % is added on top, and
  the cloth GSM is estimated.
- **Purchase:** the gross need is rounded up to whole cones or bundles, priced at your rate per kg and
  taxed at your GST (₹) or VAT (₱) rate. All money is in integer paise or centavos.
- The tool warns about crowded dents (more than 4 ends), skipped dents, and an EPI with no close short
  repeat. Print or save as PDF for the loom-side copy.

## Who it's for

Handloom weavers, warpers, weaving masters and textile students. It is for anyone who works out ends,
denting and yarn quantity by hand before winding a warp, where one slip wastes a whole warp of yarn.

## Named rules it implements

| Rule | Source | How it is used |
|------|--------|----------------|
| English cotton count (Ne): number of 840-yard hanks per pound | Standard textile count definition | tex = 453 592.37 ÷ (768.096 × Ne) ≈ 590.54 ÷ Ne |
| Metric count (Nm): km per kg | Standard textile count definition | tex = 1000 ÷ Nm |
| Tex: grams per 1000 m; denier: grams per 9000 m | ISO 1144 tex system; denier definition | denier ÷ 9 = tex |
| Stockport reed count: dents per 2 inches | Conventional reed numbering | dents per inch = count ÷ 2 |
| Metric reed count: dents per 10 cm | Conventional reed numbering | dents per inch = count ÷ 10 × 2.54 |
| Total ends = EPI × width + extra selvedge ends | Textbook weaving calculation | ends |
| GST (India) / VAT (Philippines) on yarn | Your supplier's invoice | **user-entered rate, "check current rules"**: the tool does not state the rate for your yarn |

The tool is a pure calculator. It has no regulatory logic beyond adding the tax rate you enter to the
yarn cost.

## Install and run

It is a static page with no build step, no dependencies and no network calls. Your inputs stay in your
browser.

```sh
python3 -m http.server 8137    # then open http://localhost:8137/
```

You can also open `index.html` directly. To run the tests (Node 18+):

```sh
node --test
```

The calculation logic is in `assets/reed.js` (pure functions, which the tests import). The page wiring
is in `assets/app.js`.

## Scope and accuracy

The figures are for planning one warp. Check a sample width on the loom before you wind the full warp.

- Width contraction, take-up and wastage depend on yarn, weave, sett and loom. The example values are
  starting points, not standards. Measure your own on the last warp.
- It handles **one warp yarn and one weft yarn in a plain sett**. It does **not** do stripes, checks,
  borders, pallu, extra-warp or extra-weft (supplementary) designs, or multiple-beam warps. Work those
  out per yarn.
- Ply twist contraction is ignored (it adds a few percent). Cover it in your wastage %.
- Denting repeats are limited to 8 dents. If no short repeat lands within 1%, the tool says so and
  points you to a reed that dents the EPI evenly.
- Warp and cloth lengths are in metres only. EPI and PPI are per inch. Width can be in inches or cm.
- The GST and VAT rates are only defaults (5% and 12%). Rates depend on the fibre/HSN code and on your
  supplier's registration, and they change. Check the current rules and use the rate on your invoice.
  Currency is shown as ₹ or ₱ and is never converted between the two.
- Nothing is saved between visits. Print or save as PDF to keep a copy.

MIT licensed. Part of [Open MSME](https://sreenivas-sadhu-prabhakara.github.io/openmsme/).
