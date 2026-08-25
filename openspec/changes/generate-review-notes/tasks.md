## 1. Extension scaffold

- [x] 1.1 Set up Manifest V3 `manifest.json` (name, permissions, `host_permissions` for the review platform, `api.github.com`, and `openrouter.ai`, content script registration, background service worker, options page)
- [x] 1.2 Set up build/dev tooling appropriate for the project (bundler if needed, or plain JS files if not)

## 2. Submission extraction (content script)

- [x] 2.1 Confirm on the live review page the exact label text and structure for: `PROJECT:`, `SUBMITTER:`, `AI DECLARATION:`, `Original Time:`, devlog entries/dates, platform badges, and the git-activity/commit-window section (including the exact empty-state phrase, e.g. "no commits in window")
- [x] 2.2 Implement label-anchored text-walking utility (e.g. TreeWalker over text nodes) that finds a label and returns its associated value, without CSS selectors or XPath
- [x] 2.3 Implement extraction of project/submitter/AI declaration/original time fields, each degrading to "missing" independently if not found
- [x] 2.4 Implement devlog entry extraction (date + body text, preserving order for multiple entries)
- [x] 2.5 Implement platform badge extraction (list of badge strings, empty list if none)
- [x] 2.6 Implement commit-window verdict extraction ("no commits matched" vs "commits matched" + bounding SHAs from the compare-link href, falling back to per-commit SVG `<title>` tooltip parsing)
- [x] 2.7 Implement GitHub repo URL extraction from the "Repo" link
- [x] 2.8 Implement page-level `mac-banner` extraction (summary paragraph, badges, per-flag detail text), tolerating its absence
- [x] 2.9 Implement devlog-level `mac-hint` extraction (reason text, original/suggested minutes), tolerating its absence per-devlog
- [x] 2.10 Handle and surface extraction failures per-field without aborting the whole extraction

## 3. Suggestion UI (content script)

- [x] 3.1 Inject a single "Generate Project Review" button once per page, near the devlogs list (not per devlog)
- [x] 3.2 Inject read-only suggestion box with loading, success, and error states
- [x] 3.3 Implement Copy button for the generated note text
- [x] 3.4 Wire button click to send extracted submission data to the background script and render the response

## 4. GitHub + OpenRouter integration (background script)

- [x] 4.1 Implement full commit history fetch (message/date/SHA, bounded page size) plus one aggregate diff spanning oldest-to-newest fetched commit (compare API, or single-commit diff when only one exists) — superseded the earlier per-devlog windowed-diff approach
- [x] 4.2 Implement GitHub fallback fetch of `README.md` at HEAD when no commit history is available, tolerating a not-found response
- [x] 4.3 Implement GitHub error handling distinguishing auth failure vs rate limit vs not-found, returned as distinct error types to the content script
- [x] 4.4 Implement context assembly (every devlog's text/date/claimed time/commit-window status, AI declaration, badges, `mac-banner`/`mac-hint` text when present, full commit history/aggregate diff or README) into an OpenRouter prompt
- [x] 4.5 Implement single OpenRouter chat completion call using the configured model, with the reviewer's stored API key
- [x] 4.6 Implement OpenRouter error handling (network/auth/non-success) returned distinctly from GitHub errors
- [x] 4.7 Wire message handling between content script and background script for the full generate-project-review request/response cycle
- [x] 4.8 Require the drafted note to cite devlogs by exact number and back claims with specific commit/file details, via explicit system-prompt instructions

## 5. Options page

- [x] 5.1 Build options UI for GitHub PAT, OpenRouter API key, and model string (pre-filled with a cost-optimized Haiku-class default)
- [x] 5.2 Persist values to extension local storage on save
- [x] 5.3 Implement missing-credential check before a generation request is sent, with a clear error identifying which credential is missing

## 6. Manual verification

- [ ] 6.1 Verify extraction and generation against a live multi-devlog submission with commit history (the single "Generate Project Review" panel appears once, near the devlogs list)
- [ ] 6.2 Verify the fallback README path against a repo with no fetchable commit history
- [ ] 6.3 Verify every devlog's Internal Notes textarea on the page is never modified by the extension
- [ ] 6.4 Verify GitHub auth-error, rate-limit, and OpenRouter-failure states each surface a distinct, clear error in the suggestion box
- [ ] 6.5 Verify a review page with a page-level `mac-banner` and per-devlog `mac-hint`s produces a review grounded in that reasoning alongside the commit history
- [ ] 6.6 Verify a review page with no `mac-banner` at all falls back correctly to the commit-history/README-based generation path
- [ ] 6.7 Verify the generated note cites specific devlog numbers and specific commit/file details rather than speaking generically
- [ ] 6.8 Confirm the OpenRouter model default (`anthropic/claude-haiku-4.5`) resolves successfully and update it if OpenRouter's catalog changes again
