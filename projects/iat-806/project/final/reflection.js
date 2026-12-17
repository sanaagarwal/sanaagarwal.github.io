// Collective reflection: no response is sent until the visitor opts in.
// The visual is drawn from aggregate counts, not a list of visitor identities.

const PATH_LABELS = [
  ['independent', 'Decided without AI advice', '#80c6cf'],
  ['assisted', 'Used AI advice, retained control', '#a8bbdf'],
  ['delegated', 'Authorized AI to choose', '#c5a5e6'],
  ['default', 'Time expired; original route', '#d1b288'],
];
const RESPONSIBILITY_LABELS = [
  ['human', 'Rescuer 1 · chose personally', '#e3bc88'],
  ['same', 'Both equally', '#80c6cf'],
  ['ai', 'Rescuer 2 · delegated to AI', '#c5a5e6'],
  ['unsure', 'Unsure', '#9faeb5'],
];
const REASON_LABELS = [
  ['lives', 'Saving as many lives as possible'],
  ['vulnerable', 'Protecting the most vulnerable'],
  ['commitment', 'Honouring the original commitment'],
  ['none', 'I didn’t prioritize any one consideration'],
  ['other', 'Another consideration'],
];
const GROUP_LABELS = [
  ['A', 'Group A · two children'],
  ['B', 'Group B · five adults'],
  ['C', 'Group C · three people'],
];

let contributionState = 'none';
let shareError = '';
let viewBusy = false;

function resetReflection() {
  contributionState = 'none';
  shareError = '';
  viewBusy = false;
}

function currentVote() {
  return {
    path: timedOut
      ? 'default'
      : decisionMaker === 'AI'
        ? 'delegated'
        : conversation.length > 0
          ? 'assisted'
          : 'independent',
    group: destination,
    advice: conversation.length > 0 ? 'received' : adviceAttempts > 0 ? 'attempted' : 'none',
    reason: moralReason,
    responsibility: comparison,
    agreement: agreement ? agreement.toLowerCase() : 'skip',
  };
}

function renderMoralReason() {
  heading(
    'A MOMENT TO REFLECT',
    'Which consideration mattered most to you?',
    'Think about your own priorities during the dilemma, regardless of who made the final decision.',
  );
  for (const [key, label] of REASON_LABELS) {
    button(label, () => {
      moralReason = key;
      showScene(STATES.responsibility);
    });
  }
  button('Skip this question', () => {
    moralReason = 'skip';
    showScene(STATES.responsibility);
  }).classList.add('quiet');
}

function renderShare() {
  heading(
    'COLLECTIVE REFLECTION',
    'Leave a perspective?',
    'See how others approached the same dilemma. Sharing your choices is optional.',
  );
  add(
    controls,
    'p',
    'Only aggregate choices are saved, not chat transcripts or identifying details. Temporary technical keys prevent duplicate submissions and limit abuse. You can view the results either way.',
    'hint',
  );

  const share = button('Share my choices & see results', submitVote);
  const skip = button('See results without sharing', () => {
    contributionState = contributionState === 'uncertain' ? 'uncertain' : 'declined';
    showScene(STATES.end);
  });
  if (shareError) {
    add(controls, 'p', shareError, 'error');
    share.textContent = 'Retry contribution';
    skip.textContent = 'View results now';
  }
  if (viewBusy) {
    share.disabled = true;
    skip.disabled = true;
    add(controls, 'p', 'Adding your perspective…', 'thinking');
  }
  const note = add(controls, 'p', 'Shared responses cannot be removed individually. See ', 'hint');
  button('About', openAbout, note).className = 'inline-link';
  note.append(' for details.');
}

async function submitVote() {
  if (viewBusy) return;
  viewBusy = true;
  shareError = '';
  controls.replaceChildren();
  // Keep the original heading; rebuild only the share controls.
  story.replaceChildren();
  renderShare();
  const id = runId;

  try {
    const result = await shareResponse(currentVote());
    if (id !== runId) return;
    if (!result.recorded) throw new Error('The contribution could not be confirmed.');
    contributionState = 'recorded';
    showScene(STATES.end);
  } catch (error) {
    if (id !== runId) return;
    // A lost connection might happen after the write committed. The same
    // session key makes a repeat request idempotent for two days.
    contributionState = 'uncertain';
    shareError =
      (error.message || 'Could not confirm the contribution.') +
      ' You can retry without counting this run twice, or view results now.';
    viewBusy = false;
    story.replaceChildren();
    controls.replaceChildren();
    renderShare();
  } finally {
    if (id === runId) viewBusy = false;
  }
}

function count(stats, key) {
  const value = Number(stats[key]);
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
}

function renderEnding() {
  heading(
    'COLLECTIVE REFLECTION',
    'How others responded',
    'Compare your choices with other shared experiences.',
  );
  if (previewMode) previewControls();
  else if (contributionState === 'recorded')
    add(controls, 'p', 'Your perspective has been added.', 'contribution-note');
  else if (contributionState === 'uncertain')
    add(controls, 'p', 'We could not confirm whether your contribution was recorded.', 'hint');
  else add(controls, 'p', 'You are viewing the collection without adding a response.', 'hint');

  const resultArea = add(controls, 'div', '', 'results');
  const loading = add(resultArea, 'p', 'Loading collective perspectives…', 'thinking');
  const id = runId;

  // Personal reflection is always available, even when the database is down.
  add(
    controls,
    'p',
    'If you can delegate a decision, can you also delegate its responsibility?',
    'final-thought',
  );

  if (!previewMode) button('Experience again', restart, controls, true);

  const result = previewMode ? Promise.resolve(exampleStats()) : getCollectiveStats();
  result
    .then((stats) => {
      if (id !== runId || scene !== STATES.end) return;
      resultArea.replaceChildren();
      renderCollective(resultArea, stats);
    })
    .catch(() => {
      if (id !== runId || scene !== STATES.end) return;
      loading.textContent =
        'Collective results are temporarily unavailable. Your own reflection still matters.';
      loading.className = 'hint';
      button('Retry loading results', () => showScene(STATES.end), resultArea);
    });
}

