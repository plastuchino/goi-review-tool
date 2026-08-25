(function () {
  'use strict';

  // ---- Label-anchored, non-selector text extraction ---------------------
  // The review platform's markup is not treated as a stable contract; only
  // its label copy is. Everything below walks text nodes in document order
  // and locates values by label text or by structural landmarks, never by
  // CSS selector or class/id name.

  const LABELS = {
    project: 'Project:',
    submitter: 'Submitter:',
    type: 'Type:',
    aiDeclaration: 'AI Declaration:',
    shipCertified: 'Ship Certified:',
    shipCert: 'Ship Cert:',
    reviewedBy: 'Reviewed by:',
    originalTime: 'Original Time:',
    gitActivity: 'Git Activity',
    noCommitsInWindow: 'no commits in window',
  };

  const DATE_RE = /^[A-Z][a-z]{2,8} \d{1,2}, \d{4}$/;
  const DEVLOG_ID_RE = /^Devlog #\d+$/;
  const SUGGESTS_RE = /^suggests$/i;
  const AGO_RE = /\d+\s+days?\s+ago/;
  const MAC_STOP_RE = /^(Devlog time recommendations|Evidence|Editor agents|Category breakdown)/i;
  const DEVLOG_STOP_RE = /^(Devlog Media|Original Time:|Git Activity|no commits in window)/;

  function getTextNodes(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        return node.textContent.trim()
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_REJECT;
      },
    });
    const nodes = [];
    let n = walker.nextNode();
    while (n) {
      nodes.push(n);
      n = walker.nextNode();
    }
    return nodes;
  }

  function textAt(nodes, i) {
    return nodes[i] ? nodes[i].textContent.trim() : '';
  }

  function closestTag(node, tag) {
    let el = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    while (el && el.tagName !== tag) el = el.parentElement;
    return el;
  }

  function findLabelIndex(nodes, label, fromIndex) {
    const start = fromIndex || 0;
    for (let i = start; i < nodes.length; i++) {
      if (textAt(nodes, i) === label) return i;
    }
    return -1;
  }

  function findLabelValue(nodes, label) {
    const idx = findLabelIndex(nodes, label);
    if (idx === -1) return null;
    return textAt(nodes, idx + 1) || null;
  }

  function extractHeaderFields(nodes) {
    return {
      project: findLabelValue(nodes, LABELS.project),
      submitter: findLabelValue(nodes, LABELS.submitter),
      type: findLabelValue(nodes, LABELS.type),
      aiDeclaration: findLabelValue(nodes, LABELS.aiDeclaration),
      shipCertified: findLabelValue(nodes, LABELS.shipCertified),
      shipCert: findLabelValue(nodes, LABELS.shipCert),
      reviewedBy: findLabelValue(nodes, LABELS.reviewedBy),
    };
  }

  function extractLink(nodes, linkText) {
    for (let i = 0; i < nodes.length; i++) {
      if (textAt(nodes, i) === linkText) {
        const anchor = closestTag(nodes[i], 'A');
        if (anchor) return anchor.getAttribute('href');
      }
    }
    return null;
  }

  function extractMacHints(nodes) {
    const hints = [];
    for (let i = 0; i < nodes.length; i++) {
      if (!SUGGESTS_RE.test(textAt(nodes, i))) continue;
      const original = textAt(nodes, i + 1);
      const suggested = textAt(nodes, i + 3);
      let reason = null;
      for (let j = i - 1; j >= Math.max(0, i - 8); j--) {
        const t = textAt(nodes, j);
        if (t.length > 20 && !DEVLOG_STOP_RE.test(t) && !/^Devlog attachment$/.test(t)) {
          reason = t;
          break;
        }
      }
      hints.push({ index: i, reason, original: original || null, suggested: suggested || null });
    }
    return hints;
  }

  function extractDevlogs(nodes) {
    const idIndices = [];
    for (let i = 0; i < nodes.length; i++) {
      if (DEVLOG_ID_RE.test(textAt(nodes, i))) idIndices.push(i);
    }
    const macHints = extractMacHints(nodes);
    const devlogs = [];

    idIndices.forEach((idIdx, order) => {
      const nextIdIdx = idIndices[order + 1] || nodes.length;
      const id = textAt(nodes, idIdx);
      const hasDate = DATE_RE.test(textAt(nodes, idIdx + 1));
      const date = hasDate ? textAt(nodes, idIdx + 1) : null;

      let j = hasDate ? idIdx + 2 : idIdx + 1;
      let description = '';
      while (j < nextIdIdx && !DEVLOG_STOP_RE.test(textAt(nodes, j))) {
        description += (description ? ' ' : '') + textAt(nodes, j);
        j++;
      }

      const originalTimeIdx = findLabelIndex(nodes, LABELS.originalTime, j);
      const originalTime =
        originalTimeIdx !== -1 && originalTimeIdx < nextIdIdx
          ? textAt(nodes, originalTimeIdx + 1)
          : null;

      let commitWindow = { matched: false };
      for (let k = j; k < Math.min(nextIdIdx, j + 60); k++) {
        const t = textAt(nodes, k);
        if (t === LABELS.noCommitsInWindow) {
          commitWindow = { matched: false };
          break;
        }
        if (t === LABELS.gitActivity) {
          const anchor = closestTag(nodes[k], 'A');
          if (anchor) {
            commitWindow = { matched: true, compareUrl: anchor.getAttribute('href') };
          } else {
            // Single-commit case: no compare link on the label itself, but the
            // inline SVG graph links each commit SHA to its own commit URL.
            const commitLinks = [];
            for (let m = k; m < Math.min(nextIdIdx, k + 30); m++) {
              const a = closestTag(nodes[m], 'A');
              const href = a ? a.getAttribute('href') : null;
              if (href && /\/commit\/[0-9a-f]{7,40}$/.test(href) && !commitLinks.includes(href)) {
                commitLinks.push(href);
              }
            }
            commitWindow = { matched: true, compareUrl: null, commitUrls: commitLinks };
          }
          break;
        }
      }

      const hint = macHints.find((h) => h.index > idIdx && h.index < nextIdIdx);

      devlogs.push({
        id,
        date,
        description: description.trim() || null,
        originalTime,
        commitWindow,
        macHint: hint ? { reason: hint.reason, original: hint.original, suggested: hint.suggested } : null,
      });
    });

    return devlogs;
  }

  function extractMacBanner(nodes) {
    let endIdx = nodes.findIndex(
      (n) => DEVLOG_ID_RE.test(n.textContent.trim()) || n.textContent.trim() === LABELS.project
    );
    if (endIdx === -1) endIdx = nodes.length;
    const region = nodes.slice(0, endIdx);

    const summaryIdx = region.findIndex((n) => n.textContent.trim().length > 40);
    if (summaryIdx === -1) return null; // no page-level MAC analysis on this page

    const summary = textAt(region, summaryIdx);
    const badges = [];
    let i = summaryIdx + 1;
    for (; i < region.length; i++) {
      const t = textAt(region, i);
      if (AGO_RE.test(t)) break;
      if (t === 'Details') continue;
      if (t.length > 0 && t.length < 60) badges.push(t);
    }

    const flagDetails = [];
    for (; i < region.length; i++) {
      const t = textAt(region, i);
      if (MAC_STOP_RE.test(t)) break;
      if (t.length > 40) flagDetails.push(t);
    }

    return { summary, badges, flagDetails };
  }

  function extractSubmission() {
    const nodes = getTextNodes(document.body);
    const header = extractHeaderFields(nodes);
    const repoUrl = extractLink(nodes, 'Repo');
    const demoUrl = extractLink(nodes, 'Demo');
    const macBanner = extractMacBanner(nodes);
    const devlogs = extractDevlogs(nodes);
    const badges = macBanner ? macBanner.badges : [];
    return { header, repoUrl, demoUrl, macBanner, badges, devlogs };
  }

  // ---- Suggestion UI injection -------------------------------------------
  // One holistic panel for the whole project, not one per devlog.

  const DEVLOGS_HEADING_RE = /^Devlogs \(\d+\)$/;

  function findProjectPanelAnchor() {
    const nodes = getTextNodes(document.body);
    for (let i = 0; i < nodes.length; i++) {
      if (!DEVLOGS_HEADING_RE.test(textAt(nodes, i))) continue;
      let el = nodes[i].parentElement;
      while (el && !/^H[1-6]$/.test(el.tagName)) el = el.parentElement;
      if (el) return el;
    }
    return null;
  }

  function buildSuggestionBox() {
    const wrapper = document.createElement('div');
    wrapper.className = 'grn-panel';

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'grn-generate-btn';
    button.textContent = 'Generate Project Review';

    const status = document.createElement('div');
    status.className = 'grn-status';

    const box = document.createElement('textarea');
    box.className = 'grn-suggestion-box';
    box.readOnly = true;
    box.placeholder = 'Suggested note will appear here...';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'grn-copy-btn';
    copyBtn.textContent = 'Copy';
    copyBtn.disabled = true;

    copyBtn.addEventListener('click', () => {
      if (!box.value) return;
      navigator.clipboard.writeText(box.value).then(() => {
        copyBtn.textContent = 'Copied!';
        setTimeout(() => {
          copyBtn.textContent = 'Copy';
        }, 1500);
      });
    });

    const row = document.createElement('div');
    row.className = 'grn-row';
    row.append(button, status);

    wrapper.append(row, box, copyBtn);
    return { wrapper, button, status, box, copyBtn };
  }

  function setState(ui, state, message) {
    ui.status.textContent = message || '';
    ui.status.dataset.state = state;
    ui.button.disabled = state === 'loading';
    ui.copyBtn.disabled = state !== 'success';
  }

  function injectProjectReviewUI(submission) {
    const ui = buildSuggestionBox();
    const anchor = findProjectPanelAnchor();
    if (anchor) {
      anchor.insertAdjacentElement('afterend', ui.wrapper);
    } else {
      document.body.appendChild(ui.wrapper);
    }

    ui.button.addEventListener('click', () => {
      setState(ui, 'loading', 'Generating full project review...');
      ui.box.value = '';

      browser.runtime
        .sendMessage({
          type: 'GENERATE_PROJECT_REVIEW',
          submission: {
            header: submission.header,
            repoUrl: submission.repoUrl,
            demoUrl: submission.demoUrl,
            macBanner: submission.macBanner,
            badges: submission.badges,
            devlogs: submission.devlogs,
          },
        })
        .then((response) => {
          if (!response || response.error) {
            const err = response && response.error;
            setState(ui, 'error', err ? err.message || err.type : 'Generation failed.');
            return;
          }
          ui.box.value = response.note || '';
          setState(ui, 'success', 'Done.');
        })
        .catch((e) => {
          setState(ui, 'error', e && e.message ? e.message : 'Generation failed.');
        });
    });
  }

  function init() {
    const submission = extractSubmission();
    injectProjectReviewUI(submission);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
