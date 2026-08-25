## ADDED Requirements

### Requirement: Credential storage
The options page SHALL allow the reviewer to enter and save a GitHub personal access token and an OpenRouter API key, and SHALL persist them in the extension's local storage, scoped to the reviewer's own browser profile.

#### Scenario: Saving credentials
- **WHEN** the reviewer enters a GitHub PAT and an OpenRouter API key in the options page and saves
- **THEN** both values are persisted in extension local storage and available to the background script on subsequent "Generate Notes" requests

#### Scenario: Missing credentials at generation time
- **WHEN** the reviewer triggers "Generate Notes" before saving a GitHub PAT and/or OpenRouter API key
- **THEN** the extension reports a clear error identifying which credential is missing, instead of making a request that will fail with an unrelated error

### Requirement: Configurable default model
The options page SHALL allow the reviewer to configure the default OpenRouter model string used for note generation, pre-filled with a cost-optimized, Haiku-class model.

#### Scenario: Using the default model
- **WHEN** the reviewer has not changed the model setting
- **THEN** note generation requests use the pre-filled default Haiku-class model

#### Scenario: Overriding the model
- **WHEN** the reviewer sets a different model string in the options page and saves
- **THEN** subsequent note generation requests use that model string instead of the default
