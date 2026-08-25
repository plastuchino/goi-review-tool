# Stardance Review Notes Assistant

A Firefox extension that helps reviewers on the [Stardance](https://stardance.hackclub.com) YSWS review platform. On a project's review page, it adds a **"Generate Project Review"** button that reads the project's devlogs, the platform's own analysis, and the linked GitHub repo, then drafts a suggested internal review note for you to copy and use.

This guide assumes no coding experience. Follow the steps in order.

---

## What you'll need before you start

1. **Firefox** (desktop).
2. **A GitHub personal access token.** This lets the extension read the public repo linked on each submission.
3. **An OpenRouter API key.** This is what generates the written review note. You'll need an OpenRouter account with a small amount of credit.
4. **A copy of this extension's files** on your computer (the folder this README is in).

The next two sections walk through getting the token and key. If you already have both, skip to [Installing the extension](#installing-the-extension).

---

## Step 1: Get a GitHub personal access token

1. Go to https://github.com/settings/tokens and log in to GitHub.
2. Click **Generate new token** → **Generate new token (classic)**.
3. Give it any name you like, e.g. `Stardance Review Extension`.
4. Under **Select scopes**, check the box next to **public_repo** (this is enough — the extension only needs to *read* public repositories; do not grant it more than this).
5. Scroll down and click **Generate token**.
6. Copy the token that appears (it starts with `ghp_...`). **Copy it now** — GitHub only shows it once. Paste it somewhere safe temporarily, like a notes app, until you use it in Step 3.

## Step 2: Get an OpenRouter API key

1. Go to https://openrouter.ai and sign up or log in.
2. Add a small amount of credit to your account (the extension defaults to a cheap, Haiku-class model, so cost per review should be small).
3. Go to https://openrouter.ai/keys and click **Create Key**.
4. Copy the key that's generated (it starts with `sk-or-...`). Keep it safe until Step 3.

---

## Installing the extension

Firefox extensions that aren't published on the official add-ons store must be loaded manually. There are two ways to do this — pick the first one unless you're told otherwise.

### Option A: Load Temporary Add-on (simplest)

1. Open Firefox.
2. In the address bar, type `about:debugging` and press Enter.
3. In the left sidebar, click **This Firefox**.
4. Click the **Load Temporary Add-on…** button.
5. A file picker will open. Navigate to this extension's folder and select the file named `manifest.json`.
6. The extension will now appear in the list on that page and its icon may appear in your toolbar. It's installed and active.

**Important:** this method is temporary. If you close Firefox, the extension will be removed and you'll need to repeat these 6 steps next time you want to use it. If you want it to persist across restarts, use Option B.

### Option B: Run with `web-ext` (persists across restarts, requires one extra tool)

This method needs [Node.js](https://nodejs.org) installed first (download and install it from that site if you don't have it — accept the default options during install).

1. Open a terminal:
   - **Mac:** open the **Terminal** app (find it via Spotlight search).
   - **Windows:** open **Command Prompt** or **PowerShell**.
2. Navigate into the extension folder. For example, if it's in your Downloads folder:
   ```
   cd Downloads/goi-firefox-extension
   ```
3. Run:
   ```
   npx web-ext run
   ```
4. This opens a new Firefox window with the extension already loaded. Keep the terminal window open while you work — closing it will close that Firefox window too. Every time you want to use the extension, repeat steps 1–3.

---

## Setting up your keys in the extension

Once the extension is installed (either option above):

1. Find the extension's icon in the Firefox toolbar (top-right, near the address bar). It may be hidden behind a puzzle-piece icon — click that to find it, then optionally pin it.
2. Right-click the icon and choose **Manage Extension** (or find "Stardance Review Notes Assistant" in `about:addons`).
3. Click **Preferences** or **Options** — this opens the extension's settings page in a new tab.
4. Fill in the three fields:
   - **GitHub personal access token** — paste the token from Step 1 (starts with `ghp_...`).
   - **OpenRouter API key** — paste the key from Step 2 (starts with `sk-or-...`).
   - **OpenRouter model** — you can leave this as-is. It defaults to a low-cost model; only change it if you specifically want to use a different one.
5. Click **Save**.

You only need to do this once — the extension remembers these settings (they're stored locally in your browser, not sent anywhere except to GitHub and OpenRouter when generating a review).

---

## Using the extension

1. Log in to https://stardance.hackclub.com as normal and open a project's **review page** (a URL that looks like `https://stardance.hackclub.com/admin/certification/review/...`).
2. Scroll to the **Devlogs** section of the page.
3. You'll see a new box titled with a **"Generate Project Review"** button, just below the Devlogs heading.
4. Click **Generate Project Review**.
5. Wait a few seconds — the button will show "Generating full project review..." while it works. It's reading the devlogs, the project's GitHub repo, and any flags the platform has already raised.
6. When it's done, a suggested review note appears in the text box below the button.
7. Click **Copy** to copy the note to your clipboard, then paste it wherever you write your review (e.g. into Stardance's own review notes field).

**Note:** The generated text is a *draft suggestion*, not a final answer. Always read it over and use your own judgment before submitting a review — the tool is meant to save you time, not replace your review.

---

## Troubleshooting

- **The button doesn't appear on the page.** Make sure you're on a review page whose URL starts with `https://stardance.hackclub.com/admin/certification/review/`. The extension only activates on that type of page.
- **Clicking "Generate Project Review" shows an error.**
  - Double-check your GitHub token and OpenRouter key are entered correctly in the extension's settings (see [Setting up your keys](#setting-up-your-keys-in-the-extension)).
  - Make sure your OpenRouter account has available credit.
  - If the project's GitHub repo is private, the extension won't be able to read it with a `public_repo`-scoped token.
- **The extension disappeared after restarting Firefox.** This happens with Option A (Load Temporary Add-on) — it's expected. Either reload it each time, or switch to Option B.
- **I can't find the extension icon.** Click the puzzle-piece icon in the toolbar to see all installed extensions, then click the pin icon next to this one to keep it visible.

---

## Privacy notes

- Your GitHub token and OpenRouter key are stored only in your local browser (Firefox's extension storage), never sent to any server other than GitHub's and OpenRouter's own APIs.
- The extension only runs on Stardance review pages and only contacts `api.github.com` and `openrouter.ai` — it doesn't access any other websites.
