import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { normalizeHostname } from "../src/lib/hostname.js";

describe("normalizeHostname", () => {
  test("accepts plain hostnames and lowercases them", () => {
    assert.equal(normalizeHostname("Example.COM"), "example.com");
    assert.equal(normalizeHostname("sub.example.com.tr"), "sub.example.com.tr");
  });

  test("accepts IP addresses", () => {
    assert.equal(normalizeHostname("127.0.0.1"), "127.0.0.1");
    assert.equal(normalizeHostname("[::1]"), "[::1]");
  });

  test("rejects values that are not a plain hostname", () => {
    for (const value of ["", "a b", "example.com/path", "example.com:8080", "user@example.com", "javascript:alert(1)", "https://example.com"]) {
      assert.equal(normalizeHostname(value), null, value);
    }
  });

  test("rejects non-string values", () => {
    for (const value of [undefined, null, 42, {}, ["example.com"]]) {
      assert.equal(normalizeHostname(value), null);
    }
  });
});
