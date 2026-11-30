// URL-based heuristic checks.
// Each matching rule adds points; the total score determines the risk level.

import { parse } from "tldts";

const SUSPICIOUS_TLDS = ["zip", "mov", "xyz", "top", "click", "gq", "tk", "ml", "cf", "work", "rest"];
// Brand keyword -> registrable domains the brand really owns. A host that
// contains the keyword but is not one of these (or a subdomain of one) is
// treated as impersonation, so paypal.xyz and garanti.tk are caught.
const BRAND_DOMAINS = {
  paypal: ["paypal.com", "paypal.me"],
  apple: ["apple.com"],
  google: ["google.com", "google.com.tr", "googleapis.com", "googleusercontent.com", "googlevideo.com"],
  microsoft: ["microsoft.com", "microsoftonline.com"],
  netflix: ["netflix.com", "netflix.net"],
  amazon: ["amazon.com", "amazon.com.tr", "amazon.co.uk", "amazon.de", "amazonaws.com"],
  facebook: ["facebook.com", "facebook.net"],
  instagram: ["instagram.com"],
  garanti: ["garanti.com.tr", "garantibbva.com.tr"],
  akbank: ["akbank.com", "akbank.com.tr"],
  ziraat: ["ziraat.com.tr", "ziraatbank.com.tr"],
  isbank: ["isbank.com.tr"],
  edevlet: ["turkiye.gov.tr"],
  turkiye: ["turkiye.gov.tr"]
};
const LURE_WORDS = ["login", "signin", "verify", "account", "update", "secure", "wallet", "giris", "dogrula", "hesap", "guncelle"];

export const RULES = [
  {
    id: "ip-host",
    description: "Uses a raw IP address instead of a domain name",
    weight: 30,
    // IPv4 (the URL parser already turns forms like 0x7f.1 into 127.0.0.1)
    // or IPv6, which the parser keeps in brackets: [::1].
    test: (u) => /^\d{1,3}(\.\d{1,3}){3}$/.test(u.hostname) || u.hostname.startsWith("[")
  },
  {
    id: "punycode",
    description: "Domain contains punycode (xn--) and may imitate another domain",
    weight: 25,
    test: (u) => u.hostname.split(".").some((p) => p.startsWith("xn--"))
  },
  {
    id: "at-symbol",
    description: "URL hides the real destination behind an '@' (user info before the host)",
    weight: 20,
    // Only the part before the host matters: https://paypal.com@evil.example
    // opens evil.example. An '@' in the path or query (youtube.com/@channel)
    // is harmless.
    test: (u) => u.username !== "" || u.password !== ""
  },
  {
    id: "many-subdomains",
    description: "Unusually many subdomains",
    weight: 15,
    // Counted on the part before the registrable domain, so a.b.example.com.tr
    // is not penalised for the two-label .com.tr suffix.
    test: (u) => (parse(u.hostname).subdomain || "").split(".").filter(Boolean).length > 2
  },
  {
    id: "suspicious-tld",
    description: "Top-level domain commonly used for abuse",
    weight: 15,
    test: (u) => SUSPICIOUS_TLDS.includes(u.hostname.split(".").pop())
  },
  {
    id: "long-url",
    description: "URL is unusually long",
    weight: 10,
    test: (u) => u.href.length > 120
  },
  {
    id: "many-hyphens",
    description: "Domain name contains many hyphens",
    weight: 10,
    test: (u) => (u.hostname.match(/-/g) || []).length >= 3
  },
  {
    id: "brand-impersonation",
    description: "A well-known brand name appears in a domain the brand does not own",
    weight: 25,
    test: (u) => {
      // Registrable domain from the Public Suffix List: www.akbank.com.tr -> akbank.com.tr
      const domain = parse(u.hostname).domain;
      return Object.entries(BRAND_DOMAINS).some(
        ([brand, official]) => u.hostname.includes(brand) && !official.includes(domain)
      );
    }
  },
  {
    id: "lure-words",
    description: "URL contains lure words such as login or verify",
    weight: 10,
    test: (u) => LURE_WORDS.some((w) => u.href.toLowerCase().includes(w))
  },
  {
    id: "no-https",
    description: "Connection is not encrypted (no HTTPS)",
    weight: 10,
    test: (u) => u.protocol === "http:"
  }
];

export function runHeuristics(urlString) {
  let url;
  try {
    url = new URL(urlString);
  } catch {
    return { score: 0, matches: [] };
  }
  // "evil.xyz." and "evil.xyz" are the same host; drop the trailing dot so
  // every rule sees the real TLD.
  if (url.hostname.endsWith(".")) {
    url.hostname = url.hostname.replace(/\.+$/, "");
  }
  const matches = RULES.filter((r) => {
    try {
      return r.test(url);
    } catch {
      return false;
    }
  }).map(({ id, description, weight }) => ({ id, description, weight }));
  const score = Math.min(100, matches.reduce((s, m) => s + m.weight, 0));
  return { score, matches };
}
