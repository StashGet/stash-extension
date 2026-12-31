import { clearPreview, showPreview } from "./preview.js";
import { scanPage } from "./scan.js";
import { handoff, webLink } from "./links.js";

const form = document.querySelector("form");
const input = document.querySelector("#url");
const status = document.querySelector('[role="status"]');
const key = location.hash.slice(1);
let source, tabId;
if (key) {
  source = (await chrome.storage.session.get(key))[key];
  await chrome.storage.session.remove(key);
} else {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  source = tab?.url;
  tabId = tab?.id;
}
input.value = webLink(source);
if (!input.value) {
  status.textContent = "This page has no shareable web link. Paste a link above.";
  input.focus();
}
form.addEventListener("submit", event => {
  event.preventDefault();
  const link = handoff(input.value, new FormData(form).get("mode"));
  if (!link) {
    status.textContent = "Use an HTTP or HTTPS address without embedded credentials.";
    input.focus();
    return;
  }
  status.textContent = "If nothing opens, launch the latest StashGet Desktop build and try again.";
  location.assign(link);
});

const section = document.querySelector("section");
const refresh = document.querySelector("#refresh");
const summary = document.querySelector("#summary");
const filters = document.querySelector("#filters");
const results = document.querySelector("#results");
let items = [];
let filter = "All";

function markSelection() {
  for (const button of results.children) {
    button.setAttribute("aria-pressed", String(button.title === input.value));
  }
}

function render() {
  filters.replaceChildren();
  results.replaceChildren();
  if (!items.length) return;
  const kinds = ["All", ...new Set(items.map(item => item.kind))];
  if (!kinds.includes(filter)) filter = "All";
  for (const kind of kinds) {
    const button = document.createElement("button");
    button.textContent = kind;
    button.setAttribute("aria-pressed", String(filter === kind));
    button.onclick = () => { clearPreview(); filter = kind; render(); };
    filters.append(button);
  }
  for (const item of items) {
    if (filter !== "All" && filter !== item.kind) continue;
    const button = document.createElement("button");
    button.title = item.url;
    const name = document.createElement("strong");
    name.textContent = item.name;
    const thumbnail = document.createElement("span");
    thumbnail.className = "thumbnail";
    const fallback = { Video: "▶ Video", Audio: "♫ Audio", Images: "Image unavailable", Files: "File" };
    thumbnail.textContent = fallback[item.kind];
    if (item.kind === "Images" || item.poster) {
      const image = document.createElement("img");
      image.alt = "";
      image.loading = "lazy";
      image.decoding = "async";
      image.referrerPolicy = "no-referrer";
      image.onerror = () => { thumbnail.textContent = fallback[item.kind]; };
      image.src = item.poster || item.url;
      thumbnail.replaceChildren(image);
    }
    if (item.poster && item.kind === "Video") {
      const badge = document.createElement("span");
      badge.className = "video-badge";
      badge.textContent = "▶ Video";
      thumbnail.append(badge);
    }
    button.append(thumbnail, name);
    button.onclick = () => {
      if (item.kind === "Images") clearPreview();
      else showPreview(item);
      input.value = item.url;
      form.elements.mode.value = item.stream || item.page ? "auto" : "file";
      markSelection();
      status.textContent = "Opens Queue in the Mac app. Click Download there to start.";
    };
    results.append(button);
  }
  results.scrollTop = 0;
  markSelection();
}

async function scan() {
  refresh.disabled = true;
  summary.textContent = "Scanning page…";
  try {
    let frames;
    try {
      frames = await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, func: scanPage });
    } catch {
      frames = await chrome.scripting.executeScript({ target: { tabId }, func: scanPage });
    }
    const found = new Map();
    for (const { result } of frames) {
      for (const item of result?.items || []) if (!found.has(item.url)) found.set(item.url, item);
    }
    items = [...found.values()].sort((a, b) => Number(a.kind === "Images") - Number(b.kind === "Images"));
    summary.textContent = items.length
      ? items.length + (frames.some(frame => frame.result?.limited) ? "+" : "") + " found on this page"
      : "No downloadable links found";
  } catch {
    items = [];
    summary.textContent = "Can’t scan this page";
  } finally {
    render();
    refresh.disabled = false;
  }
}

if (tabId != null && input.value) {
  section.hidden = false;
  refresh.onclick = scan;
  input.addEventListener("input", () => { clearPreview(); markSelection(); });
  scan();
}
