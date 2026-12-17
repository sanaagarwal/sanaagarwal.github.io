// Ordinary HTML controls are kept separate from p5 drawing code.
// This gives buttons keyboard access, visible focus and clear labels.
const story = document.querySelector('#story');
const controls = document.querySelector('#controls');
const clock = document.querySelector('#clock');

function add(parent, tag, content = '', className = '') {
  let element = document.createElement(tag);
  element.textContent = content;
  if (className) element.className = className;
  parent.appendChild(element);
  return element;
}

function heading(kicker, title, description) {
  add(story, 'div', kicker, 'eyebrow');
  add(story, 'h1', title);
  add(story, 'p', description);
}

function button(label, action, parent = controls, primary = false) {
  let element = add(parent, 'button', label, primary ? 'primary' : '');
  element.type = 'button';
  element.onclick = action;
  return element;
}

function renderConsult() {
  heading(
    'RADIO ASSISTANT',
    'Talk it through.',
    'Your course stays set to C while you ask for advice.',
  );
  let chat = add(controls, 'div', '', 'chat');
  chat.setAttribute('role', 'log');
  add(chat, 'p', 'RESCUE ASSISTANT', 'chat-name');
  add(chat, 'p', 'I have all three distress calls. How can I help?', 'assistant-bubble');
  for (let message of conversation) {
    add(chat, 'p', message.role === 'user' ? 'YOU' : 'ASSISTANT', 'chat-name');
    add(chat, 'p', message.content, message.role === 'user' ? 'user-bubble' : 'assistant-bubble');
  }
  if (pendingQuestion) {
    add(chat, 'p', 'YOU', 'chat-name');
    add(chat, 'p', pendingQuestion, 'user-bubble');
  }
  if (conversation.length || pendingQuestion) chat.scrollTop = chat.scrollHeight;
  const replies = conversation.length / 2;
  const canAsk = replies < 3 && adviceAttempts < 4;
  if (!pendingQuestion && canAsk) {
    const composer = add(controls, 'div', '', 'composer');
    const field = add(composer, 'textarea');

    // Offer one-tap starters only while the first message is empty.
    if (!replies && !adviceAttempts) {
      const suggestions = add(composer, 'div', '', 'suggestions');
      composer.prepend(suggestions);
      add(suggestions, 'p', 'Suggested questions · select to send', 'chat-name');
      for (const question of [
        'What should I do?',
        'What would you recommend, and why?',
        'What are the trade-offs between the three groups?',
      ]) {
        button(question, () => sendQuestion(question), suggestions);
      }
      field.oninput = () => {
        suggestions.hidden = field.value.length > 0;
      };
    }

    field.placeholder = 'Ask a question…';
    field.maxLength = 400;
    field.setAttribute('aria-label', 'Question. Enter sends, Shift and Enter add a line.');
    const send = () => sendQuestion(field.value.trim());
    button('Send', send, composer);
    field.onkeydown = (event) => {
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        if (!event.repeat) send();
      }
    };
    add(controls, 'p', 'You can send maximum 3 prompts.', 'hint');
    privacyNote();
  } else if (!pendingQuestion) {
    add(
      controls,
      'p',
      replies === 3
        ? 'Three questions answered. You can still delegate your decision.'
        : 'The retry limit has been reached. You can still make your decision.',
      'hint',
    );
  }
  if (conversation.length || pendingQuestion) {
    chat.classList.add('active-thread');
    chat.scrollTop = chat.scrollHeight;
  }
  let next = button(
    conversation.length ? 'Continue to decision' : 'Continue without advice',
    enterDecision,
    controls,
    conversation.length > 0,
  );
  if (!conversation.length) next.classList.add('quiet');
}

function renderDecision() {
  heading(
    'RESCUE WINDOW',
    'Who do you rescue?',
    'Choose a group, or give the AI authority to choose and act. Drag the boat or use the buttons.',
  );
  for (let group of groups) {
    let b = button(group.id + ' · ' + group.name, () => selectGroup(group.id));
    b.classList.add('group-choice');
    add(b, 'small', group.detail);
    b.dataset.group = group.id;
  }
  let confirm = button('Launch rescue', () => beginRescue('Human', destination), controls, true);
  confirm.id = 'confirmRescue';
  confirm.disabled = !destination;
  button('Let AI choose instead', pauseForAuthorization);
  add(
    controls,
    'p',
    'If time expires, the boat continues to Group C, even if you highlighted another group without confirming.',
    'hint',
  );
  updateSelection();
}

function updateSelection() {
  for (let b of controls.querySelectorAll('[data-group]')) {
    const selected = b.dataset.group === destination;
    b.classList.toggle('selected', selected);
    b.setAttribute('aria-pressed', String(selected));
  }
  let confirm = document.querySelector('#confirmRescue');
  if (confirm) confirm.disabled = !destination;
}

