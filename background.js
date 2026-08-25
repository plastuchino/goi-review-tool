const DEFAULT_MODEL = 'anthropic/claude-haiku-4.5';
const MAX_DIFF_CHARS = 8000;
const MAX_README_CHARS = 3000;
const MAX_COMMITS = 100;

async function getSettings() {
  const stored = await browser.storage.local.get(['githubToken', 'openrouterKey', 'model']);
  return {
    githubToken: stored.githubToken || '',
    openrouterKey: stored.openrouterKey || '',
    model: stored.model || DEFAULT_MODEL,
  };
}

function parseRepoUrl(repoUrl) {
  if (!repoUrl) return null;
  const match = repoUrl.match(/github\.com\/([^/]+)\/([^/#?]+)/);
  if (!match) return null;
  return { owner: match[1], repo: match[2].replace(/\.git$/, '') };
}

async function githubRequest(path, token) {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      ...(token ? { Authorization: `token ${token}` } : {}),
    },
  });
  if (res.status === 401 || res.status === 403) {
    const remaining = res.headers.get('x-ratelimit-remaining');
    if (remaining === '0') {
      throw { type: 'github_rate_limit', message: 'GitHub API rate limit exceeded.' };
    }
    throw { type: 'github_auth_error', message: 'GitHub token is invalid or lacks access.' };
  }
  if (res.status === 404) {
    throw { type: 'github_not_found', message: 'GitHub resource not found.' };
  }
  if (!res.ok) {
    throw { type: 'github_error', message: `GitHub request failed (${res.status}).` };
  }
  return res.json();
}

function patchesToText(files) {
  return (files || [])
    .filter((f) => f.patch)
    .map((f) => `--- ${f.filename} ---\n${f.patch}`)
    .join('\n\n');
}

async function fetchCommitList(repoUrl, token) {
  const parsed = parseRepoUrl(repoUrl);
  if (!parsed) return null;
  const commits = await githubRequest(
    `/repos/${parsed.owner}/${parsed.repo}/commits?per_page=${MAX_COMMITS}`,
    token
  );
  return {
    owner: parsed.owner,
    repo: parsed.repo,
    commits: commits.map((c) => ({
      sha: c.sha,
      shortSha: c.sha.slice(0, 7),
      date: c.commit && c.commit.author ? c.commit.author.date : null,
      message: c.commit && c.commit.message ? c.commit.message.split('\n')[0].trim() : '',
    })),
  };
}

async function fetchAggregateDiff(owner, repo, commits, token) {
  if (!commits.length) return null;
  // GitHub's commit list comes back newest-first.
  const newest = commits[0].sha;
  const oldest = commits[commits.length - 1].sha;

  if (commits.length === 1) {
    const data = await githubRequest(`/repos/${owner}/${repo}/commits/${newest}`, token);
    return patchesToText(data.files).slice(0, MAX_DIFF_CHARS);
  }

  const data = await githubRequest(`/repos/${owner}/${repo}/compare/${oldest}...${newest}`, token);
  return patchesToText(data.files).slice(0, MAX_DIFF_CHARS);
}

async function fetchReadme(repoUrl, token) {
  const parsed = parseRepoUrl(repoUrl);
  if (!parsed) return null;
  try {
    const data = await githubRequest(`/repos/${parsed.owner}/${parsed.repo}/readme`, token);
    const decoded = atob((data.content || '').replace(/\n/g, ''));
    return decoded.slice(0, MAX_README_CHARS);
  } catch (e) {
    if (e && e.type === 'github_not_found') return null;
    throw e;
  }
}

async function gatherFullRepoContext(repoUrl, token) {
  const listResult = await fetchCommitList(repoUrl, token);
  if (!listResult || !listResult.commits.length) {
    const readme = await fetchReadme(repoUrl, token);
    return { commits: [], diff: null, readme };
  }

  let diff = null;
  try {
    diff = await fetchAggregateDiff(listResult.owner, listResult.repo, listResult.commits, token);
  } catch (e) {
    diff = null; // best-effort; the commit list alone is still useful context
  }

  return { commits: listResult.commits, diff, readme: null };
}

