export function webLink(input) {
  if (typeof input !== "string" || !/^https?:\/\//i.test(input.trim())) return "";
  try {
    const url = new URL(input.trim());
    if (url.username || url.password || url.href.length > 8192) return "";
    return url.href;
  } catch {
    return "";
  }
}

export function handoff(input, mode) {
  const url = webLink(input);
  if (!url || !["auto", "file"].includes(mode)) return "";
  return "stashget://send?" + new URLSearchParams({ url, mode });
}

export function target(info) {
  return webLink(info.linkUrl || info.srcUrl || info.pageUrl);
}
