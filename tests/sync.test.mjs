// What happens to a run when cloud sync is down. Pulls the pure functions out of index.html
// (between sync:start and sync:end) and runs them in Node. Run: node --test tests/sync.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const block = html.split("/* sync:start */")[1].split("/* sync:end */")[0];
const { mergeRuns, sendUnsent } = new Function(`${block}\nreturn {mergeRuns, sendUnsent};`)();

const at = m => new Date(Date.UTC(2027, 0, 1, 12, m)).toISOString();
const R = (m, score, dur = 120) => ({ at: at(m), score, dur });
const U = (m, score, owner = "leo") => ({ owner, at: at(m), run: { score, duration_s: 120 } });
function cloud(rows = [], { failAfter = Infinity } = {}) {
  let n = 0;
  return { rows,
    has: async u => rows.some(r => r.score === u.run.score && Math.abs(new Date(r.created_at) - new Date(u.at)) < 25000),
    insert: async r => { if (n++ >= failAfter) throw new Error("down"); rows.push(r); } };
}

test("runs played while sync was down stay on the trend once it's back", () => {
  const got = mergeRuns([R(0, 50), R(40, 52)], [R(30, 61), R(20, 47), { ...R(0, 50), at: at(0).replace(":00.", ":03.") }]);
  assert.deepEqual(got.map(r => r.score), [52, 61, 47, 50]);
});

test("two equal scores a minute apart are two runs", () => {
  assert.equal(mergeRuns([R(0, 5, 30)], [R(1, 5, 30), R(0, 5, 30)]).length, 2);
});

test("they go up oldest first, with the time they were played", async () => {
  const c = cloud();
  const done = await sendUnsent([U(30, 61), U(20, 47)], "leo", c);
  assert.deepEqual(c.rows.map(r => [r.score, r.created_at]), [[47, at(20)], [61, at(30)]]);
  assert.equal(done.size, 2);
});

test("a save whose reply got lost isn't sent twice", async () => {
  const c = cloud([{ score: 47, duration_s: 120, created_at: at(20) }]);
  const done = await sendUnsent([U(20, 47)], "leo", c);
  assert.equal(c.rows.length, 1);
  assert.equal(done.size, 1, "and it stops waiting");
});

test("another account's runs are left alone", async () => {
  const c = cloud();
  assert.equal((await sendUnsent([U(20, 47, "someone else")], "leo", c)).size, 0);
  assert.equal(c.rows.length, 0);
});

test("sync dying halfway keeps the rest for next time", async () => {
  const c = cloud([], { failAfter: 1 });
  const done = await sendUnsent([U(40, 3), U(30, 2), U(20, 1)], "leo", c);
  assert.deepEqual([...done], [at(20)]);
});
