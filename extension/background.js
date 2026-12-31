import { target } from "./links.js";

chrome.runtime.onInstalled.addListener(async () => {
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({
    id: "send",
    title: "Send to StashGet",
    contexts: ["link", "page", "video", "audio", "image"],
    documentUrlPatterns: ["http://*/*", "https://*/*"],
  });
});

chrome.contextMenus.onClicked.addListener(async info => {
  if (info.menuItemId !== "send") return;
  // Keep the source link out of the review window's URL and browser history.
  const key = crypto.randomUUID();
  await chrome.storage.session.set({ [key]: target(info) });
  try {
    await chrome.windows.create({
      type: "popup", width: 410, height: 400,
      url: chrome.runtime.getURL("popup.html#" + key),
    });
  } catch (error) {
    await chrome.storage.session.remove(key);
    throw error;
  }
});
