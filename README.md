# StashGet for Chrome and Brave

Send the current page, a link, or a media URL to [StashGet Desktop](https://github.com/StashGet/stashget) on macOS. The extension prepares a draft in Queue. You choose when to download.

## Load the development build

1. Build the companion desktop app with `bun run electron:package` in the stashget repository. Open the resulting Stashget.app once so macOS can recognize `stashget://` links. The build must include the extension URL handler.
2. Open `brave://extensions` or `chrome://extensions` and enable Developer mode.
3. Click **Load unpacked** and choose the `extension` directory containing manifest.json. Pin StashGet to the toolbar.

## Find downloads on a page

Open the toolbar popup to scan the active page. Filter by **Video**, **Audio**, **Images**, or **Files**. Image cards load thumbnails from the source as you browse. Select a card to fill the link field. Video and audio have playback controls. Stream playlists, documents, archives, and links that block embedding may have no preview. Click **Open in StashGet**. Choose **Rescan** after scrolling or starting playback to pick up new elements.

YouTube watch links, Shorts, and X video posts appear under Video. Select a video card to send its page URL in Auto mode. StashGet Desktop checks the available formats. A video card indicates detection only. Playback and downloads depend on site access and format support.

The scanner checks accessible frames, open shadow roots, media elements, structured metadata, download links, and recent media resource URLs. It keeps up to 100 links per category per frame. Stream manifests and player pages use Auto mode. Direct resources use Direct file. The extension cannot read protected streams or frames outside the granted site. Browser-only blob URLs cannot be downloaded directly.

## Send a link

Click the toolbar icon to use the active page or paste an address. You can also right-click a link, page, image, audio clip, or video and choose **Send to StashGet**.

Use **Auto** for media pages or common file extensions. Select **Direct file** for a download URL without a recognizable extension. Click **Open in StashGet** to fill Queue directly. The browser may ask permission to launch the Mac app. Auto mode can inspect the link immediately. Click **Download** to start.

Only HTTP and HTTPS links are accepted. Browser-only blob URLs, embedded credentials, and links longer than 8192 characters are unsupported. The extension does not intercept downloads or copy browser cookies. The desktop app must be able to access the link independently.

## Development

No build step or package installation is needed. Run `node --test tests/*.js` with Node 24 or newer. Reload the extension from the browser's extensions page after editing.

The Manifest V3 extension uses activeTab and scripting to inspect the page when you open the popup, contextMenus for right-click actions, and session storage to pass a clicked URL to the review window. The window removes the entry when it reads it. No host permissions are requested.
