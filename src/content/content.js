// Collects risk signals from the page content and sends their ids to the
// background, which decides how much each signal counts (src/lib/page-signals.js).
// The background replies with the page's result; suspicious and dangerous
// pages get a warning banner, whether the risk comes from the URL or the page.
// Note: content scripts cannot be loaded as ES modules, so this file is self-contained.

(function () {
  const signals = [];
  const isHttps = location.protocol === "https:";

  const passwordFields = document.querySelectorAll('input[type="password"]');
  if (passwordFields.length > 0 && !isHttps) {
    signals.push("password-over-http");
  }

  // Form submitting data to a different domain
  for (const form of document.forms) {
    const action = form.getAttribute("action");
    if (!action) continue;
    try {
      const target = new URL(action, location.href);
      if (target.hostname && target.hostname !== location.hostname && form.querySelector('input[type="password"]')) {
        signals.push("cross-domain-form");
        break;
      }
    } catch {
      /* invalid action, ignore */
    }
  }

  // The banner lives in a closed shadow root on an element with a random tag
  // name and no id, so the page cannot find it with a fixed selector, style
  // its contents, or reach inside it from a script. Inline !important styles on
  // the host beat page rules such as "html > * { display: none !important }".
  // If the page removes the host, it is put back until the user closes it.
  const HOST_STYLE = [
    "all: initial", "display: block", "position: fixed", "top: 0", "left: 0", "right: 0",
    "z-index: 2147483647", "visibility: visible", "opacity: 1"
  ].map((rule) => `${rule} !important`).join("; ");

  const MAX_REATTACH = 10;

  // Always report, even with no signals: the URL alone can make the page
  // suspicious, and the reply tells us whether to show the banner.
  chrome.runtime.sendMessage({ type: "PAGE_SIGNALS", signals }, (result) => {
    if (chrome.runtime.lastError || !result) return;
    if (result.level === "dangerous" || result.level === "suspicious") {
      showBanner(result);
    }
  });

  function showBanner(result) {
    const host = document.createElement(`x-${crypto.randomUUID()}`);
    host.setAttribute("style", HOST_STYLE);
    const root = host.attachShadow({ mode: "closed" });

    const style = document.createElement("style");
    style.textContent = `
      .bar {
        padding: 10px 16px; font: 600 14px system-ui, sans-serif; color: #fff;
        text-align: center; background: ${result.level === "dangerous" ? "#c62828" : "#f57f17"};
      }
      button {
        margin-left: 12px; background: none; border: none; color: #fff;
        cursor: pointer; font-size: 14px;
      }
    `;

    const bar = document.createElement("div");
    bar.className = "bar";
    bar.textContent =
      result.level === "dangerous"
        ? "⚠️ Phish Guard: This site looks dangerous. Do not enter personal information!"
        : "⚠️ Phish Guard: This site looks suspicious. Be careful.";

    let reattached = 0;
    const observer = new MutationObserver(() => {
      if (!host.isConnected && reattached < MAX_REATTACH) {
        reattached++;
        document.documentElement.appendChild(host);
      }
    });

    const close = document.createElement("button");
    close.textContent = "✕";
    close.onclick = () => {
      observer.disconnect();
      host.remove();
    };
    bar.appendChild(close);

    root.append(style, bar);
    document.documentElement.appendChild(host);
    observer.observe(document.documentElement, { childList: true });
  }
})();
