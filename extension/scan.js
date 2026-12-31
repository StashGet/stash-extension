// Injected in the active tab's isolated world. Keep all dependencies inside.
export function scanPage() {
  const groups = { Video: new Map(), Audio: new Map(), Images: new Map(), Files: new Map() };
  const seen = new Set();
  let limited = false;

  const streamMime = /mpegurl|dash\+xml/i;
  const mediaKinds = new Map([["video", "Video"], ["audio", "Audio"]]);
  const fileExtensions = new Set([
    "pdf", "epub", "txt", "csv", "json", "doc", "docx", "xls", "xlsx", "ppt", "pptx",
    "odt", "rtf", "zip", "7z", "rar", "tar", "gz", "bz2", "xz", "dmg", "pkg", "iso",
    "exe", "msi", "apk", "srt", "vtt",
  ]);

  function classify(path, mime) {
    if (streamMime.test(mime)) return "Video";
    if (/^video\//i.test(mime) || /\.(mp4|m4v|webm|mov|mkv|avi|ogv|m3u8|mpd)$/i.test(path)) return "Video";
    if (/^audio\//i.test(mime) || /\.(mp3|m4a|aac|ogg|opus|wav|flac|weba)$/i.test(path)) return "Audio";
    if (/^image\//i.test(mime) || /\.(jpe?g|png|gif|svg|webp|avif|bmp|heic|tiff?|ico)$/i.test(path)) return "Images";
    if (/^application\/(?!xhtml)/i.test(mime) ||
        fileExtensions.has(/\.([a-z0-9]+)$/i.exec(path)?.[1].toLowerCase())) return "Files";
  }

  function candidateUrl(raw, page) {
    if (typeof raw !== "string" || !raw.trim() || raw.length > 8192 || raw.trim().startsWith("#")) return;
    let url;
    try { url = new URL(raw, document.baseURI); } catch { return; }
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password ||
        url.href.length > 8192 || seen.has(url.href)) return;
    if (/(^|\.)googlevideo\.com$|(^|\.)video\.twimg\.com$/i.test(url.hostname) && !page) return;
    return url;
  }

  function add(raw, hint, label = "", mime = "", page = false, poster = "") {
    const url = candidateUrl(raw, page);
    if (!url) return;
    const suggested = url.searchParams.get("filename") || url.searchParams.get("download");
    const kind = page ? hint : classify(url.pathname, mime) || (suggested && classify(suggested, "")) || hint;
    if (!kind) return;
    const group = groups[kind];
    if (group.size >= 100) { limited = true; return; }
    let name = suggested?.includes(".") ? suggested : url.pathname.split("/").pop();
    try { name = decodeURIComponent(name); } catch { /* Keep the original filename. */ }
    const stream = /\.(m3u8|mpd)$/i.test(url.pathname) || streamMime.test(mime);
    group.set(url.href, {
      url: url.href, kind, stream, page, poster: /^https?:/i.test(poster) ? poster : "",
      name: (label.trim() || name || url.hostname).slice(0, 150),
    });
    seen.add(url.href);
  }

  const youtubePath = /^\/(?:shorts|live|embed)\/([^/]+)/;
  function youtubeId(url) {
    if (/^(www\.)?youtu\.be$/i.test(url.hostname)) return url.pathname.slice(1);
    if (!/(^|\.)youtube(-nocookie)?\.com$/i.test(url.hostname)) return;
    if (url.pathname === "/watch") return url.searchParams.get("v");
    return youtubePath.exec(url.pathname)?.[1];
  }

  // Media Source players often expose only temporary blob URLs. Send a stable
  // page link to the desktop extractor instead of downloading a partial segment.
  function youtube(raw, title) {
    if (typeof raw !== "string" || !raw) return false;
    let url;
    try { url = new URL(raw, document.baseURI); } catch { return false; }
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) return false;
    const id = youtubeId(url);
    if (!id || !/^[\w-]{11}$/.test(id)) return false;
    add("https://www.youtube.com/watch?v=" + id, "Video", title || "YouTube · " + id,
      "", true, "https://i.ytimg.com/vi/" + id + "/mqdefault.jpg");
    return true;
  }

  function postLink(raw) {
    if (!raw) return;
    let url;
    try { url = new URL(raw, document.baseURI); } catch { return; }
    if (!/(^|\.)(twitter|x)\.com$/i.test(url.hostname)) return;
    const path = /^\/(\w+|i\/web)\/status\/(\d+)/.exec(url.pathname);
    return path && "https://x.com/" + path[1] + "/status/" + path[2];
  }

  function scanPosts(root) {
    for (const article of root.querySelectorAll('article, [data-testid="tweet"]')) {
      const player = article.querySelector('video, [data-testid="videoPlayer"], [data-testid="videoComponent"], img[src*="video_thumb"]');
      if (!player) continue;
      const permalink = article.querySelector("time")?.closest("a")?.href ||
        article.querySelector('a[href*="/status/"]')?.href;
      const post = postLink(permalink) || (!permalink && postLink(document.URL));
      if (post) add(post, "Video", article.querySelector('[data-testid="tweetText"]')?.textContent || "X video",
        "", true, player.poster || player.querySelector("img")?.src || player.src);
    }
    const currentPost = postLink(document.URL);
    if (currentPost && !root.querySelector?.("article") &&
        root.querySelector?.('video, [data-testid="videoPlayer"], meta[property="og:video"]')) {
      add(currentPost, "Video", document.title, "", true);
    }
  }

  function scanFrames(root) {
    for (const frame of root.querySelectorAll("iframe[src]")) {
      if (youtube(frame.src, frame.title)) continue;
      let host;
      try { host = new URL(frame.src, document.baseURI).hostname; } catch { continue; }
      if (host === "player.vimeo.com" || host === "w.soundcloud.com" || host === "open.spotify.com") {
        add(frame.src, host === "player.vimeo.com" ? "Video" : "Audio", frame.title || host, "", true);
      } else add(frame.src, null, frame.title);
    }
  }

  function addStructuredMedia(node) {
    const kind = node["@type"] === "VideoObject" ? "Video" : "Audio";
    const title = typeof node.name === "string" ? node.name : document.title;
    if (node.contentUrl) add(node.contentUrl, kind, title);
    else if (!youtube(node.embedUrl, title)) add(node.embedUrl || document.URL, kind, title, "", true);
  }

  function visitStructuredData(data) {
    const pending = [data];
    while (pending.length) {
      const node = pending.pop();
      if (!node || typeof node !== "object") continue;
      if (["VideoObject", "AudioObject"].includes(node["@type"])) addStructuredMedia(node);
      for (const value of Object.values(node)) {
        if (value && typeof value === "object") pending.push(value);
      }
    }
  }

  function scanStructuredData(root) {
    for (const script of root.querySelectorAll('script[type="application/ld+json"]')) {
      if (script.textContent.length > 1000000) continue;
      let data;
      try { data = JSON.parse(script.textContent); } catch { continue; }
      visitStructuredData(data);
    }
  }

  function scanMedia(root, social) {
    for (const media of root.querySelectorAll("video, audio")) {
      const kind = media.localName === "video" ? "Video" : "Audio";
      if (media.currentSrc?.startsWith("blob:") || media.src?.startsWith("blob:") || media.srcObject) {
        if (!social && !media.closest?.("article")?.querySelector('a[href*="/status/"]')) {
          add(document.URL, kind, media.title || document.title, "", true, media.poster);
        }
      }
      add(media.currentSrc, kind, media.title);
      add(media.getAttribute("src"), kind, media.title);
      for (const source of media.querySelectorAll("source")) {
        add(source.getAttribute("src") || source.dataset.src, kind, media.title, source.type);
      }
      add(media.dataset.src, kind, media.title);
      add(media.getAttribute("poster"), "Images");
    }
  }

  function scanLinks(root) {
    for (const anchor of root.querySelectorAll("a[href], object[data], embed[src]")) {
      const raw = anchor.getAttribute("href") || anchor.getAttribute("data") || anchor.getAttribute("src");
      if (youtube(raw, anchor.title || anchor.getAttribute("aria-label") || anchor.textContent?.trim())) continue;
      add(raw, anchor.hasAttribute("download") ? "Files" : null,
        anchor.getAttribute("download") || anchor.title, anchor.type);
    }
  }

  function scanImages(root) {
    for (const img of root.images || root.querySelectorAll("img")) {
      add(img.dataset.src || img.dataset.original || img.dataset.lazySrc, "Images", img.alt);
      add(img.currentSrc || img.getAttribute("src"), "Images", img.alt);
    }
  }

  function scanMetadata(root) {
    for (const meta of root.querySelectorAll("meta[property], meta[name]")) {
      const key = meta.getAttribute("property") || meta.name;
      const match = /^(?:og|twitter):(image|audio|video)(?::(?:url|secure_url|src))?$/i.exec(key);
      if (match && !youtube(meta.content, document.title)) add(meta.content, { image: "Images", audio: "Audio", video: "Video" }[match[1].toLowerCase()]);
    }
  }

  // Players using blob URLs can still expose the original stream manifest.
  function scanResources() {
    for (const entry of globalThis.performance?.getEntriesByType?.("resource") || []) {
      let path;
      try { path = new URL(entry.name).pathname; } catch { continue; }
      const kind = classify(path, entry.contentType || "") ||
        mediaKinds.get(entry.initiatorType);
      if (kind === "Video" || kind === "Audio") {
        if (/\.(m4s|ts|cmfv|cmfa)$/i.test(path)) continue;
        add(entry.name, kind, "", entry.contentType);
      }
    }
  }

  const social = youtube(document.URL, document.title) || !!postLink(document.URL) ||
    /(^|\.)(x|twitter|youtube)\.com$/i.test(globalThis.location?.hostname || "");
  const roots = [document];
  for (const root of roots) {
    for (const node of root.querySelectorAll("*")) {
      if (node.shadowRoot) roots.push(node.shadowRoot);
    }
    scanPosts(root);
    scanFrames(root);
    scanStructuredData(root);
    scanMedia(root, social);
    scanLinks(root);
    scanImages(root);
    scanMetadata(root);
  }
  scanResources();
  return { items: Object.values(groups).flatMap(group => [...group.values()]), limited };
}
