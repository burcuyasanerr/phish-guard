const LABELS = {
  safe: "✅ Looks safe",
  suspicious: "⚠️ Suspicious",
  dangerous: "⛔ Dangerous"
};

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const result = await chrome.runtime.sendMessage({ type: "GET_RESULT", tabId: tab.id });
  const status = document.getElementById("status");

  if (!result) {
    const isWebPage = /^https?:/.test(tab.url || "");
    status.textContent = isWebPage
      ? "This page has not been analyzed."
      : "Phish Guard only checks web pages (http and https).";
    return;
  }

  status.textContent = result.allowlisted ? "✅ Allowed site" : LABELS[result.level];
  status.className = `status ${result.level}`;
  document.getElementById("host").textContent = result.hostname;
  document.getElementById("score").textContent = `Risk score: ${result.score}/100`;

  const list = document.getElementById("reasons");
  for (const r of result.reasons) {
    const li = document.createElement("li");
    li.textContent = r.description;
    list.appendChild(li);
  }
}

document.getElementById("open-options").addEventListener("click", (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});

init();
