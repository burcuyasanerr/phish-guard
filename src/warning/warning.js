// Only http(s) addresses are shown and offered as "continue anyway" targets.
// Anything else (javascript:, data:, chrome:, a malformed value) is refused, so
// the page can never be used to run code or open an internal page.
function parseTarget(raw) {
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

const target = parseTarget(new URLSearchParams(location.search).get("url") || "");
const proceed = document.getElementById("proceed");

if (target) {
  document.getElementById("url").textContent = target.href;
} else {
  document.getElementById("url").textContent = "(invalid address)";
  proceed.hidden = true;
}

document.getElementById("back").onclick = () => {
  if (history.length > 2) history.go(-2);
  else location.href = "https://www.google.com";
};

proceed.onclick = async () => {
  if (!target) return;
  await chrome.runtime.sendMessage({ type: "ALLOW_SITE", hostname: target.hostname });
  location.href = target.href;
};
