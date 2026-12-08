/* Reed & warp calculator — DOM wiring. All arithmetic lives in reed.js. No network. */
(function () {
  "use strict";
  var R = window.Reed;

  // Example: plain cotton, 44 in, 72s Stockport reed at 2 ends/dent, 76 x 68, 40s Ne both ways.
  var DEFAULTS = {
    clothWidth: "44", contractionPct: "5", epi: "76", ppi: "68",
    reedSystem: "stockport", reedCount: "72", selvEndsPerSide: "16", selvEndsPerDent: "4",
    warpLengthM: "30", loomWasteM: "0.75", takeUpPct: "8", warpWastePct: "3",
    warpSystem: "ne", warpCount: "40", warpPly: "1",
    weftSystem: "ne", weftCount: "40", weftPly: "1", weftWastePct: "5",
    warpPrice: "", weftPrice: "", packKg: "1"
  };
  // Starting values only; the label says "check current rules" and the user can overwrite.
  var CUR = {
    INR: { sym: "₹", tax: "GST", taxPct: "5", fmt: new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }),
      hint: "India: GST on yarn depends on the fibre and HSN code — confirm the rate on your supplier's invoice." },
    PHP: { sym: "₱", tax: "VAT", taxPct: "12", fmt: new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }),
      hint: "Philippines: VAT applies when your supplier is VAT-registered — set 0 if your invoice shows none." }
  };
  var state = { unit: "in", cur: "INR" };
  var $ = function (id) { return document.getElementById(id); };
  var FIELDS = Object.keys(DEFAULTS).concat(["taxPct"]);

  function fill(sel, map) {
    Object.keys(map).forEach(function (k) {
      var o = document.createElement("option");
      o.value = k; o.textContent = map[k].label; sel.appendChild(o);
    });
  }
  fill($("reedSystem"), R.REED_SYSTEMS);
  fill($("warpSystem"), R.COUNT_SYSTEMS);
  fill($("weftSystem"), R.COUNT_SYSTEMS);

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  // Empty input -> NaN so validation reports it rather than treating it as 0.
  function num(id) { var v = $(id).value.trim(); return v === "" ? NaN : Number(v); }
  function f(x, d) { return Number(x).toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function grams(g) { return g >= 1000 ? f(g / 1000, 3) + " kg" : f(g, 0) + " g"; }
  function width(inches) { return state.unit === "cm" ? f(inches * 2.54, 1) + " cm" : f(inches, 2) + " in"; }
  function money(minor) { return minor == null ? "—" : CUR[state.cur].fmt.format(minor / 100); }

  function inputs() {
    return {
      widthUnit: state.unit, clothWidth: num("clothWidth"), contractionPct: num("contractionPct"),
      reedSystem: $("reedSystem").value, reedCount: num("reedCount"), epi: num("epi"), ppi: num("ppi"),
      selvEndsPerSide: num("selvEndsPerSide"), selvEndsPerDent: num("selvEndsPerDent"),
      warpLengthM: num("warpLengthM"), takeUpPct: num("takeUpPct"), loomWasteM: num("loomWasteM"),
      warpWastePct: num("warpWastePct"), weftWastePct: num("weftWastePct"),
      warp: { system: $("warpSystem").value, value: num("warpCount"), ply: num("warpPly") },
      weft: { system: $("weftSystem").value, value: num("weftCount"), ply: num("weftPly") }
    };
  }

  var OUT = ["r-body", "r-selv", "r-dents", "r-space", "r-epi", "r-cloth", "r-picks", "r-warp", "r-weft", "r-gsm"];

  function showErrors(list) {
    var box = $("errors");
    clear(box);
    box.hidden = !list.length;
    if (!list.length) return;
    var ul = el("ul");
    list.forEach(function (m) { ul.appendChild(el("li", null, m)); });
    box.appendChild(ul);
  }

  function blank() {
    OUT.forEach(function (id) { $(id).textContent = "—"; });
    $("r-main").textContent = "—"; $("r-sub").textContent = "Fix the inputs marked above.";
    clear($("plan")); clear($("dents")); clear($("alts")); clear($("buy")); clear($("warnings"));
  }

  function render() {
    var i = inputs();
    var r = R.compute(i);
    var buyErr = [];
    var pack = R.parseDecimal($("packKg").value, 3);
    var tax = R.parseDecimal($("taxPct").value, 2);
    if (!(pack >= 1)) buyErr.push("Pack size must be a number in kg with up to 3 decimals, more than 0");
    if (Number.isNaN(tax)) buyErr.push(CUR[state.cur].tax + " % must be a number with up to 2 decimals");
    var prices = ["warpPrice", "weftPrice"].map(function (id) {
      var s = $(id).value.trim();
      if (s === "") return NaN;
      var p = R.parseDecimal(s, 2);
      if (Number.isNaN(p)) buyErr.push((id === "warpPrice" ? "Warp" : "Weft") + " price must be an amount with up to 2 decimals");
      return p;
    });
    showErrors((r.ok ? [] : r.errors).concat(buyErr));
    if (!r.ok) { blank(); return; }

    var d = r.denting;
    var sys = R.REED_SYSTEMS[i.reedSystem];
    var uniform = d.repeatDents === 1;
    $("r-main").textContent = f(r.ends.total, 0);
    $("r-sub").textContent = uniform
      ? d.pattern[0] + " ends per dent on a " + f(i.reedCount, 1).replace(/\.0$/, "") + " reed (" + sys.short + ")"
      : "Mixed denting " + d.pattern.join("-") + " (" + d.repeatEnds + " ends in " + d.repeatDents + " dents)";
    $("r-body").textContent = f(r.ends.body, 0);
    $("r-selv").textContent = f(r.ends.selvedgePerSide * 2, 0);
    $("r-dents").textContent = f(d.totalDents, 0);
    $("r-space").textContent = width(d.reedSpaceIn) + " (aim " + width(d.reedSpaceTargetIn) + ")";
    $("r-epi").textContent = f(d.achievedEpi, 1) + " (" + (d.epiDeviationPct >= 0 ? "+" : "") + f(d.epiDeviationPct, 1) + "%)";
    $("r-cloth").textContent = f(r.lengths.clothLengthM, 2) + " m";
    $("r-picks").textContent = f(r.lengths.picks, 0);
    $("r-warp").textContent = grams(r.warp.netG) + " → " + grams(r.warp.grossG);
    $("r-weft").textContent = grams(r.weft.netG) + " → " + grams(r.weft.grossG);
    $("r-gsm").textContent = f(r.gsm, 0) + " g/m²";

    var w = $("warnings");
    clear(w);
    r.warnings.forEach(function (m) { w.appendChild(el("div", "note", m)); });

    // Denting plan, written the way it is read out at the reed.
    var plan = $("plan");
    clear(plan);
    var lines = [];
    if (r.ends.selvedgePerSide > 0) {
      lines.push("Left selvedge: " + r.ends.selvedgePerSide + " ends in " + d.selvedgeDentsPerSide + " dents (" + i.selvEndsPerDent + " per dent" + (r.ends.selvedgePerSide % i.selvEndsPerDent ? "; the last dent takes " + (r.ends.selvedgePerSide % i.selvEndsPerDent) : "") + ").");
    }
    lines.push("Body: " + f(r.ends.body, 0) + " ends in " + f(d.bodyDents, 0) + " dents — repeat " + d.pattern.join("-") +
      " (" + d.repeatEnds + " ends / " + d.repeatDents + " dent" + (d.repeatDents > 1 ? "s" : "") + ") " + f(d.fullRepeats, 0) + " times" +
      (d.leftoverEnds ? ", then the first " + d.leftoverEnds + " end" + (d.leftoverEnds > 1 ? "s" : "") + " of the repeat." : "."));
    if (r.ends.selvedgePerSide > 0) lines.push("Right selvedge: same as the left.");
    lines.push("Ends each body dent must take on average: " + f(d.neededEndsPerDent, 3) + " (reed carries " + f(d.reedEpi, 1) + " ends per inch at " + f(r.dpi, 2) + " dents per inch).");
    lines.push("Total: " + f(r.ends.total, 0) + " ends in " + f(d.totalDents, 0) + " dents across " + width(d.reedSpaceIn) + " of reed — centre it on the reed.");
    lines.forEach(function (t) { plan.appendChild(el("p", null, t)); });

    var dents = $("dents");
    clear(dents);
    var min = Math.min.apply(null, d.pattern);
    d.pattern.forEach(function (n) {
      dents.appendChild(el("span", "dent" + (n === 0 ? " empty" : n > min ? " heavy" : ""), String(n)));
    });

    var alts = $("alts");
    clear(alts);
    d.alternatives.forEach(function (a) {
      var tr = el("tr");
      tr.appendChild(el("td", null, a.endsPerDent + " per dent"));
      tr.appendChild(el("td", "num", f(a.reedCount, 1) + " " + sys.short));
      alts.appendChild(tr);
    });

    // Purchase.
    var buy = $("buy");
    clear(buy);
    if (!(pack >= 1)) return;
    var bp = Number.isNaN(tax) ? 0 : tax;
    var rows = [["Warp", R.purchase(r.warp.grossG, pack, prices[0], bp)], ["Weft", R.purchase(r.weft.grossG, pack, prices[1], bp)]];
    var tot = { needG: 0, buyG: 0, costMinor: 0, taxMinor: 0, totalMinor: 0, priced: true };
    rows.forEach(function (row) {
      var p = row[1];
      var tr = el("tr");
      [row[0], grams(p.needG), String(p.packs), grams(p.buyG), money(p.costMinor), money(p.taxMinor), money(p.totalMinor)].forEach(function (t, k) {
        tr.appendChild(el("td", k ? "num" : null, t));
      });
      buy.appendChild(tr);
      tot.needG += p.needG; tot.buyG += p.buyG;
      if (p.costMinor == null) tot.priced = false;
      else { tot.costMinor += p.costMinor; tot.taxMinor += p.taxMinor; tot.totalMinor += p.totalMinor; }
    });
    var tr = el("tr", "total");
    var pr = tot.priced;
    ["Total", grams(tot.needG), "", grams(tot.buyG), pr ? money(tot.costMinor) : "—", pr ? money(tot.taxMinor) : "—", pr ? money(tot.totalMinor) : "—"].forEach(function (t, k) {
      tr.appendChild(el("td", k ? "num" : null, t));
    });
    buy.appendChild(tr);
  }

  function setUnit(next, convert) {
    if (next === state.unit) return;
    var w = $("clothWidth");
    var v = Number(w.value);
    if (convert && w.value.trim() !== "" && isFinite(v)) {
      w.value = String(Math.round((next === "cm" ? v * 2.54 : v / 2.54) * 100) / 100);
    }
    state.unit = next;
    document.querySelectorAll("[data-unit]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-unit") === next)); });
    document.querySelectorAll(".unit-w").forEach(function (s) { s.textContent = next; });
  }

  function setCur(next) {
    var c = CUR[next];
    if (!c) return;
    var prevDefault = CUR[state.cur].taxPct;
    state.cur = next;
    document.querySelectorAll("[data-cur]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-cur") === next)); });
    document.querySelectorAll(".cursym").forEach(function (s) { s.textContent = c.sym; });
    $("tax-name").textContent = c.tax;
    document.querySelectorAll(".tax-name").forEach(function (s) { s.textContent = c.tax; });
    $("tax-hint").textContent = c.hint;
    // Only swap the tax rate if the user has not typed their own.
    if ($("taxPct").value.trim() === "" || $("taxPct").value.trim() === prevDefault) $("taxPct").value = c.taxPct;
  }

  function reset() {
    Object.keys(DEFAULTS).forEach(function (k) { $(k).value = DEFAULTS[k]; });
    setUnit("in", false);
    $("taxPct").value = CUR[state.cur].taxPct;
    render();
  }

  document.querySelectorAll("[data-unit]").forEach(function (b) {
    b.addEventListener("click", function () { setUnit(b.getAttribute("data-unit"), true); render(); });
  });
  document.querySelectorAll("[data-cur]").forEach(function (b) {
    b.addEventListener("click", function () { setCur(b.getAttribute("data-cur")); render(); });
  });
  FIELDS.forEach(function (id) {
    $(id).addEventListener("input", render);
    $(id).addEventListener("change", render);
  });
  $("print").addEventListener("click", function () { window.print(); });
  $("reset").addEventListener("click", reset);

  setCur("INR");
  reset();
})();
