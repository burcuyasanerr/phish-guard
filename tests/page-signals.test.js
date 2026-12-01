import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { PAGE_SIGNALS, resolvePageSignals } from "../src/lib/page-signals.js";

describe("resolvePageSignals", () => {
  test("known ids get their description and weight from the table", () => {
    assert.deepEqual(resolvePageSignals(["password-over-http"]), [
      { id: "password-over-http", ...PAGE_SIGNALS["password-over-http"] }
    ]);
  });

  test("a weight sent by the page is ignored", () => {
    const [signal] = resolvePageSignals([{ id: "password-over-http", weight: -100 }, "password-over-http"]);
    assert.equal(signal.weight, 30);
    assert.equal(resolvePageSignals([{ id: "password-over-http", weight: 100 }]).length, 0);
  });

  test("unknown ids and inherited property names are ignored", () => {
    assert.deepEqual(resolvePageSignals(["made-up", "toString", "__proto__"]), []);
  });

  test("duplicates count once", () => {
    assert.equal(resolvePageSignals(["cross-domain-form", "cross-domain-form"]).length, 1);
  });

  test("non-array input gives no signals", () => {
    for (const value of [undefined, null, "password-over-http", { 0: "password-over-http" }]) {
      assert.deepEqual(resolvePageSignals(value), []);
    }
  });
});
