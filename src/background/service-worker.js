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

// Latest analysis result per tab (read by the popup).
const results = new Map();
// Extra signals reported by the page (content script).
const pageSignals = new Map();

async function getAllowlist() {
  const { allowlist = [] } = await chrome.storage.sync.get("allowlist");
  return allowlist;
}

function isHttp(url) {
  return url && (url.startsWith("http://") || url.startsWith("https://"));
}

async function evaluateTab(tabId, url) {
  if (!isHttp(url)) return;
  const host = new URL(url).hostname;
  const allowlist = await getAllowlist();

  if (allowlist.includes(host)) {
    const r = { url, hostname: host, level: RISK.SAFE, score: 0, reasons: [], allowlisted: true };
    results.set(tabId, r);
    updateBadge(tabId, r);
    return r;
  }

  const result = await analyzeUrl(url, pageSignals.get(tabId) || []);
  results.set(tabId, result);
  updateBadge(tabId, result);

  // Redirect blocklisted sites to the warning page.
  if (result.blocked) {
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
  pageSignals.delete(tabId);
  evaluateTab(tabId, url);
});

chrome.tabs.onRemoved.addListener((tabId) => {
  results.delete(tabId);
  pageSignals.delete(tabId);
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  switch (msg.type) {
    case "PAGE_SIGNALS": {
      const tabId = sender.tab?.id;
      if (tabId == null) return;
      pageSignals.set(tabId, resolvePageSignals(msg.signals));
      evaluateTab(tabId, sender.tab.url).then((r) => sendResponse(r));
      return true;
    }
    case "GET_RESULT": {
      sendResponse(results.get(msg.tabId) || null);
      return;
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
