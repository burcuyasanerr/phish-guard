// Accuracy tests for the URL heuristics: real sites that must not be flagged
// (false positives) and phishing tricks that must be caught (bypasses).
//
// When adding a case the code does not handle yet, mark it with
// `{ todo: true }`. A failing todo test is reported but does not fail
// `npm test` or CI. Remove the marker in the same change that fixes it.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { runHeuristics } from "../src/lib/heuristics.js";

const ids = (url) => runHeuristics(url).matches.map((m) => m.id);
const score = (url) => runHeuristics(url).score;

describe("public suffixes", () => {
  test("a bank's own .com.tr domain is not brand impersonation", () => {
    assert.ok(!ids("https://www.akbank.com.tr/").includes("brand-impersonation"));
  });

  test("the e-Devlet login page is not suspicious", () => {
    assert.ok(score("https://www.turkiye.gov.tr/giris") < 30);
  });

  test("subdomains are counted without the public suffix", () => {
    assert.ok(!ids("https://a.b.akbank.com.tr/").includes("many-subdomains"));
    assert.ok(ids("https://a.b.c.example.com/").includes("many-subdomains"));
  });
});

describe("brand impersonation", () => {
  test("paypal.xyz is flagged", () => {
    assert.ok(ids("https://paypal.xyz/login").includes("brand-impersonation"));
  });

  test("garanti.tk is flagged", () => {
    assert.ok(ids("https://garanti.tk/").includes("brand-impersonation"));
  });

  test("a brand's own service domain is not flagged", () => {
    assert.ok(!ids("https://storage.googleapis.com/").includes("brand-impersonation"));
  });

  test("a brand subdomain on someone else's domain is flagged", () => {
    assert.ok(ids("https://paypal.com.account-check.example/").includes("brand-impersonation"));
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
  test("an IPv6 host is detected as a raw IP address", () => {
    assert.ok(ids("http://[::1]/").includes("ip-host"));
  });
});
