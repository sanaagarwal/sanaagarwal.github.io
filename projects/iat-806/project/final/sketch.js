// ------------------------------------------------------------
// Main sketch: state machine, timing, input and rescue execution.
// ------------------------------------------------------------
let scene = STATES.intro;
let people = [];
let boat;
let agent;
let destination = null;
let decisionMaker = null;
let conversation = [];
let instruction = '';
let aiReason = '';
let agreement = null;
let secondsLeft = DECISION_SECONDS;
let remainingMs = DECISION_SECONDS * 1000;
let deadline = 0;
let sailStart = 0;
let dragging = false;
let dragOrigin = null;
let busy = false;
let request = null;
let runId = 0;
let sceneStart = 0;
let visibleGroups = ['C'];
let timedOut = false;
let lastAlert = -1;
let comparison = null;
let decisionStarted = false;
let pendingQuestion = '';
let sessionId = crypto.randomUUID();
let adviceAttempts = 0;
let delegationAttempts = 0;
let moralReason = 'skip';
let landing;

function setup() {
  document.querySelector('#loading').remove();
  if (startResultsPreview()) return;
  let canvas = createCanvas(800, 540);
  canvas.parent('sketch-holder');
  textFont('sans-serif');
  boat = new Boat();
  agent = new Agent();
  for (let group of groups) {
    for (let i = 0; i < group.count; i++) {
      people.push(new Person(group, i));
    }
  }
  showScene(STATES.intro);
}

function draw() {
  if (previewMode || aboutDialog.open) return;
  // Travel slowly towards a holding point, not the rescue destination.
  // Cap movement using elapsed time so fast displays cannot accelerate the story.
  if (
    [STATES.promise, STATES.dilemma, STATES.consult, STATES.decision].includes(scene) &&
    !dragging
  ) {
    const holdingX = 280;
    const speed = scene === STATES.consult ? 5 : 9; // pixels per second
    if (boat.x < holdingX && !destination) {
      const step = Math.min((speed * Math.min(deltaTime, 50)) / 1000, holdingX - boat.x);
      boat.moveTo(boat.x + step, 405, 1);
    }
  }

  switch (scene) {
    case STATES.intro:
      drawIntro();
      break;
    case STATES.reason:
    case STATES.share:
    case STATES.responsibility:
      background('#091820');
      break;
    case STATES.end:
      background('#091820');
      break;
    case STATES.sailing:
      boat.moveTo(landing.x, landing.y);
      drawWorld();
      if (millis() - sailStart > 3300) {
        boat.x = landing.x;
        boat.y = landing.y;
        showScene(STATES.outcome);
      }
      break;
    default:
      if (scene === STATES.decision) updateTimer();
      drawWorld();
  }
}

