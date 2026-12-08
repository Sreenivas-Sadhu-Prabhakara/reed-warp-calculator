/* Reed & warp calculator — pure loom-setting and yarn arithmetic. No DOM, no network.
   Loaded as a browser global (window.Reed) and as a CommonJS module for node --test. */
(function (root) {
  "use strict";

  var CM_PER_IN = 2.54;
  var M_PER_IN = 0.0254;
  // 1 lb = 453.59237 g and one English cotton hank = 840 yd = 768.096 m, so tex = NE_TEX / Ne.
  var NE_TEX = 453592.37 / 768.096;

  var REED_SYSTEMS = {
    stockport: { label: "Stockport — dents per 2 inches", short: "dents / 2 in", toDpi: function (c) { return c / 2; }, fromDpi: function (d) { return d * 2; } },
    metric: { label: "Metric — dents per 10 cm", short: "dents / 10 cm", toDpi: function (c) { return c / 10 * CM_PER_IN; }, fromDpi: function (d) { return d / CM_PER_IN * 10; } },
    dpi: { label: "Dents per inch", short: "dents / in", toDpi: function (c) { return c; }, fromDpi: function (d) { return d; } }
  };

  var COUNT_SYSTEMS = {
    ne: { label: "Ne — English cotton count", direct: false, toTex: function (v) { return NE_TEX / v; } },
    nm: { label: "Nm — metric count", direct: false, toTex: function (v) { return 1000 / v; } },
    tex: { label: "Tex — g per 1000 m", direct: true, toTex: function (v) { return v; } },
    denier: { label: "Denier — g per 9000 m", direct: true, toTex: function (v) { return v / 9; } }
  };

  var MAX_REPEAT = 8; // longest denting repeat offered; longer repeats are impractical to read off at the reed
  var PLAN_TOLERANCE = 0.01; // a repeat within 1% of the needed ends/dent is accepted as-is

  function isPos(x) { return typeof x === "number" && isFinite(x) && x > 0; }
  function isNonNeg(x) { return typeof x === "number" && isFinite(x) && x >= 0; }

  /* Resultant linear density (tex) of a yarn given in any count system. Plies multiply the
     single-yarn tex; twist contraction is ignored (it adds a few percent — cover it in wastage). */
  function yarnTex(yarn) {
    var sys = COUNT_SYSTEMS[yarn && yarn.system];
    if (!sys) throw new Error("Unknown count system: " + (yarn && yarn.system));
    if (!isPos(yarn.value)) throw new Error("Yarn count must be greater than zero");
    var ply = yarn.ply == null ? 1 : yarn.ply;
    if (!(ply >= 1 && Math.floor(ply) === ply)) throw new Error("Ply must be a whole number of 1 or more");
    return sys.toTex(yarn.value) * ply;
  }

  function reedDpi(system, count) {
    var sys = REED_SYSTEMS[system];
    if (!sys) throw new Error("Unknown reed system: " + system);
    return sys.toDpi(count);
  }

  /* Smallest repeat p ends in q dents (q <= MAX_REPEAT) that matches `endsPerDent`. Prefers the
     shortest repeat within PLAN_TOLERANCE, otherwise the closest one found. */
  function bestRatio(endsPerDent) {
    var best = null;
    for (var q = 1; q <= MAX_REPEAT; q++) {
      var p = Math.round(endsPerDent * q);
      if (p < 1) continue;
      var err = Math.abs(p / q - endsPerDent) / endsPerDent;
      if (err <= PLAN_TOLERANCE) return { ends: p, dents: q, error: err };
      if (!best || err < best.error - 1e-12) best = { ends: p, dents: q, error: err };
    }
    return best;
  }

  /* Spread p ends over q dents as evenly as possible (Bresenham); 0 means an empty (skipped) dent. */
  function repeatPattern(p, q) {
    var out = [];
    for (var i = 0; i < q; i++) out.push(Math.floor((i + 1) * p / q) - Math.floor(i * p / q));
    return out;
  }

  /* Reed count needed (in the chosen system) to dent the body uniformly at 1..4 ends per dent. */
  function reedAlternatives(system, reedEpi) {
    var sys = REED_SYSTEMS[system];
    var out = [];
    for (var k = 1; k <= 4; k++) out.push({ endsPerDent: k, reedCount: sys.fromDpi(reedEpi / k) });
    return out;
  }

  function validate(i) {
    var e = [];
    function need(ok, msg) { if (!ok) e.push(msg); }
    need(i.widthUnit === "in" || i.widthUnit === "cm", "Width unit must be inches or cm");
    need(isPos(i.clothWidth), "Cloth width must be greater than zero");
    need(isNonNeg(i.contractionPct) && i.contractionPct < 50, "Width contraction must be 0 to under 50%");
    need(!!REED_SYSTEMS[i.reedSystem], "Choose a reed count system");
    need(isPos(i.reedCount), "Reed count must be greater than zero");
    need(isPos(i.epi), "EPI must be greater than zero");
    need(isPos(i.ppi), "PPI must be greater than zero");
    need(isNonNeg(i.selvEndsPerSide) && Math.floor(i.selvEndsPerSide) === i.selvEndsPerSide, "Selvedge ends must be a whole number (0 for none)");
    need(i.selvEndsPerSide === 0 || (isPos(i.selvEndsPerDent) && Math.floor(i.selvEndsPerDent) === i.selvEndsPerDent), "Selvedge ends per dent must be a whole number of 1 or more");
    need(isPos(i.warpLengthM), "Warp length must be greater than zero");
    need(isNonNeg(i.takeUpPct) && i.takeUpPct < 50, "Warp take-up must be 0 to under 50%");
    need(isNonNeg(i.loomWasteM), "Loom waste must be 0 or more");
    need(isNonNeg(i.warpWastePct) && isNonNeg(i.weftWastePct), "Wastage % must be 0 or more");
    ["warp", "weft"].forEach(function (k) {
      try { yarnTex(i[k]); } catch (err) { e.push((k === "warp" ? "Warp" : "Weft") + " yarn: " + err.message); }
    });
    if (isPos(i.warpLengthM) && isNonNeg(i.loomWasteM)) need(i.loomWasteM < i.warpLengthM, "Loom waste must be shorter than the warp");
    return e;
  }

  /* Main calculation. Widths in the chosen unit, lengths in metres, EPI/PPI per inch of cloth.
     Returns { ok:false, errors } or { ok:true, ... } with ends, denting plan, weights in grams. */
  function compute(i) {
    var errors = validate(i);
    if (errors.length) return { ok: false, errors: errors };

    var warnings = [];
    var contraction = i.contractionPct / 100;
    var clothWidthIn = i.widthUnit === "cm" ? i.clothWidth / CM_PER_IN : i.clothWidth;
    var dpi = reedDpi(i.reedSystem, i.reedCount);

    // Ends: textbook total = EPI x cloth width + extra selvedge ends.
    var bodyEnds = Math.round(i.epi * clothWidthIn);
    var selvSide = i.selvEndsPerSide;
    var totalEnds = bodyEnds + 2 * selvSide;

    // Denting: in the reed the ends sit wider than in the cloth by the weft contraction.
    var reedEpi = i.epi * (1 - contraction);
    var needEpd = reedEpi / dpi;
    var ratio = bestRatio(needEpd);
    var pattern = repeatPattern(ratio.ends, ratio.dents);
    var bodyDents = Math.ceil(bodyEnds * ratio.dents / ratio.ends);
    var fullRepeats = Math.floor(bodyEnds / ratio.ends);
    var leftoverEnds = bodyEnds - fullRepeats * ratio.ends;
    var selvDentsSide = selvSide === 0 ? 0 : Math.ceil(selvSide / i.selvEndsPerDent);
    var totalDents = bodyDents + 2 * selvDentsSide;
    var reedSpaceIn = totalDents / dpi;
    var reedSpaceTargetIn = clothWidthIn / (1 - contraction);
    var achievedEpi = dpi * ratio.ends / ratio.dents / (1 - contraction);
    var epiDeviationPct = (achievedEpi - i.epi) / i.epi * 100;

    if (ratio.error > PLAN_TOLERANCE) warnings.push("No denting repeat of up to " + MAX_REPEAT + " dents matches this EPI on this reed within 1%; the closest gives " + achievedEpi.toFixed(1) + " EPI. Consider a reed from the alternatives list.");
    if (Math.max.apply(null, pattern) > 4) warnings.push("More than 4 ends in a dent crowds the reed and raises warp breakage; a finer reed is usually better.");
    if (pattern.indexOf(0) >= 0) warnings.push("The plan skips dents (empty dents). That is normal for open weaves but can leave reed marks in plain cloth.");
    if (i.selvEndsPerSide > 0 && i.selvEndsPerDent > 6) warnings.push("Very dense selvedge denting; check the selvedge ends fit the dent.");

    // Lengths.
    var wovenWarpM = i.warpLengthM - i.loomWasteM;
    var clothLengthM = wovenWarpM * (1 - i.takeUpPct / 100);
    var picks = Math.round(i.ppi * clothLengthM / M_PER_IN);
    var reedSpaceM = reedSpaceIn * M_PER_IN;

    // Yarn: grams = metres x tex / 1000.
    var warpTex = yarnTex(i.warp);
    var weftTex = yarnTex(i.weft);
    var warpLenM = totalEnds * i.warpLengthM;
    var weftLenM = picks * reedSpaceM; // each pick spans the reed space; weft crimp is inside the contraction
    var warpNetG = warpLenM * warpTex / 1000;
    var weftNetG = weftLenM * weftTex / 1000;
    var warpGrossG = warpNetG * (1 + i.warpWastePct / 100);
    var weftGrossG = weftNetG * (1 + i.weftWastePct / 100);

    var clothAreaM2 = clothLengthM * clothWidthIn * M_PER_IN;
    var warpInClothG = totalEnds * wovenWarpM * warpTex / 1000;
    var gsm = (warpInClothG + weftNetG) / clothAreaM2;

    return {
      ok: true,
      warnings: warnings,
      dpi: dpi,
      ends: { body: bodyEnds, selvedgePerSide: selvSide, total: totalEnds },
      denting: {
        reedEpi: reedEpi,
        neededEndsPerDent: needEpd,
        repeatEnds: ratio.ends,
        repeatDents: ratio.dents,
        pattern: pattern,
        fullRepeats: fullRepeats,
        leftoverEnds: leftoverEnds,
        bodyDents: bodyDents,
        selvedgeDentsPerSide: selvDentsSide,
        totalDents: totalDents,
        reedSpaceIn: reedSpaceIn,
        reedSpaceTargetIn: reedSpaceTargetIn,
        achievedEpi: achievedEpi,
        epiDeviationPct: epiDeviationPct,
        alternatives: reedAlternatives(i.reedSystem, reedEpi)
      },
      lengths: { wovenWarpM: wovenWarpM, clothLengthM: clothLengthM, picks: picks, reedSpaceM: reedSpaceM },
      warp: { tex: warpTex, lengthM: warpLenM, netG: warpNetG, grossG: warpGrossG },
      weft: { tex: weftTex, lengthM: weftLenM, netG: weftNetG, grossG: weftGrossG },
      gsm: gsm
    };
  }

  /* ---- money & purchase: integers only (paise / centavos, grams, basis points) ---- */

  /* "245.5" -> 24550 at scale 2. Returns NaN for anything that is not a plain non-negative decimal
     or has more decimals than `scale` (we never silently round a typed price). */
  function parseDecimal(str, scale) {
    var s = String(str == null ? "" : str).trim().replace(/,/g, "");
    var m = /^(\d*)(?:\.(\d*))?$/.exec(s);
    if (!m || (m[1] === "" && !m[2])) return NaN;
    var frac = m[2] || "";
    if (frac.length > scale) return NaN;
    while (frac.length < scale) frac += "0";
    return parseInt((m[1] || "0") + frac, 10);
  }

  /* n / d rounded half up, exact for non-negative integers. */
  function divRound(n, d) {
    var q = Math.floor(n / d);
    var r = n - q * d;
    if (r * 2 >= d) q += 1;
    return q;
  }

  /* Purchase figure for one yarn: round the gross need up to whole packs, then price it.
     packGrams and pricePerKgMinor are integers; taxBp is the tax rate in basis points (5% = 500). */
  function purchase(grossG, packGrams, pricePerKgMinor, taxBp) {
    if (!isNonNeg(grossG)) throw new Error("Yarn weight must be 0 or more");
    if (!(packGrams >= 1 && Math.floor(packGrams) === packGrams)) throw new Error("Pack size must be at least 1 g");
    var needG = Math.ceil(grossG - 1e-9);
    var packs = Math.ceil(needG / packGrams);
    var buyG = packs * packGrams;
    var out = { needG: needG, packs: packs, buyG: buyG, costMinor: null, taxMinor: null, totalMinor: null };
    if (pricePerKgMinor >= 0 && Math.floor(pricePerKgMinor) === pricePerKgMinor) {
      out.costMinor = divRound(buyG * pricePerKgMinor, 1000);
      var bp = taxBp >= 0 && Math.floor(taxBp) === taxBp ? taxBp : 0;
      out.taxMinor = divRound(out.costMinor * bp, 10000);
      out.totalMinor = out.costMinor + out.taxMinor;
    }
    return out;
  }

  var api = {
    NE_TEX: NE_TEX, REED_SYSTEMS: REED_SYSTEMS, COUNT_SYSTEMS: COUNT_SYSTEMS, MAX_REPEAT: MAX_REPEAT,
    yarnTex: yarnTex, reedDpi: reedDpi, bestRatio: bestRatio, repeatPattern: repeatPattern,
    reedAlternatives: reedAlternatives, validate: validate, compute: compute,
    parseDecimal: parseDecimal, divRound: divRound, purchase: purchase
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Reed = api;
})(typeof self !== "undefined" ? self : this);
