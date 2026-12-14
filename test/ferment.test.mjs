import { test } from "node:test";
import assert from "node:assert/strict";
import { ferment, fromJSON, recipe } from "../dist/src/index.js";
import { eventSchema, lineupSchema } from "../dist/examples/festival-data.js";

const festival = recipe({ event: eventSchema, lineup: lineupSchema }, ({ event, lineup }) =>
  event && lineup && event.edition !== lineup.edition
    ? [{ ingredient: "lineup", code: "edition_mismatch", detail: "Lineup edition does not match the event." }]
    : [],
);
const event = { title: "Fictional Festival", edition: 2026 };
const lineup = { edition: 2026, artists: [{ name: "Fictional Artist" }] };
const loadEvent = async () => event;

test("returns fully checked data when the recipe passes", async () => {
  const jar = await ferment(festival, { event: loadEvent, lineup: async () => lineup });
  assert.deepEqual(jar, { botched: false, data: { event, lineup } });
});

test("excludes a shape-valid lineup from the wrong edition", async () => {
  const jar = await ferment(festival, {
    event: loadEvent,
    lineup: async () => ({ ...lineup, edition: 2025 }),
  });
  assert.equal(jar.botched, true);
  assert.deepEqual(jar.valid, { event });
  assert.equal(jar.issues[0].ingredient, "lineup");
  assert.equal(jar.issues[0].kind, "rule");
  assert.equal(jar.issues[0].code, "edition_mismatch");
});

test("accepts a valid empty lineup without treating it as missing", async () => {
  const empty = { edition: 2026, artists: [] };
  const jar = await ferment(festival, { event: loadEvent, lineup: async () => empty });
  assert.deepEqual(jar, { botched: false, data: { event, lineup: empty } });
});

test("names the path of malformed JSON without returning the raw payload", async () => {
  const jar = await ferment(festival, {
    event: loadEvent,
    lineup: fromJSON(async () => ({ edition: 2026, artists: [{ name: null }], privateField: "secret" })),
  });
  assert.deepEqual(jar, {
    botched: true,
    valid: { event },
    issues: [{ ingredient: "lineup", kind: "schema", code: "invalid_type", path: ["artists", "0", "name"] }],
  });
  assert.ok(!JSON.stringify(jar).includes("secret"));
});

test("marks a bad event as botched; caller can decline to render", async () => {
  const jar = await ferment(festival, {
    event: fromJSON(async () => ({ ...event, edition: "2026" })),
    lineup: async () => lineup,
  });
  assert.equal(jar.botched, true);
  assert.equal(jar.valid.event, undefined);
  assert.deepEqual(jar.valid.lineup, lineup);
  assert.deepEqual(jar.issues[0].path, ["edition"]);
});

test("records sync throws and rejections without exposing exception text", async () => {
  const jar = await ferment(festival, {
    event: () => { throw new Error("private request details"); },
    lineup: async () => { throw new Error("private response body"); },
  });
  assert.deepEqual(jar, {
    botched: true,
    valid: {},
    issues: [
      { ingredient: "event", kind: "load", code: "loader_failed" },
      { ingredient: "lineup", kind: "load", code: "loader_failed" },
    ],
  });
});

test("starts independent loaders without waiting for the first to finish", async () => {
  let secondStarted = false;
  const jar = await ferment(festival, {
    event: async () => {
      await Promise.resolve();
      assert.equal(secondStarted, true);
      return event;
    },
    lineup: async () => {
      secondStarted = true;
      return lineup;
    },
  });
  assert.equal(jar.botched, false);
});

test("a thrown cross-ingredient rule withholds the ambiguous subset", async () => {
  const badRecipe = recipe({ event: eventSchema, lineup: lineupSchema }, () => {
    throw new Error("private rule details");
  });
  const jar = await ferment(badRecipe, { event: loadEvent, lineup: async () => lineup });
  assert.deepEqual(jar, {
    botched: true,
    valid: {},
    issues: [{ ingredient: null, kind: "recipe", code: "check_failed" }],
  });
});
