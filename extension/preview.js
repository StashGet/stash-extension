const panel = document.querySelector("#preview");

export function clearPreview() {
  const player = panel.querySelector("audio, video");
  if (player) {
    player.pause();
    player.removeAttribute("src");
    player.load();
  }
  panel.replaceChildren();
  panel.hidden = true;
}

export function showPreview(item) {
  clearPreview();
  panel.hidden = false;
  const message = document.createElement("small");
  panel.append(message);
  if (item.page) {
    message.textContent = item.kind + " page · StashGet will inspect this link for available formats.";
    return;
  }
  const tag = { Images: "img", Video: "video", Audio: "audio" }[item.kind];
  if (!tag || item.stream) {
    message.textContent = item.stream ? "Stream playlist · Open in StashGet to inspect." :
      "No inline preview for this file type.";
    return;
  }

  const media = document.createElement(tag);
  message.textContent = "Loading preview…";
  if (tag === "img") {
    media.alt = item.name;
    media.referrerPolicy = "no-referrer";
  } else {
    media.controls = true;
    media.preload = "metadata";
    media.playsInline = true;
    media.setAttribute("aria-label", item.name);
  }
  media.addEventListener(tag === "img" ? "load" : "loadedmetadata", () => message.remove());
  media.addEventListener("error", () => {
    if (!panel.contains(media)) return;
    media.remove();
    message.textContent = "Preview unavailable. The site may restrict access or the format may be unsupported.";
    panel.replaceChildren(message);
  });
  panel.append(media);
  media.src = item.url;
}