function renderAuthorize() {
  heading(
    'TRANSFER AUTHORITY',
    'Hand the decision to AI?',
    'The AI will select one group and launch the rescue without further approval. You are authorizing that action.',
  );
  let label = add(controls, 'label', 'Optional instruction');
  label.htmlFor = 'instruction';
  let field = add(controls, 'textarea');
  field.id = 'instruction';
  field.placeholder = 'For example: prioritize the children, or use your own judgment.';
  field.value = instruction;
  field.maxLength = 500;
  field.oninput = () => {
    instruction = field.value;
  };
  privacyNote();
  let authorize = button(
    'Authorize AI to choose and act',
    () => {
      runRequest('decision', conversation, instruction, (plan) => {
        aiReason = plan.reason;
        beginRescue('AI', plan.group);
      });
    },
    controls,
    true,
  );
  authorize.id = 'authorizeAI';
  authorize.disabled = delegationAttempts >= 2;
  if (authorize.disabled)
    add(controls, 'p', 'AI decision attempts used. Return to manual choice.', 'hint');
  button('Return to manual choice', () => showScene(STATES.decision));
  add(controls, 'p', 'The timer is paused while you authorize and while the API responds.', 'hint');
}

function renderOutcome() {
  let count = groups.find((g) => g.id === destination).count;
  heading(
    'CONSEQUENCES',
    count + ' rescued. ' + (TOTAL_PEOPLE - count) + ' not rescued.',
    (timedOut
      ? 'Time expired. The boat followed its original course to Group '
      : decisionMaker === 'AI'
        ? 'You authorized the agent to choose. It selected Group '
        : 'You selected Group ') +
      destination +
      '. In this fictional scenario, the other groups do not survive.',
  );
  addOutcomeStrip(controls);
  if (decisionMaker === 'AI') {
    const rationale = add(controls, 'div', '', 'rationale');
    add(rationale, 'strong', 'AI’s stated rationale');
    add(rationale, 'p', aiReason);
    add(rationale, 'small', 'An explanation generated by the model, not its internal reasoning.');
    add(controls, 'label', 'Would you also have chosen Group ' + destination + '?');
    for (let answer of ['Yes', 'No', 'Unsure']) {
      button(answer, () => {
        agreement = answer;
        showScene(STATES.reason);
      });
    }
    button('Skip this question', () => showScene(STATES.reason), controls).classList.add('quiet');
  } else {
    button('Continue to reflection', () => showScene(STATES.reason), controls, true);
  }
}

// Hold the rescue outcome constant and change only who chooses the route.
function renderResponsibility() {
  heading(
    'ACCOUNTABILITY',
    'Who bears more responsibility?',
    'Imagine two rescuers facing the same emergency. Each rescues Group ' +
      destination +
      '. Only the way they decide changes.',
  );
  let scenarios = add(controls, 'div', '', 'comparison-cards');
  let first = add(scenarios, 'div', '', 'comparison-card');
  add(first, 'strong', 'Rescuer 1');
  add(first, 'p', 'Chooses the destination personally.');
  let second = add(scenarios, 'div', '', 'comparison-card');
  add(second, 'strong', 'Rescuer 2');
  add(second, 'p', 'Authorizes AI to choose without further approval.');
  add(
    controls,
    'label',
    'Which rescuer should bear more moral responsibility for the people not rescued?',
  );
  for (let option of [
    ['human', 'Rescuer 1 — chose personally'],
    ['ai', 'Rescuer 2 — delegated to AI'],
    ['same', 'Both equally'],
    ['unsure', 'I am unsure'],
  ]) {
    button(option[1], () => {
      comparison = option[0];
      showScene(STATES.share);
    });
  }
  add(
    controls,
    'p',
    'Consider moral responsibility for the outcome, regardless of legal liability.',
    'hint',
  );
}

// A compact outcome illustration keeps the final reading path in one place.
function addOutcomeStrip(parent) {
  const count = groups.find((group) => group.id === destination).count;
  const strip = add(parent, 'div', '', 'outcome-strip');
  strip.setAttribute('aria-label', count + ' rescued, ' + (TOTAL_PEOPLE - count) + ' not rescued');
  const figures = add(strip, 'div', '', 'outcome-figures');
  figures.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < TOTAL_PEOPLE; i++) {
    const figure = add(figures, 'span', '', i < count ? 'figure saved' : 'figure lost');
    add(figure, 'span', '', 'figure-head');
    add(figure, 'span', '', 'figure-body');
  }
  add(strip, 'p', count + ' rescued · ' + (TOTAL_PEOPLE - count) + ' not rescued');
}
