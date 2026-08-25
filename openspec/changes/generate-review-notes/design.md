## Context

The review platform (internal, HQ-controlled, referred to here as "the platform") renders each submission review page with a stable set of labels (`PROJECT:`, `SUBMITTER:`, `AI DECLARATION:`, `Original Time:`, devlog entries with dates, and computed badges like `DECLARED AI UNDETECTED`, `BULK UPLOAD COMMITS`, `PHANTOM ENTITIES`) and its own verdict on whether any commits fall inside the devlog's relevant window (e.g. "no commits in window"). The reviewer's job is to write a free-text Internal Note synthesizing all of this plus an independent look at the linked GitHub repo. The DOM markup itself is not considered stable — only the platform's label text is, since the underlying markup can change as the platform evolves even though the maintainer (the user) controls it.

## Goals / Non-Goals

**Goals:**
- Extract submission context from the review page without depending on CSS selectors or XPath, across all devlogs on the page, not just one.
- Produce one holistic, whole-project review — reading the full commit history alongside every devlog, not a single devlog's window in isolation.
- Produce a draft note via one OpenRouter call using a cost-optimized model, presented for the reviewer to copy/paste — never auto-submitted.
- Keep secrets (GitHub PAT, OpenRouter key) local to the reviewer's browser.

**Non-Goals:**
- No independent "AI-generated code" heuristic/scoring system — the LLM call is the entire analysis, informed only by what the platform already flags plus the fetched commit history/file.
- No writing into the platform's own form fields or any other DOM mutation beyond the extension's own injected UI.
- No cloning the repository or fetching full file contents beyond the README fallback — commit history and diffs come from the GitHub API only.
- No resilience to platform label-copy changes beyond human maintenance (if the platform's labels change, extraction breaks and needs a manual update — this is accepted, not engineered around).
- No multi-provider LLM abstraction — OpenRouter only.

## Decisions

**Label-anchored text extraction, not selectors/XPath.** The user explicitly ruled out CSS selectors and XPath even though the DOM is currently stable, since markup is not a contract the platform makes even if copy effectively is. Implementation: content script walks visible text nodes (e.g. `document.body.innerText` segmentation, or a TreeWalker over text nodes) looking for exact/known label strings, and takes the text/structure that follows until the next known label or end of block. Trade-off: this is more brittle to *copy* changes than selectors are to *markup* changes, but copy changes are rarer and more visible (a reviewer would immediately notice broken extraction) than silent markup drift.

**Superseded: per-devlog commit-window scoping.** The original design fetched diffs only for the commits the platform matched to a single devlog's window, one "Generate Notes" click per devlog. The user redirected this: reviewers want one holistic project review that reads every devlog together with the *entire* commit history, not a devlog-by-devlog view. The extension still extracts each devlog's own commit-window verdict (`matched` / `no commits matched`) and surfaces it as a per-devlog signal in the prompt — e.g. a devlog with "no commits matched" can indicate a bulk-upload dump — but it no longer scopes the GitHub fetch to that window. See "Full commit history over windowed diffs" below.

**Full commit history over windowed diffs; README fallback when no commits exist.** The background script fetches the repo's full commit list (message, date, SHA — up to a bounded page size) plus one aggregate diff spanning the oldest to newest fetched commit (via the GitHub compare API, or a single commit's diff when there's only one), rather than diffs scoped to any one devlog's window. This is deliberately still cheap relative to cloning or fetching every file: one commit-list call and one compare/diff call per "Generate Project Review" click, with the diff capped for prompt size. When the repo has no fetchable commit history, the extension falls back to `README.md` at HEAD (via GitHub Contents API) as a lightweight sanity check of the devlogs against the stated project description — not a code-quality read.

**OpenRouter, Haiku-class model, single call.** Cost matters more than sophistication per the user's explicit preference. One call per "Generate Project Review" click, assembling: every devlog's text/claimed time/commit-window status, AI declaration, existing platform badges, the platform's own MAC analysis when present, and either the full commit history + aggregate diff or the fallback README content. The model string is a configurable default in the options page (not hardcoded), so it can be swapped without a code change if costs or quality need adjusting later. The system prompt explicitly requires the model to cite devlogs by their exact number and to point to a specific file/commit/detail backing any claim, rather than speaking in generalities.

**Extract and prioritize the platform's own MAC analysis (`mac-banner`/`mac-hint`) when present.** Live review pages show the platform already runs its own AI/fraud-style analysis (`Certification::MACAnalysis`), rendered as a `mac-banner` at the top of the page (a written paragraph verdict, badges, a per-flag breakdown, and a "Devlog time recommendations" table with a justification per devlog) and, inline on each devlog itself, a `mac-hint` block (`mac-hint__reason` + suggested-minutes headline). This is functionally close to what the extension is drafting, so the content script SHALL extract this when present and the background script SHALL treat it as primary input to the LLM call — synthesizing/paraphrasing the platform's own reasoning into the pasteable note rather than re-deriving an independent verdict from diffs alone. However, not every submission has this analysis (observed: some review pages render no `mac-banner` at all, and some devlogs within an analyzed page have no `mac-hint`, e.g. a `no commits in window` devlog with nothing else to say). Extraction and prompt assembly must treat `mac-banner`/`mac-hint` as optional, falling back to the diffs/README-based generation path (per the requirements below) whenever it is absent, rather than assuming its presence.

**Per-devlog commit-window extraction is retained as a context signal, not a fetch scope.** When commits are matched to a devlog's window, the git-activity section wraps a link to a GitHub compare URL (`.../compare/{sha1}...{sha2}`) or, for a single commit, links the commit SHA directly. The content script still extracts this (compare-link href, or per-commit URLs as a fallback) and reports each devlog as "commits matched" / "no commits matched" in the prompt — but per the decision above, the background script no longer fetches a diff scoped to this window; it fetches the full repo history instead.

**Copy-paste box, not DOM write-back.** Originally considered writing the generated text directly into the platform's Internal Notes textarea, which would have required detecting and working around React's controlled-input value-setting behavior (native setter + dispatched `input` event). The user opted instead for a read-only suggestion box with a Copy button, which sidesteps that entirely — the extension never touches the platform's own form state.

**Three-piece extension structure (content script / background / options).** Standard WebExtension separation: content script has DOM access but not cross-origin fetch; background/service-worker script holds `host_permissions` for github.com and openrouter.ai and does the network calls; options page is the only place secrets are entered and stored (`storage.local`).

## Risks / Trade-offs

- [Platform changes its label copy] → Extraction silently breaks or extracts wrong data. Mitigation: none automated by design (explicit non-goal); reviewer will notice a garbled/empty suggestion box quickly since it's rendered directly on the page they're already reading.
- [Platform's "commits matched to devlog" state isn't cleanly readable as text, e.g. it's implied only by an empty git-activity section] → Extraction of the verdict itself may need its own fuzzy detection (e.g. "GIT ACTIVITY" section is empty or contains literal text "no commits in window"). Needs confirming against the real page during implementation; may require a small enumerated set of "known empty-state phrases."
- [GitHub PAT stored in extension local storage] → Any local compromise of the browser profile exposes the PAT. Mitigation: accepted risk per user (PAT scoped to reviewer's own GitHub account/permissions, standard extension-storage practice); document that the PAT only needs `repo` read scope (or public-repo-only scope, if all reviewed repos are public).
- [OpenRouter/GitHub API rate limits or outages] → "Generate Notes" fails on a given click. Mitigation: surface a clear inline error in the suggestion box rather than a silent failure; no retry/queueing complexity needed given this is a manual, one-off-per-click action.
- [Devlog window detection ambiguity] → If the fallback path (no commits matched) is triggered incorrectly due to a parsing miss, the note will be based on README content when diffs were actually available, understating the analysis. Mitigation: fail loudly/visibly when the git-activity section can't be confidently classified, rather than silently guessing.

## Open Questions

- Manifest V3 service worker vs. Manifest V2 persistent background script for Firefox — MV3 is the forward-looking choice; confirm no blockers during implementation (e.g. MV3 service worker lifecycle affecting an in-flight fetch triggered by a user click, which should be short-lived enough not to matter).

## Resolved (confirmed against live DOM)

- The empty-state text for an unmatched devlog window is exactly the literal string `no commits in window`, rendered as plain SVG `<text>` — matches the original assumption.
- Not every review page renders a `mac-banner`, and not every devlog within an analyzed page has a `mac-hint` — extraction and the note-generation prompt must treat both as optional (see the MAC-analysis decision above).