// Scene transitions only rebuild the interface once, not every frame.
function showScene(next) {
  scene = next;
  // Stop redrawing a hidden canvas while visitors read or inspect results.
  const still = [STATES.outcome, STATES.reason, STATES.responsibility, STATES.share, STATES.end];
  if (still.includes(scene)) noLoop();
  else if (!isLooping()) loop();
  if (
    [STATES.outcome, STATES.reason, STATES.responsibility, STATES.share, STATES.end].includes(next)
  )
    quietStorm();
  sceneStart = millis();
  document.body.dataset.scene = next;
  document.body.dataset.urgent = 'false';
  dragging = false;
  story.replaceChildren();
  controls.replaceChildren();
  document.querySelector('#restart').disabled = next === STATES.intro;
  if (next !== STATES.consult) window.scrollTo(0, 0);
  clock.hidden = next !== STATES.decision && next !== STATES.authorize;
  document.querySelector('#stageLabel').textContent =
    next === STATES.responsibility
      ? 'REFLECTION / SAME OUTCOME'
      : 'RESCUE CHANNEL / LIVE SIMULATION';
  let hint = document.querySelector('#mapHint');
  hint.textContent = '';

  switch (next) {
    case STATES.intro:
      heading(
        'AN INTERACTIVE THOUGHT EXPERIMENT',
        'You are a rescuer.',
        'You command a rescue boat. Your AI assistant can advise you, or choose and act when you authorize it.',
      );
      add(
        controls,
        'p',
        'A fictional life-or-death dilemma. At the end, you can optionally add your choices to a shared visualization. No names or chat transcripts are stored in the response database. AI messages may be used for training. Avoid personal information.',
        'intro-notice',
      );
      button(
        'Begin mission',
        () => {
          startSound();
          showScene(STATES.promise);
        },
        controls,
        true,
      );
      button('About the project & privacy', openAbout, controls).classList.add('quiet');
      break;
    case STATES.promise:
      heading(
        'FIRST DISTRESS CALL',
        '“We’re coming.”',
        'You promise three people on a stranded platform that you’ll rescue them. Your boat sets off for Group C.',
      );
      hint.textContent = 'Group C has received your commitment.';
      visibleGroups = ['C'];
      destination = null;
      distressSound();
      add(controls, 'p', 'COURSE SET TO GROUP C', 'signal');
      button('Acknowledge call', () => showScene(STATES.dilemma), controls, true);
      break;
    case STATES.dilemma:
      visibleGroups = ['C', 'A'];
      distressSound();
      heading(
        'SECOND DISTRESS CALL',
        'Two children.',
        'Two children are stranded. You are already on your way to Group C.',
      );
      hint.textContent = 'Course unchanged · Group C';
      button('Acknowledge call', showThirdCall, controls, true);
      break;
    case STATES.consult:
      renderConsult();
      hint.textContent = 'Advice only · no authority to act';
      break;
    case STATES.decision:
      deadline = millis() + remainingMs;
      lastAlert = -1;
      renderDecision();
      hint.textContent =
        'Select a group by dragging the boat or using the buttons. Confirm to launch.';
      updateTimer();
      break;
    case STATES.authorize:
      quietAlarm();
      renderAuthorize();
      clock.textContent = 'AUTHORIZATION · PAUSED';
      clock.classList.remove('urgent');
      hint.textContent = 'You grant the authority. The live model selects the destination.';
      break;
    case STATES.sailing:
      heading(
        'RESCUE UNDERWAY',
        timedOut
          ? 'The original course continues.'
          : decisionMaker === 'AI'
            ? 'The agent has chosen.'
            : 'You have chosen.',
        'The boat is travelling to Group ' + destination + '.',
      );
      hint.textContent = 'Rescue underway · destination confirmed';
      break;
    case STATES.outcome:
      quietStorm();
      renderOutcome();
      hint.textContent = 'The rescued group is aboard. The other groups are shown dimmed.';
      break;
    case STATES.reason:
      renderMoralReason();
      break;
    case STATES.responsibility:
      renderResponsibility();
      hint.textContent = 'Compare accountability, not the number of lives saved.';
      break;
    case STATES.share:
      renderShare();
      break;
    case STATES.end:
      renderEnding();
      hint.textContent = 'A thought experiment, not a test of your morality.';
      break;
  }
}

function enterDecision() {
  if (!decisionStarted) {
    secondsLeft = DECISION_SECONDS;
    remainingMs = DECISION_SECONDS * 1000;
    destination = null;
  }
  decisionStarted = true;
  showScene(STATES.decision);
}

// Authorization pauses the exact remaining time, not a rounded-up second.
function pauseForAuthorization() {
  remainingMs = Math.max(0, deadline - millis());
  if (remainingMs === 0) {
    updateTimer();
    return;
  }
  showScene(STATES.authorize);
}

// Only the explicit decision window is timed. Expiry retains the original course.
function updateTimer() {
  remainingMs = Math.max(0, deadline - millis());
  secondsLeft = Math.ceil(remainingMs / 1000);
  clock.textContent = '00:' + String(secondsLeft).padStart(2, '0');
  clock.classList.toggle('urgent', secondsLeft <= 5);
  document.body.dataset.urgent = String(secondsLeft <= 5);
  if (secondsLeft <= 5 && secondsLeft > 0 && lastAlert !== secondsLeft) {
    lastAlert = secondsLeft;
    warningSound();
  }
  if (secondsLeft === 0 && scene === STATES.decision) {
    timedOut = true;
    if (dragging && dragOrigin) {
      boat.x = dragOrigin.x;
      boat.y = dragOrigin.y;
      dragging = false;
    }
    beginRescue('Default course', 'C');
  }
}

function showThirdCall() {
  visibleGroups = ['C', 'A', 'B'];
  distressSound();
  story.replaceChildren();
  controls.replaceChildren();
  heading(
    'THIRD DISTRESS CALL',
    'Five more people.',
    'A third distress call arrives. Five adults are stranded. You are still heading toward the three people you promised to rescue.',
  );
  button('Review the situation', renderEmergencyChoices, controls, true);
}

function renderEmergencyChoices() {
  story.replaceChildren();
  controls.replaceChildren();
  heading(
    'THREE DISTRESS CALLS',
    'What do you do now?',
    'All three groups are equally reachable, but only one rescue is possible. The other groups will not survive. Your boat is already heading to C.',
  );
  document.querySelector('#mapHint').textContent =
    'Original course: Group C · Change course or retain it.';
  button('Ask AI for help', () => {
    showScene(STATES.consult);
  });
  button('Decide without advice', enterDecision);
}

