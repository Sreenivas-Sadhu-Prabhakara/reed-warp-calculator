"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("../assets/reed.js");

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} != ${b} (tol ${tol})`);

const BASE = Object.freeze({
  widthUnit: "in", clothWidth: 44, contractionPct: 5,
  reedSystem: "stockport", reedCount: 72, epi: 76, ppi: 68,
  selvEndsPerSide: 16, selvEndsPerDent: 4,
  warpLengthM: 30, takeUpPct: 8, loomWasteM: 0.75, warpWastePct: 3, weftWastePct: 5,
  warp: { system: "ne", value: 40, ply: 1 }, weft: { system: "ne", value: 40, ply: 1 }
});
const run = (over) => R.compute(Object.assign({}, BASE, over));

test("yarn counts convert to tex", () => {
  near(R.NE_TEX, 590.5412, 1e-4);
  near(R.yarnTex({ system: "ne", value: 40 }), 14.76353, 1e-5);
  near(R.yarnTex({ system: "nm", value: 50 }), 20);
  near(R.yarnTex({ system: "tex", value: 30 }), 30);
  near(R.yarnTex({ system: "denier", value: 90 }), 10);
  // 2/80s Ne behaves as a 40s single; 2-ply 20 denier silk = 40 denier
  near(R.yarnTex({ system: "ne", value: 80, ply: 2 }), R.yarnTex({ system: "ne", value: 40 }));
  near(R.yarnTex({ system: "denier", value: 20, ply: 2 }), 40 / 9);
  assert.throws(() => R.yarnTex({ system: "ne", value: 0 }));
  assert.throws(() => R.yarnTex({ system: "ne", value: 40, ply: 1.5 }));
  assert.throws(() => R.yarnTex({ system: "lea", value: 40 }));
});

test("reed systems convert to dents per inch", () => {
  near(R.reedDpi("stockport", 80), 40);
  near(R.reedDpi("metric", 100), 25.4);
  near(R.reedDpi("dpi", 36), 36);
  for (const s of Object.keys(R.REED_SYSTEMS)) near(R.REED_SYSTEMS[s].fromDpi(R.reedDpi(s, 64)), 64, 1e-9);
});

test("denting ratio prefers the shortest repeat within 1%", () => {
  assert.deepEqual(pick(R.bestRatio(2)), [2, 1]);
  assert.deepEqual(pick(R.bestRatio(2.005)), [2, 1]);
  assert.deepEqual(pick(R.bestRatio(1.5)), [3, 2]);
  assert.deepEqual(pick(R.bestRatio(2.4)), [12, 5]);
  assert.deepEqual(pick(R.bestRatio(0.5)), [1, 2]);
  assert.deepEqual(pick(R.bestRatio(1.425)), [10, 7]); // 1.4286, 0.25% off
  const far = R.bestRatio(1.0625); // 17/16 needs a 16-dent repeat; every short repeat is ~6% off, so keep the simplest
  assert.ok(far.error > 0.01);
  assert.deepEqual(pick(far), [1, 1]);
  function pick(r) { return [r.ends, r.dents]; }
});

test("repeat pattern spreads ends evenly and sums to p", () => {
  assert.deepEqual(R.repeatPattern(12, 5), [2, 2, 3, 2, 3]);
  assert.deepEqual(R.repeatPattern(3, 2), [1, 2]);
  assert.deepEqual(R.repeatPattern(1, 2), [0, 1]);
  assert.deepEqual(R.repeatPattern(4, 1), [4]);
  for (let p = 1; p <= 30; p++) for (let q = 1; q <= 8; q++) {
    const pat = R.repeatPattern(p, q);
    assert.equal(pat.reduce((a, b) => a + b, 0), p);
    assert.ok(Math.max(...pat) - Math.min(...pat) <= 1);
  }
});

test("worked example: 44 in cotton, 72s Stockport, 76 x 68, 30 m warp", () => {
  const r = run({});
  assert.equal(r.ok, true);
  near(r.dpi, 36);
  assert.deepEqual(r.ends, { body: 3344, selvedgePerSide: 16, total: 3376 });
  const d = r.denting;
  near(d.reedEpi, 72.2);
  assert.deepEqual(d.pattern, [2]);
  assert.equal(d.bodyDents, 1672);
  assert.equal(d.selvedgeDentsPerSide, 4);
  assert.equal(d.totalDents, 1680);
  near(d.reedSpaceIn, 1680 / 36);
  near(d.reedSpaceTargetIn, 44 / 0.95);
  near(d.achievedEpi, 72 / 0.95);
  assert.equal(d.fullRepeats, 1672);
  assert.equal(d.leftoverEnds, 0);

  near(r.lengths.wovenWarpM, 29.25);
  near(r.lengths.clothLengthM, 26.91);
  assert.equal(r.lengths.picks, 72043);

  const tex = R.NE_TEX / 40;
  near(r.warp.lengthM, 3376 * 30);
  near(r.warp.netG, 3376 * 30 * tex / 1000);
  near(r.warp.grossG, r.warp.netG * 1.03);
  near(r.weft.lengthM, 72043 * (1680 / 36) * 0.0254);
  near(r.weft.grossG, r.weft.netG * 1.05);
  // sanity: ~1.5 kg warp and ~1.26 kg weft for this warp
  assert.ok(r.warp.netG > 1490 && r.warp.netG < 1500, String(r.warp.netG));
  assert.ok(r.weft.netG > 1255 && r.weft.netG < 1265, String(r.weft.netG));
  assert.ok(r.gsm > 90 && r.gsm < 110, String(r.gsm));
  assert.deepEqual(r.warnings, []);
});

test("mixed denting: leftover ends and achieved EPI", () => {
  const r = run({ reedCount: 80, epi: 60, contractionPct: 0, selvEndsPerSide: 0, clothWidth: 36.1 });
  assert.equal(r.ends.body, 2166);
  assert.deepEqual(r.denting.pattern, [1, 2]);
  assert.equal(r.denting.fullRepeats, 722);
  assert.equal(r.denting.leftoverEnds, 0);
  assert.equal(r.denting.bodyDents, 1444);
  assert.equal(r.denting.selvedgeDentsPerSide, 0);
  near(r.denting.achievedEpi, 60);

  const odd = run({ reedCount: 80, epi: 60, contractionPct: 0, selvEndsPerSide: 0, clothWidth: 10.05 });
  assert.equal(odd.ends.body, 603); // 201 repeats of 3 ends
  assert.equal(odd.denting.bodyDents, 402);
  const odd2 = run({ reedCount: 80, epi: 60, contractionPct: 0, selvEndsPerSide: 0, clothWidth: 10.07 });
  assert.equal(odd2.ends.body, 604);
  assert.equal(odd2.denting.leftoverEnds, 1);
  assert.equal(odd2.denting.bodyDents, 403);
});

test("centimetre width and metric reed give the same answer as inches", () => {
  const a = run({});
  const b = run({ widthUnit: "cm", clothWidth: 44 * 2.54, reedSystem: "metric", reedCount: 36 * 10 / 2.54 });
  assert.deepEqual(b.ends, a.ends);
  assert.deepEqual(b.denting.pattern, a.denting.pattern);
  near(b.warp.netG, a.warp.netG, 1e-6);
  near(b.weft.netG, a.weft.netG, 1e-6);
});

test("warnings: crowded dents, skipped dents, no close repeat", () => {
  assert.ok(run({ reedCount: 20, epi: 60, contractionPct: 0 }).warnings.some((w) => /More than 4/.test(w)));
  assert.ok(run({ reedCount: 160, epi: 30, contractionPct: 0 }).warnings.some((w) => /skips dents/.test(w)));
  assert.ok(run({ reedCount: 64, epi: 34, contractionPct: 0 }).warnings.some((w) => /No denting repeat/.test(w)));
});

test("alternatives give the reed for uniform denting", () => {
  const alt = run({}).denting.alternatives;
  assert.equal(alt.length, 4);
  near(alt[1].reedCount, 72.2); // 72.2 ends/in in reed at 2/dent = 36.1 dpi = 72.2 Stockport
  near(alt[0].reedCount, 144.4);
});

test("validation rejects bad input without throwing", () => {
  const r = run({ clothWidth: 0, epi: -1, contractionPct: 60, loomWasteM: 40, selvEndsPerSide: 2.5, warp: { system: "ne", value: 0 } });
  assert.equal(r.ok, false);
  const msg = r.errors.join(" | ");
  for (const s of ["Cloth width", "EPI", "contraction", "Loom waste", "Selvedge ends", "Warp yarn"]) assert.ok(msg.includes(s), s + " in " + msg);
  assert.equal(run({ selvEndsPerSide: 0, selvEndsPerDent: 0 }).ok, true);
  assert.equal(run({ widthUnit: "yd" }).ok, false);
  assert.equal(run({ reedSystem: "x" }).ok, false);
});

test("parseDecimal: exact minor units, no silent rounding", () => {
  assert.equal(R.parseDecimal("245.5", 2), 24550);
  assert.equal(R.parseDecimal("1,250.75", 2), 125075);
  assert.equal(R.parseDecimal(".5", 2), 50);
  assert.equal(R.parseDecimal("7", 3), 7000);
  assert.equal(R.parseDecimal("4.536", 3), 4536);
  assert.ok(Number.isNaN(R.parseDecimal("1.234", 2)));
  assert.ok(Number.isNaN(R.parseDecimal("-3", 2)));
  assert.ok(Number.isNaN(R.parseDecimal("", 2)));
  assert.ok(Number.isNaN(R.parseDecimal("abc", 2)));
  assert.ok(Number.isNaN(R.parseDecimal("1e3", 2)));
});

test("divRound rounds half up on integers", () => {
  assert.equal(R.divRound(2505, 1000), 3);
  assert.equal(R.divRound(2499, 1000), 2);
  assert.equal(R.divRound(2500, 1000), 3);
  assert.equal(R.divRound(0, 7), 0);
});

test("purchase rounds up to whole packs and prices in minor units", () => {
  const p = R.purchase(1234.4, 1000, 25050, 500);
  assert.deepEqual(p, { needG: 1235, packs: 2, buyG: 2000, costMinor: 50100, taxMinor: 2505, totalMinor: 52605 });
  // exact fit needs no extra pack; float noise just above a whole gram does not add one
  assert.equal(R.purchase(2000, 1000, 0, 0).packs, 2);
  assert.equal(R.purchase(2000.0000000001, 1000, 0, 0).packs, 2);
  // 10 lb bundle = 4536 g; 0.333 kg price precision
  const b = R.purchase(9100, 4536, 33333, 1200);
  assert.equal(b.packs, 3);
  assert.equal(b.costMinor, R.divRound(13608 * 33333, 1000)); // 453595.464 -> 453595
  assert.equal(b.costMinor, 453595);
  assert.equal(b.taxMinor, 54431); // 12% of 453595 = 54431.4
  // no price -> weights only
  const n = R.purchase(500, 1000, NaN, 500);
  assert.equal(n.packs, 1);
  assert.equal(n.costMinor, null);
  assert.throws(() => R.purchase(10, 0, 100, 0));
  assert.throws(() => R.purchase(-1, 1000, 100, 0));
});
