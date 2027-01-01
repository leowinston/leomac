// A numeral lesson without a browser: pulls the lesson out of index.html (between learn:start
// and learn:end) and runs it in Node. Run: node --test tests/learn.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const block = html.split("/* learn:start */")[1].split("/* learn:end */")[0];
const rnd = html.match(/function rnd\(.*\n/)[0];
const { LOOKALIKES, lessonPrompts, newLesson, answerLesson, lessonResult } =
  new Function(`${rnd}\n${block}\nreturn {LOOKALIKES,lessonPrompts,newLesson,answerLesson,lessonResult};`)();
const SYSTEMS = ["eastern_arabic", "devanagari", "bangla"];

test("twenty different prompts that grow: digits, lookalikes, two digits, three digits", () => {
  for (const sys of SYSTEMS) for (let i = 0; i < 50; i++) {
    const p = lessonPrompts(sys);
    assert.equal(p.length, 20);
    assert.equal(new Set(p).size, 20);
    assert.deepEqual([...p.slice(0, 10)].sort(), [..."0123456789"]);
    const pairs = LOOKALIKES[sys].map(x => x.join(""));
    for (const n of p.slice(10, 14)) assert.ok(pairs.some(x => [...n].every(d => x.includes(d))), n);
    assert.deepEqual(p.slice(14).map(n => n.length), [2, 2, 2, 2, 3, 3]);
  }
});

test("a clean lesson is 100% with no misses, and the median is the middle read", () => {
  const L = newLesson("bangla");
  let ms = 0;
  while (L.queue.length) assert.ok(answerLesson(L, L.queue[0].n, ms += 100));
  const r = lessonResult(L);
  assert.equal(r.first_try, 100);
  assert.equal(r.median_ms, 1050);
  assert.deepEqual(r.missed, {});
});

test("a miss waits for the right answer, comes back three later, and counts once", () => {
  const L = newLesson("devanagari");
  L.queue = ["6", "1", "2", "3", "4"].map(n => ({ n, again: false }));
  assert.equal(answerLesson(L, "9", 900), false);
  assert.equal(answerLesson(L, "9", 950), false);
  assert.equal(L.queue[0].n, "6");
  assert.ok(answerLesson(L, "6", 5000));
  assert.deepEqual(L.queue.map(q => q.n), ["1", "2", "3", "6", "4"]);
  while (L.queue.length) answerLesson(L, L.queue[0].n, 1000);
  const r = lessonResult(L);
  assert.equal(r.first_try, 80);
  assert.equal(r.median_ms, 1000);
  assert.deepEqual(r.missed, { 6: 1 });
});

test("only the digit that was wrong is listed, and missing it again brings it back again", () => {
  const L = newLesson("eastern_arabic");
  L.queue = [{ n: "46", again: false }];
  answerLesson(L, "43", 1); answerLesson(L, "46", 1);
  answerLesson(L, "26", 1); answerLesson(L, "46", 1);
  assert.equal(L.queue.length, 1);
  answerLesson(L, "46", 1);
  assert.equal(L.queue.length, 0);
  assert.deepEqual(L.missed, { 4: 1, 6: 1 });
  assert.equal(lessonResult(L).first_try, 0);
  assert.equal(lessonResult(L).median_ms, null);
});

test("a lesson never touches runs or the synced settings", () => {
  const part = html.split("---------------- learn a number style -")[1].split("- bouncy buttons -")[0];
  assert.doesNotMatch(part, /saveRun|recordRun|leomac\.runs|savePrefs|supabase|\bsb\b/);
  assert.ok(part.includes("leomac.learn"));
  assert.doesNotMatch(html.match(/const SYNC_KEYS=\[[^\]]*\]/)[0], /learn/);
});
