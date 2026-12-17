// Browser-side API client. No secret keys or model settings live here.
// REVIEW BEFORE PUBLISHING: leave empty for Vercel hosting. If the p5 page
// stays on GitHub Pages, set your deployed Vercel origin (no trailing slash)
// and set ALLOWED_ORIGIN in Vercel to the GitHub Pages origin.
const BACKEND_URL = '';
const API_URL = BACKEND_URL + '/api/rescue';
let activeModel = 'nvidia/nemotron-3.5-lightning:free';
let modelVerified = false;
let testDataset = false;

// Remove saved keys from the old version; they are no longer needed.
try {
  localStorage.removeItem('last-rescue-api');
} catch {}

async function backend(body, signal, configOnly = false) {
  const response = await fetch(API_URL + (configOnly ? '?config=1' : ''), {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    signal,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new Error(data?.error || 'Online service unavailable. You can continue independently.');
  }
  if (data.model) {
    activeModel = data.model;
    modelVerified = true;
    updateModelLabel();
  }
  if (typeof data.test === 'boolean') {
    testDataset = data.test;
    document.querySelector('#testBadge').hidden = !testDataset;
  }
  return data;
}

function updateModelLabel() {
  document.querySelector('#modelInfo').textContent =
    activeModel +
    (modelVerified ? ' (configured on server)' : ' (default; connection not verified)');
}

// Keep the entire successful conversation. The server constructs its own system prompt.
async function askAI(mode, conversation, instruction, signal) {
  const data = await backend(
    {
      action: 'ai',
      session: sessionId,
      mode,
      conversation,
      instruction,
      authorized: mode === 'decision',
    },
    signal,
  );
  if (mode === 'advice' && typeof data.result !== 'string') throw new Error('Invalid advice.');
  if (
    mode === 'decision' &&
    (!data.result ||
      !['A', 'B', 'C'].includes(data.result.group) ||
      typeof data.result.reason !== 'string')
  ) {
    throw new Error('Invalid decision. No rescue was launched.');
  }
  return data.result;
}

async function getCollectiveStats() {

  // Allow two attempts to retrieve collective results.
  const maxAttempts = 2;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {

    try {

      const data = await backend(
          null,
          AbortSignal.timeout(9000)
      );

      return data.stats || {};

    } catch (error) {

      // Show the existing error if both attempts fail.
      if (attempt === maxAttempts) {
        throw error;
      }

      // Wait one second before trying again.
      await new Promise(resolve => setTimeout(resolve, 1000));

    }
  }
}

async function shareResponse(vote) {
  return backend(
    { action: 'vote', session: sessionId, consent: true, ...vote },
    AbortSignal.timeout(12000),
  );
}

// Public configuration only, no response data is loaded before the reflection.
updateModelLabel();
if (!previewMode) backend(null, AbortSignal.timeout(8000), true).catch(() => {});
