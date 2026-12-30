// Tests leomac's insight line without a browser: pulls the pure functions out of index.html
// (between the insight:start and insight:end markers) and runs them in Node.
// Run: node --test tests/insight.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const block = html.split("/* insight:start */")[1].split("/* insight:end */")[0];
const numsys = html.match(/const NUMSYS=\{[\s\S]*?\n\};/)[0];
const toNum = html.match(/function toNum\(.*\n/)[0];
const { insightFor, insightParts } = new Function(`${numsys}\n${toNum}\n${block}\nreturn {insightFor, insightParts};`)();

const P = (p, s, missed = false) => ({ p, ans: 0, ms: Math.round(s * 1000), missed });
const runs = (...scores) => scores.map(score => ({ score }));

test("mixed operations: names the slow one, its misses, and the last-10 average", () => {
  const problems = [
    P("12 + 30", 1.2), P("45 + 19", 1.5), P("60 + 22", 1.1), P("14 + 51", 1.4),
    P("88 − 30", 1.8), P("71 − 15", 2.0), P("40 − 17", 1.9),
    P("7 × 8", 1.0), P("6 × 9", 1.3), P("11 × 4", 1.6),
    P("72 ÷ 8", 3.1), P("108 ÷ 12", 4.0, true), P("56 ÷ 7", 3.4, true), P("99 ÷ 11", 3.6),
  ];
  const line = insightFor(problems, runs(10, 12, 11, 9, 13, 10, 12, 11, 10, 12, 50));
  assert.equal(line, "÷ cost you most: 3.5s median vs 1.7s overall, 2 missed first try · +3 over your last-10 average (11)");
  const hi = insightParts(problems, []).filter(p => p[1] === "hi").map(p => p[0]);
  assert.deepEqual(hi, ["÷"]);
});

test("one operation: compares number sizes instead", () => {
  const problems = [
    P("7 × 8", 1.0), P("6 × 9", 1.1), P("3 × 4", 0.9), P("8 × 8", 1.2),
    P("23 × 41", 6.5), P("17 × 32", 5.0), P("44 × 12", 5.8, true),
  ];
  assert.equal(insightFor(problems, runs(8, 6, 7)), "two-digit × two-digit cost you most: 5.8s median vs 1.2s overall, 1 missed first try · right at your last-3 average (7)");
});

test("fewer than 3 earlier runs: no comparison clause", () => {
  const problems = [P("2 + 2", 1), P("3 + 3", 1), P("4 + 4", 1), P("9 − 4", 3), P("8 − 2", 3), P("7 − 1", 3)];
  assert.equal(insightFor(problems, runs(5, 6)), "− cost you most: 3.0s median vs 2.0s overall");
});

test("under, and right at, the recent average; fewer than 10 runs say how many", () => {
  const four = [P("1 + 1", 1), P("2 + 2", 1), P("3 + 3", 1), P("4 + 4", 1)];
  assert.equal(insightFor(four, runs(7, 7, 7, 7, 7)), "3 under your last-5 average (7)");
  assert.equal(insightFor(four, runs(4, 4, 4)), "right at your last-3 average (4)");
});

test("nothing to say: empty, so the line hides", () => {
  assert.equal(insightFor([], []), "");
  assert.equal(insightFor([P("1 + 1", 1), P("2 × 2", 5)], runs(1)), "");
  // the slowest group no slower than the run's median: say nothing about it
  const even = [P("1 + 1", 2), P("2 + 2", 2), P("3 + 3", 2), P("4 − 1", 2), P("5 − 2", 2), P("6 − 3", 2)];
  assert.equal(insightFor(even, []), "");
});

test("numbers follow the chosen numeral system", () => {
  const problems = [P("2 + 2", 1), P("3 + 3", 1), P("4 + 4", 1), P("9 − 4", 3), P("8 − 2", 3), P("7 − 1", 3, true)];
  assert.equal(insightFor(problems, runs(5, 5, 5), "eastern_arabic"),
    "− cost you most: ٣.٠s median vs ٢.٠s overall, ١ missed first try · +١ over your last-3 average (٥)");
});