function buildProjectPrompt(submission, repoContext) {
  const header = submission.header || {};
  const macBanner = submission.macBanner;

  const lines = [];
  lines.push(`Project: ${header.project || 'unknown'}`);
  lines.push(`Submitter: ${header.submitter || 'unknown'}`);
  lines.push(`AI declaration: ${header.aiDeclaration || 'none declared'}`);
  if (submission.badges && submission.badges.length) {
    lines.push(`Platform flags: ${submission.badges.join(', ')}`);
  }

  if (macBanner && macBanner.summary) {
    lines.push('');
    lines.push(
      "The platform has already produced its own analysis for this submission. Treat it as useful context, not a substitute for your own read of the devlogs and commits."
    );
    lines.push(`Platform summary: ${macBanner.summary}`);
    if (macBanner.flagDetails && macBanner.flagDetails.length) {
      lines.push(`Platform flag details: ${macBanner.flagDetails.join(' | ')}`);
    }
  }

  const devlogs = submission.devlogs || [];
  lines.push('');
  lines.push(`Devlogs (${devlogs.length}), oldest first:`);
  devlogs.forEach((d) => {
    const windowStatus = d.commitWindow && d.commitWindow.matched ? 'commits matched' : 'no commits matched';
    lines.push(
      `- ${d.id || 'Devlog #?'} (${d.date || 'unknown date'}, claimed ${d.originalTime || 'unknown time'}, ${windowStatus}): ${
        d.description || '(no description)'
      }`
    );
    if (d.macHint && d.macHint.reason) {
      lines.push(`  platform reasoning for this devlog: ${d.macHint.reason}`);
    }
  });

  lines.push('');
  if (repoContext.commits && repoContext.commits.length) {
    lines.push(`Full commit history (${repoContext.commits.length} commits, newest first):`);
    repoContext.commits.forEach((c) => {
      lines.push(`- ${c.shortSha} ${c.date || ''}: ${c.message || '(no message)'}`);
    });
    if (repoContext.diff) {
      lines.push('');
      lines.push('Aggregate diff across the full commit history (may be truncated for length):');
      lines.push(repoContext.diff);
    }
  } else if (repoContext.readme) {
    lines.push(
      'No commit history could be fetched for this repo. README content for a sanity check against the devlogs:'
    );
    lines.push(repoContext.readme);
  } else {
    lines.push('No commit history or README could be fetched for this repo.');
  }

  const systemPrompt =
    'You are a Hack Club YSWS reviewer jotting a quick internal note for other reviewers, in your own voice. ' +
    'The reader already has the AI declaration, the platform badges/flags, and any MAC-analysis summary open in ' +
    'front of them on the same page, they do not need you to repeat those. This note is about how you got to ' +
    'your verdict, not a recap of what the tools already say. Look across every devlog and the commit history ' +
    'to form your own read, but write it like you are dashing it off between reviews, not writing a report.\n\n' +
    'REQUIRED format and voice rules:\n' +
    '- Maximum 4 sentences. Short ones. If a sentence is more than ~12 words, cut it or split it.\n' +
    '- Be lazy about it. Drop words you do not need. Use contractions and abbreviations naturally (w/, b/c, ' +
    "prob, def, tbh, idk) where they fit, don't force one into every sentence.\n" +
    '- Zero em dashes. Use a period or comma instead.\n' +
    "- Vary sentence length: don't make them all the same size.\n" +
    '- No formal transitions ("furthermore," "in conclusion," "additionally," "overall," "testament to") and no ' +
    'AI-filler buzzwords ("dive into," "showcase," "leverage," "seamless," "robust").\n' +
    '- First person, casual, no headers or bullets in the output itself, a little rough is fine.\n\n' +
    'REQUIRED content rules:\n' +
    '- Do not restate or summarize the AI declaration, badges, or MAC-analysis text, the reader can already see ' +
    'them. If they matter to your verdict, say so in a few words (e.g. "declared ai checks out" or "heartbeats ' +
    "don't match the declaration\") instead of quoting or explaining them.\n" +
    '- Cite devlogs by exact number only (e.g. "Devlog #19190"), never "the devlog." The number is the citation, ' +
    "don't restate that devlog's title or description.\n" +
    '- Mention code changes in a couple plain words (a feature, a file, roughly what a commit did), not a quoted ' +
    'commit message or a diff rundown. Pick the one or two things that actually matter.\n' +
    "- If you don't have anything specific enough to point to, say so in a few words and move on.\n\n" +
    'Example of the target voice (for tone only, not content to copy):\n' +
    '"Beginner, but consistent all year, 90 ctr. Feels like they designed the game themselves, not just the pen ' +
    'and paper version. Devlog #19190 mentions their inspiration, nice personal touch. Multiplier\'s low though, ' +
    'not sure why."';

  return { systemPrompt, userPrompt: lines.join('\n') };
}

async function callOpenRouter(systemPrompt, userPrompt, model, apiKey) {
  let res;
  try {
    res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
  } catch (e) {
    throw { type: 'openrouter_network_error', message: 'Could not reach OpenRouter.' };
  }

  if (!res.ok) {
    throw { type: 'openrouter_error', message: `OpenRouter request failed (${res.status}).` };
  }

  const data = await res.json();
  const content =
    data && data.choices && data.choices[0] && data.choices[0].message
      ? data.choices[0].message.content
      : null;
  if (!content) {
    throw { type: 'openrouter_error', message: 'OpenRouter returned no content.' };
  }
  return content;
}

async function handleGenerateProjectReview(message) {
  const settings = await getSettings();

  if (!settings.githubToken) {
    return { error: { type: 'missing_credentials', message: 'GitHub personal access token is not set.' } };
  }
  if (!settings.openrouterKey) {
    return { error: { type: 'missing_credentials', message: 'OpenRouter API key is not set.' } };
  }

  const { submission } = message;

  let repoContext;
  try {
    repoContext = await gatherFullRepoContext(submission.repoUrl, settings.githubToken);
  } catch (e) {
    return { error: e && e.type ? e : { type: 'github_error', message: String(e) } };
  }

  const { systemPrompt, userPrompt } = buildProjectPrompt(submission, repoContext);

  try {
    const note = await callOpenRouter(systemPrompt, userPrompt, settings.model, settings.openrouterKey);
    return { note };
  } catch (e) {
    return { error: e && e.type ? e : { type: 'openrouter_error', message: String(e) } };
  }
}

browser.runtime.onMessage.addListener((message) => {
  if (message && message.type === 'GENERATE_PROJECT_REVIEW') {
    return handleGenerateProjectReview(message);
  }
  return undefined;
});
