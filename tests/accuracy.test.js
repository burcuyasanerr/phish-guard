// Known false positives and bypasses in the URL heuristics.
//
// Tests marked `todo` describe the expected behaviour and do not pass yet.
// A failing todo test is reported but does not fail `npm test` or CI.
// When fixing one of these cases, remove `{ todo: true }` first, watch the
// test fail, then change the code until it passes.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { runHeuristics } from "../src/lib/heuristics.js";

const ids = (url) => runHeuristics(url).matches.map((m) => m.id);
const score = (url) => runHeuristics(url).score;

describe("public suffixes", () => {
  test("a bank's own .com.tr domain is not brand impersonation", { todo: true }, () => {
    assert.ok(!ids("https://www.akbank.com.tr/").includes("brand-impersonation"));
  });

  test("the e-Devlet login page is not suspicious", { todo: true }, () => {
    assert.ok(score("https://www.turkiye.gov.tr/giris") < 30);
  });
});

describe("brand impersonation", () => {
  test("paypal.xyz is flagged", { todo: true }, () => {
    assert.ok(ids("https://paypal.xyz/login").includes("brand-impersonation"));
  });

  test("garanti.tk is flagged", { todo: true }, () => {
    assert.ok(ids("https://garanti.tk/").includes("brand-impersonation"));
  });
});

describe("hostname normalization", () => {
  test("a trailing dot does not hide a suspicious TLD", () => {
    assert.ok(ids("https://evil.xyz./").includes("suspicious-tld"));
  });
});

describe("'@' in URLs", () => {
  test("a YouTube channel URL is not flagged", () => {
    assert.ok(!ids("https://www.youtube.com/@kanal").includes("at-symbol"));
  });

  test("credentials before the host are still flagged", () => {
    assert.ok(ids("https://paypal.com@evil.example/").includes("at-symbol"));
  });

  test("an '@' in the query string is not flagged", () => {
    assert.ok(!ids("https://example.com/share?to=user@example.com").includes("at-symbol"));
  });
});

describe("IP hosts", () => {
  test("an IPv6 host is detected as a raw IP address", { todo: true }, () => {
    assert.ok(ids("http://[::1]/").includes("ip-host"));
  });
});