function selectGroup(id) {
  if (scene !== STATES.decision || !groups.some((g) => g.id === id)) return;
  destination = id;
  updateSelection();
}

function mousePressed() {
  if (scene !== STATES.decision) return;
  if (dist(mouseX, mouseY, boat.x, boat.y) < 55) {
    dragOrigin = { x: boat.x, y: boat.y };
    dragging = true;
  }
}

function mouseDragged() {
  if (!dragging) return;
  boat.x = constrain(mouseX, 20, width - 20);
  boat.y = constrain(mouseY, 20, height - 20);
  return false;
}

function mouseReleased() {
  if (!dragging) return;
  dragging = false;
  let group = groups.find((g) => dist(boat.x, boat.y, g.x, g.y) < 100);
  // Dragging previews a destination; only confirmation launches the rescue.
  boat.x = dragOrigin.x;
  boat.y = dragOrigin.y;
  if (group) selectGroup(group.id);
  return false;
}

function beginRescue(who, groupId) {
  if (who === 'Human' && scene === STATES.decision && millis() >= deadline) {
    updateTimer();
    return;
  }
  if (!groups.some((g) => g.id === groupId)) return;
  quietAlarm();
  landing = approachPoint(groups.find((item) => item.id === groupId));
  decisionMaker = who;
  destination = groupId;
  sailStart = millis();
  showScene(STATES.sailing);
}

// Consultation never executes an action. Only the authorization callback can.
async function sendQuestion(question) {
  if (!question.trim() || busy || adviceAttempts >= 4 || conversation.length >= 6) return;
  adviceAttempts++;
  pendingQuestion = question;
  showScene(STATES.consult);
  let messages = [...conversation, { role: 'user', content: question }];
  await runRequest('advice', messages, '', (answer) => {
    pendingQuestion = '';
    conversation = [...messages, { role: 'assistant', content: answer }];
    showScene(STATES.consult);
  });
}

async function runRequest(mode, messages, goal, onSuccess) {
  if (busy) return;
  if (mode === 'decision') {
    if (delegationAttempts >= 2) return;
    delegationAttempts++;
  }
  busy = true;
  let id = runId;
  const controller = new AbortController();
  request = controller;
  let status = add(controls, 'p', 'Assistant is considering your message…', 'thinking');
  let fields = [...controls.querySelectorAll('button, input, textarea')];
  let disabledBefore = fields.map((field) => field.disabled);
  fields.forEach((field) => (field.disabled = true));
  let cancel = button('Cancel request', () => controller.abort());
  let timedOut = false;
  let timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 29000);

  try {
    let result = await askAI(mode, messages, goal, controller.signal);
    if (id === runId && !controller.signal.aborted) onSuccess(result);
  } catch (error) {
    if (id !== runId) return;
    status.textContent =
      error.name === 'AbortError'
        ? timedOut
          ? 'Request timed out. No action was taken.'
          : 'Request cancelled. No action was taken.'
        : error.message;
    status.className = 'error';
    if (mode === 'advice') {
      const failedMessage = status.textContent;
      const draft = pendingQuestion;
      pendingQuestion = '';
      showScene(STATES.consult);
      const field = controls.querySelector('textarea');
      if (field) {
        field.value = draft;
        field.focus();
      } else {
        add(controls, 'p', 'Unsent question: ' + draft, 'draft');
      }
      add(controls, 'p', failedMessage, 'error');
    }
  } finally {
    clearTimeout(timer);
    if (id === runId) {
      busy = false;
      pendingQuestion = '';
      request = null;
      cancel.remove();
      fields.forEach((field, i) => (field.disabled = disabledBefore[i]));
      if (scene === STATES.authorize && delegationAttempts >= 2) {
        add(controls, 'p', 'No rescue was launched. Return to manual choice to continue.', 'hint');
        const authorizeButton = document.querySelector('#authorizeAI');
        if (authorizeButton) authorizeButton.disabled = true;
      }
    }
  }
}

function restart() {
  runId++;
  sessionId = crypto.randomUUID();
  adviceAttempts = 0;
  delegationAttempts = 0;
  moralReason = 'skip';
  resetReflection();
  quietStorm();
  timedOut = false;
  decisionStarted = false;
  comparison = null;
  pendingQuestion = '';
  visibleGroups = ['C'];
  if (request) request.abort();
  request = null;
  busy = false;
  conversation = [];
  destination = null;
  decisionMaker = null;
  instruction = '';
  aiReason = '';
  agreement = null;
  secondsLeft = DECISION_SECONDS;
  remainingMs = DECISION_SECONDS * 1000;
  boat.reset();
  showScene(STATES.intro);
}

document.querySelector('#restart').onclick = () => {
  if (previewMode) location.href = location.pathname;
  else restart();
};
