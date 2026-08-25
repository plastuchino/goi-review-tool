## ADDED Requirements

### Requirement: Full commit history fetch
On a "Generate Project Review" request, the background script SHALL fetch the linked GitHub repository's commit history (message, date, and SHA for each commit, up to a bounded page size) from the GitHub REST API using the reviewer's stored GitHub personal access token, and SHALL fetch one aggregate diff spanning that history (via the compare API between the oldest and newest fetched commit, or a single commit's diff when there is only one commit) rather than diffs scoped to any single devlog's window.

#### Scenario: Repository has commit history
- **WHEN** the background script receives a "Generate Project Review" request for a submission with a resolvable GitHub repo URL and at least one commit
- **THEN** it fetches the commit list and an aggregate diff spanning that history, and includes both in the context assembled for note generation

#### Scenario: Aggregate diff fetch fails but commit list succeeded
- **WHEN** the commit list fetch succeeds but the subsequent compare/diff fetch fails
- **THEN** the background script proceeds with note generation using the commit list (messages, dates, SHAs) alone, rather than failing the entire generation

### Requirement: Fallback single-file fetch
When no commit history can be fetched for the repository, the background script SHALL fetch a single file, `README.md`, from the repository's HEAD via the GitHub Contents API, instead of fetching diffs or full repository contents.

#### Scenario: No commit history available
- **WHEN** the commit list fetch returns no commits (or the repo URL cannot be resolved)
- **THEN** the background script fetches only `README.md` at HEAD and includes its content in the context assembled for note generation

#### Scenario: Fallback file missing
- **WHEN** the fallback fetch for `README.md` returns a not-found response
- **THEN** the background script proceeds with note generation using the remaining context (devlogs, badges, declared time) and records that no README was available, rather than failing the entire generation

### Requirement: OpenRouter note drafting
The background script SHALL send the assembled whole-project context (every devlog's text/date/claimed time/commit-window status, AI declaration, platform badges, the platform's own MAC-analysis text when present — page-level `mac-banner` summary/flags and/or each devlog's `mac-hint` reason — and the fetched commit history/aggregate diff or fallback README content) to the OpenRouter API in a single chat completion call, using a configurable model that defaults to a cost-optimized, Haiku-class model, and SHALL return the resulting draft text to the content script.

#### Scenario: Successful generation
- **WHEN** the background script receives a "Generate Project Review" request with a complete context payload
- **THEN** it issues one OpenRouter API call with that context and returns the model's response text to the content script

#### Scenario: OpenRouter request fails
- **WHEN** the OpenRouter API call fails (network error, auth error, or non-success response)
- **THEN** the background script returns an error to the content script identifying that note generation failed, without retrying automatically

### Requirement: Note must cite specific devlogs and specific changes
The OpenRouter prompt SHALL instruct the model to cite devlogs by their exact number (e.g. "Devlog #19190") whenever referencing something from a specific devlog, and to back any claim about what changed with a specific detail from the fetched context (a filename, function/feature name, or commit message/SHA) rather than a generic statement — and to say so plainly when the fetched context doesn't support a specific citation, rather than inventing one.

#### Scenario: Note references a devlog
- **WHEN** the drafted note discusses something from a particular devlog
- **THEN** it names that devlog's exact number rather than referring to it generically (e.g. "the devlog")

#### Scenario: Note references a code change
- **WHEN** the drafted note makes a claim about what changed in the project
- **THEN** it points to a specific supporting detail (filename, feature/function name, or commit message/SHA) drawn from the fetched commit history, diff, or README, rather than a vague generality

### Requirement: MAC-analysis as primary input when present
When the extracted context includes the platform's own `mac-banner` summary/flags or any devlog's `mac-hint` reason, the background script SHALL treat that text as useful context that still requires the model's own holistic read across all devlogs and the full commit history — not a substitute for it. Commit history/diff or fallback README content SHALL always be included alongside MAC-analysis text when present.

#### Scenario: MAC-analysis present
- **WHEN** a page-level `mac-banner` or any devlog's `mac-hint` is available
- **THEN** the OpenRouter prompt includes that reasoning as context, alongside the full commit history/diff or README content, rather than treating it as a substitute for either

#### Scenario: MAC-analysis absent
- **WHEN** neither a page-level `mac-banner` nor any devlog-level `mac-hint` is available
- **THEN** the background script generates the note from devlog text, badges, and commit history/diff or README content alone, per the fetch requirements above

### Requirement: GitHub request fails
The background script SHALL surface GitHub API failures (auth error, rate limit, not found) to the content script as a distinct error rather than proceeding with incomplete context silently.

#### Scenario: GitHub PAT invalid or expired
- **WHEN** a GitHub API request fails due to an authentication error
- **THEN** the background script returns an error to the content script indicating the GitHub token is invalid, distinct from an OpenRouter failure

#### Scenario: GitHub rate limit exceeded
- **WHEN** a GitHub API request fails due to rate limiting
- **THEN** the background script returns an error to the content script indicating the rate limit was hit
