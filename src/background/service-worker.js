import { analyzeUrl, RISK } from "../lib/analyzer.js";
import { normalizeHostname } from "../lib/hostname.js";
import { resolvePageSignals } from "../lib/page-signals.js";

const WARNING_PAGE = chrome.runtime.getURL("src/warning/warning.html");

// True only for messages sent by the extension's own warning page. A content
// script also runs as part of the extension, but its sender.url is the URL of
// the website it is injected into.
function isFromWarningPage(sender) {
  return sender.id === chrome.runtime.id &&
    typeof sender.url === "string" && sender.url.split(/[?#]/)[0] === WARNING_PAGE;
}

const BADGE = {
  [RISK.SAFE]: { text: "", color: "#2e7d32" },
  [RISK.SUSPICIOUS]: { text: "!", color: "#f9a825" },
  [RISK.DANGEROUS]: { text: "X", color: "#c62828" }
};

// Per-tab state lives in chrome.storage.session, not in memory: Chrome stops
// the service worker when it is idle, which would wipe in-memory Maps.
// Keys: "result:<tabId>" (latest analysis, read by the popup) and
// "signals:<tabId>" (signals reported by the content script).
async function getForTab(prefix, tabId) {
  const key = `${prefix}:${tabId}`;
  const data = await chrome.storage.session.get(key);
  return data[key];
}

function setForTab(prefix, tabId, value) {
  return chrome.storage.session.set({ [`${prefix}:${tabId}`]: value });
}

function clearTab(tabId, prefixes = ["result", "signals"]) {
  return chrome.storage.session.remove(prefixes.map((p) => `${p}:${tabId}`));
}

async function getAllowlist() {
  const { allowlist = [] } = await chrome.storage.sync.get("allowlist");
  return allowlist;
}

function isHttp(url) {
  return url && (url.startsWith("http://") || url.startsWith("https://"));
}

async function evaluateTab(tabId, url) {
  if (!isHttp(url)) {
    // Not a web page (new tab, chrome://, the warning page, a file): there is
    // nothing to score, so make sure the previous page's badge does not linger.
    chrome.action.setBadgeText({ tabId, text: "" });
    return;
  }
  const host = new URL(url).hostname;
  const allowlist = await getAllowlist();

  if (allowlist.includes(host)) {
    const r = { url, hostname: host, level: RISK.SAFE, score: 0, reasons: [], allowlisted: true };
    await setForTab("result", tabId, r);
    updateBadge(tabId, r);
    return r;
  }

  const signals = (await getForTab("signals", tabId)) || [];
  const result = await analyzeUrl(url, signals);
  await setForTab("result", tabId, result);
  updateBadge(tabId, result);

  // Send dangerous sites (blocklisted, or scoring 60+) to the warning page.
  // This runs on navigation and again when the content script reports page
  // signals, so a page that only becomes dangerous after its signals are
  // counted is redirected too. The warning page is not http(s), so it is never
  // evaluated itself, and "continue anyway" allowlists the host.
  if (result.level === RISK.DANGEROUS) {
    const warning = chrome.runtime.getURL(
      `src/warning/warning.html?url=${encodeURIComponent(url)}`
    );
    chrome.tabs.update(tabId, { url: warning });
  }
  return result;
}

function updateBadge(tabId, result) {
  const b = BADGE[result.level];
  chrome.action.setBadgeText({ tabId, text: b.text });
  chrome.action.setBadgeBackgroundColor({ tabId, color: b.color });
}

chrome.webNavigation.onCommitted.addListener(({ tabId, frameId, url }) => {
  if (frameId !== 0) return;
  // The stored result and signals belong to the previous page; drop them before
  // analyzing the new one, so the popup never shows an old page's result.
  clearTab(tabId).then(() => evaluateTab(tabId, url));
});

chrome.tabs.onRemoved.addListener((tabId) => {
  clearTab(tabId);
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  switch (msg.type) {
    case "PAGE_SIGNALS": {
      const tabId = sender.tab?.id;
      if (tabId == null) return;
      const url = sender.tab.url;
      const signals = resolvePageSignals(msg.signals);
      (async () => {
        // With no signals the score cannot change, so reuse the result stored
        // when the page was committed instead of analyzing it (and possibly
        // redirecting it) a second time.
        if (signals.length === 0) {
          const stored = await getForTab("result", tabId);
          if (stored && stored.url === url) return stored;
        }
        await setForTab("signals", tabId, signals);
        return evaluateTab(tabId, url);
      })().then(sendResponse, () => sendResponse(null));
      return true;
    }
    case "GET_RESULT": {
      // If nothing is stored (for example the tab was opened before the
      // extension was installed or reloaded), analyze the tab now.
      getForTab("result", msg.tabId)
        .then(async (stored) => {
          if (stored) return stored;
          const tab = await chrome.tabs.get(msg.tabId);
          return (await evaluateTab(msg.tabId, tab.url)) || null;
        })
        .then(sendResponse, () => sendResponse(null));
      return true;
    }
    case "ALLOW_SITE": {
      const hostname = normalizeHostname(msg.hostname);
      if (!isFromWarningPage(sender) || !hostname) {
        sendResponse({ ok: false });
        return;
      }
      getAllowlist().then(async (list) => {
        if (!list.includes(hostname)) list.push(hostname);
        await chrome.storage.sync.set({ allowlist: list });
        sendResponse({ ok: true });
      });
      return true;
    }
  }
});