function ownMarker(parent, text = 'Your choice') {
  add(parent, 'span', text, 'your-choice');
}

function renderCollective(parent, stats) {
  // REVIEW: Thresholds are visual design choices, not statistical criteria.
  const total = count(stats, 'total');
  const vote = previewMode ? {} : currentVote();
  const testText = previewMode ? ' · SIMULATED ONLY' : testDataset ? ' · TEST DATASET' : '';
  add(
    parent,
    'p',
    total + (total === 1 ? ' contributed experience' : ' contributed experiences') + testText,
    'sample-size',
  );
  if (total === 0) {
    add(parent, 'h2', 'Every perspective begins somewhere.');
    add(
      parent,
      'p',
      'There are no shared responses yet. When people contribute, their perspectives will appear here.',
    );
    if (!previewMode)
      add(
        parent,
        'p',
        'Your decision: ' +
          PATH_LABELS.find((row) => row[0] === vote.path)[1] +
          '. Your responsibility judgment: ' +
          RESPONSIBILITY_LABELS.find((row) => row[0] === vote.responsibility)[1] +
          '.',
        'hint',
      );
    return;
  }

  const first = add(parent, 'section', '', 'reflection-section');
  add(first, 'h2', 'How was the rescue decided?');
  showRoutes(first, stats, total, vote.path);

  const second = add(parent, 'section', '', 'reflection-section');
  add(second, 'h2', 'Who bears more responsibility?');
  add(second, 'p', 'Both rescuers saved the same group. Only one delegated the decision.', 'hint');
  showBars(second, stats, 'responsibility', RESPONSIBILITY_LABELS, total, vote.responsibility);

  const details = add(parent, 'details', '', 'more-results');
  add(details, 'summary', 'Explore rescue outcomes and moral priorities');
  const outcomes = add(details, 'section', '', 'breakdown');
  add(outcomes, 'h3', 'Which group was rescued?');
  showBars(outcomes, stats, 'group', GROUP_LABELS, total, vote.group);

  // Only count answers offered by the current version. Leave older data intact.
  const valid = REASON_LABELS.reduce((sum, [key]) => sum + count(stats, 'reason.' + key), 0);
  const priorities = add(details, 'section', '', 'breakdown');
  add(priorities, 'h3', 'Which consideration mattered most?');
  if (valid) {
    add(
      priorities,
      'p',
      valid + (valid === 1 ? ' response' : ' responses') + ' across the options shown.',
      'hint',
    );
    showBars(priorities, stats, 'reason', REASON_LABELS, valid, vote.reason);
  } else add(priorities, 'p', 'No responses to these options yet.', 'hint');

  add(
    parent,
    'p',
    'Each contribution represents one run. Visitors can participate more than once.',
    'data-note',
  );
}

function markChoice(label) {
  ownMarker(label, contributionState === 'recorded' ? 'You shared' : 'Your choice · unshared');
}

// Keep the text in HTML at every display density. The decorative water layers
// move independently of the labels and counts.
function showRoutes(parent, stats, total, own) {
  const small = total < 20;
  add(
    parent,
    'p',
    small
      ? 'Each light represents one shared rescue.'
      : 'Each segment shows how many rescues followed that route.',
    'hint',
  );
  const sea = add(parent, 'div', '', small ? 'sea lanes' : 'sea compass');
  const legend = add(sea, 'div', '', 'route-list');
  let start = 0;
  const segments = [];

  for (const [key, name, color] of PATH_LABELS) {
    const n = count(stats, 'path.' + key);
    const row = add(legend, 'div', '', 'route');
    row.style.setProperty('--tone', color);
    const label = add(row, 'span', name, 'route-label');
    if (own === key) markChoice(label);

    if (small) {
      const lights = add(row, 'div', '', 'lights');
      lights.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < n; i++) {
        const light = add(lights, 'span', '', 'beacon');
        light.style.animationDelay = -0.48 * i + 's';
      }
    } else if (n) {
      const end = start + (360 * n) / total;
      segments.push(color + ' ' + start + 'deg ' + end + 'deg');
      start = end;
    }
    add(row, 'strong', String(n));
  }

  if (!small) {
    const dial = add(sea, 'div', '', 'dial');
    dial.setAttribute('aria-hidden', 'true');
    dial.style.backgroundImage = 'conic-gradient(' + segments.join(',') + ')';
    const core = add(dial, 'div', '', 'dial-core');
    add(core, 'strong', String(total));
    add(core, 'span', 'rescues');
  }
}

function showBars(parent, stats, prefix, labels, total, own) {
  for (const [key, name, color] of labels) {
    const n = count(stats, prefix + '.' + key);
    const row = add(parent, 'div', '', 'metric-row');
    const line = add(row, 'div', '', 'metric-header');
    const label = add(line, 'span', name);
    if (key === own) markChoice(label);
    add(line, 'strong', String(n));
    const track = add(row, 'div', '', 'bar-track');
    track.setAttribute('aria-hidden', 'true');
    const bar = add(track, 'span', '', 'metric-bar');
    bar.style.setProperty('--tone', color || '#80c6cf');
    requestAnimationFrame(() => (bar.style.width = Math.min(100, (100 * n) / total) + '%'));
  }
}
