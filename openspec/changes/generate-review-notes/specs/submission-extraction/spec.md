## ADDED Requirements

### Requirement: Label-anchored DOM extraction
The content script SHALL extract submission data from the review page by locating known label text (e.g. `PROJECT:`, `SUBMITTER:`, `AI DECLARATION:`, `Original Time:`) within the page's visible text and reading the content associated with each label. The extraction SHALL NOT rely on CSS selectors or XPath expressions to locate data.

#### Scenario: Extracting a labeled field
- **WHEN** the content script scans the review page and finds the text `AI DECLARATION:`
- **THEN** it captures the text immediately associated with that label (e.g. "Used ChatGPT for debugging") as the AI declaration value

#### Scenario: Label text not found
- **WHEN** a known label (e.g. `Original Time:`) is not found anywhere in the page's visible text
- **THEN** the corresponding extracted field is marked as missing/unavailable rather than causing the extraction to fail entirely for other fields

### Requirement: Devlog extraction
The content script SHALL extract each devlog entry's text content and its displayed date/timestamp from the review page.

#### Scenario: Single devlog present
- **WHEN** the review page shows one devlog entry with a date (e.g. "Jul 31, 2026") and body text (e.g. "My own personal portfolio")
- **THEN** the content script extracts that date and body text as the devlog entry

#### Scenario: Multiple devlogs present
- **WHEN** the review page shows more than one devlog entry
- **THEN** the content script extracts each entry's date and body text separately, preserving their order

### Requirement: Platform badge extraction
The content script SHALL extract the platform's pre-computed badges (e.g. `DECLARED AI UNDETECTED`, `BULK UPLOAD COMMITS`, `PHANTOM ENTITIES`) shown on the review page.

#### Scenario: Badges present
- **WHEN** the review page displays one or more badges near the top of the submission summary
- **THEN** the content script extracts the text of each badge as a list

#### Scenario: No badges present
- **WHEN** the review page displays no badges for a submission
- **THEN** the content script extracts an empty badge list rather than an error

### Requirement: Commit-window verdict extraction
The content script SHALL read the platform's own determination of whether any commits fall within the devlog's relevant window (e.g. detecting the literal state "no commits in window" versus a populated git activity list), and SHALL treat this determination as authoritative. The content script SHALL NOT independently compute or infer a commit time window.

#### Scenario: Platform reports no commits in window
- **WHEN** the review page's git activity section displays the text "no commits in window"
- **THEN** the content script records the commit-window verdict as "no commits matched"

#### Scenario: Platform reports matched commits
- **WHEN** the review page's git activity section displays one or more commits, wrapped in a link to a GitHub compare URL and rendered as an inline SVG commit graph with per-commit SHA/date/author/message embedded in `<title>` tooltip text
- **THEN** the content script records the commit-window verdict as "commits matched" along with the bounding SHAs from the compare-link href (preferred) or, if no compare link is present, the individual commit SHAs parsed from the SVG `<title>` tooltips

### Requirement: Platform MAC-analysis extraction
The content script SHALL extract the platform's own MAC (AI/fraud-style) analysis when present on the review page: the top-level `mac-banner` summary paragraph, badges, and per-flag detail text, and, for each devlog, the inline `mac-hint` block (reason text and suggested-minutes headline) when that devlog has one. This analysis SHALL be treated as optional — its absence at either the page level or the individual-devlog level is a valid, expected state, not an extraction error.

#### Scenario: Page-level MAC analysis present
- **WHEN** the review page renders a `mac-banner` summary
- **THEN** the content script extracts its summary paragraph, badge list, and per-flag detail text

#### Scenario: Page-level MAC analysis absent
- **WHEN** the review page renders no `mac-banner`
- **THEN** the content script records the page-level MAC analysis as unavailable, without affecting extraction of other fields

#### Scenario: Devlog-level mac-hint present
- **WHEN** a devlog on the page has an inline `mac-hint` block
- **THEN** the content script extracts its reason text and suggested-minutes headline (original and suggested values) for that devlog

#### Scenario: Devlog-level mac-hint absent
- **WHEN** a devlog has no inline `mac-hint` block (e.g. a "no commits in window" devlog with nothing else to say)
- **THEN** the content script records that devlog's MAC hint as unavailable, without affecting extraction of other devlogs

### Requirement: Repo and demo link extraction
The content script SHALL extract the GitHub repository URL linked from the review page.

#### Scenario: Repo link present
- **WHEN** the review page includes a "Repo" link pointing to a GitHub repository
- **THEN** the content script extracts the repository URL for use in later GitHub API calls

### Requirement: Suggestion UI injection
The content script SHALL inject a single "Generate Project Review" button and a read-only suggestion box with a Copy button once per review page — near the devlogs list, covering the whole project rather than one instance per devlog. The content script SHALL NOT write generated content into the platform's own Internal Notes textarea (or any other platform form field) on any devlog.

#### Scenario: Reviewer triggers generation
- **WHEN** the reviewer clicks the injected "Generate Project Review" button
- **THEN** the extension begins generating a holistic project review and the suggestion box shows a loading/in-progress state

#### Scenario: Suggested review ready
- **WHEN** note generation completes successfully
- **THEN** the suggestion box displays the generated text as read-only content with a working Copy button, and every devlog's Internal Notes textarea on the page remains unmodified

#### Scenario: Note generation fails
- **WHEN** note generation fails (e.g. GitHub or OpenRouter request error)
- **THEN** the suggestion box displays a clear inline error message instead of silently failing or showing stale content
