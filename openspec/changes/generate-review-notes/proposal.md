## Why

Reviewers on the internal YSWS review platform manually write an "Internal Notes" summary for each submission by cross-referencing the devlogs, the platform's own AI/bulk-upload flags, and the linked GitHub repo's commit history. This is repetitive, error-prone under time pressure, and the GitHub cross-check (does the devlog story match what actually happened in the repo, across the whole project rather than just one devlog in isolation) is easy to skip. A reviewer-side browser extension can assemble this cross-check and draft a holistic project-level note for the reviewer to read, adjust, and paste in themselves.

## What Changes

- New Firefox extension with three pieces: a content script, a background script, and an options page.
- Content script injects a single "Generate Project Review" button and a read-only, copyable suggestion box once per review page (near the devlogs list), not one per devlog. It extracts submission data (project/submitter, AI declaration, every devlog's text/timestamps/claimed time, existing platform badges, and the platform's own per-devlog commit-window verdict and MAC-hint reasoning) using label-anchored text parsing — no CSS selectors or XPath, since only the platform's label copy is treated as a stable contract.
- Background script fetches the full commit history for the linked GitHub repo (using a reviewer-supplied PAT) — every commit's message/date, plus an aggregate diff spanning the whole history (capped for prompt size) — rather than diffs scoped to a single devlog's window. If no commits can be fetched, it falls back to README.md content. It sends the assembled whole-project context (all devlogs + platform's own MAC analysis when present + full commit history) to OpenRouter (a cost-optimized, Haiku-class model by default) in one LLM call to draft a holistic note that cites specific devlog numbers and specific commits/changes, then returns the draft to the content script.
- Options page stores the GitHub PAT, OpenRouter API key, and the default OpenRouter model string in extension-local storage.
- The extension never writes into the platform's own form fields — output is copy-paste only.

## Capabilities

### New Capabilities
- `submission-extraction`: label-anchored parsing of the review page DOM to pull submission data (project info, AI declaration, all devlog entries, platform badges, per-devlog commit-window verdict) without relying on CSS selectors or XPath.
- `note-generation`: fetching the full GitHub commit history (or fallback README), and calling OpenRouter to draft one holistic, whole-project review note — citing specific devlog numbers and specific commits/changes — from the assembled context.
- `extension-settings`: an options page for storing and managing the GitHub PAT, OpenRouter API key, and default model.

### Modified Capabilities
(none — greenfield project, no existing specs)

## Impact

- New browser extension codebase (Firefox, likely Manifest V3): content script, background/service-worker script, options page, and extension storage.
- External dependencies: GitHub REST API (commits/diffs, authenticated via reviewer PAT) and OpenRouter API (chat completion, authenticated via reviewer API key).
- No changes to the review platform itself; the extension only reads its DOM and never submits data back into it.
- Secrets (GitHub PAT, OpenRouter key) live in the browser extension's local storage, scoped to the reviewer's own browser profile.
