const DEFAULT_MODEL = 'anthropic/claude-haiku-4.5';

const githubTokenInput = document.getElementById('githubToken');
const openrouterKeyInput = document.getElementById('openrouterKey');
const modelInput = document.getElementById('model');
const saveButton = document.getElementById('save');
const status = document.getElementById('status');

async function load() {
  const stored = await browser.storage.local.get(['githubToken', 'openrouterKey', 'model']);
  githubTokenInput.value = stored.githubToken || '';
  openrouterKeyInput.value = stored.openrouterKey || '';
  modelInput.value = stored.model || DEFAULT_MODEL;
}

async function save() {
  await browser.storage.local.set({
    githubToken: githubTokenInput.value.trim(),
    openrouterKey: openrouterKeyInput.value.trim(),
    model: modelInput.value.trim() || DEFAULT_MODEL,
  });
  status.textContent = 'Saved.';
  setTimeout(() => {
    status.textContent = '';
  }, 1500);
}

saveButton.addEventListener('click', save);
load();
