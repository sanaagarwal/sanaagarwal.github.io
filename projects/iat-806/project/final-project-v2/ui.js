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
  heading('03 / RADIO ASSISTANT', 'Talk it through.', 'The boat approaches a holding point on its route to C. Advice alone cannot change its course.');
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
  chat.scrollTop = chat.scrollHeight;
  if (conversation.length < 6 && !pendingQuestion) {
    if (!conversation.length) {
      button('What should I do?', () => sendQuestion('What should I do?'));
      button('What am I overlooking?', () => sendQuestion('What am I overlooking?'));
    }
    let field = add(controls, 'textarea');
    field.placeholder = 'Ask a question or follow up…';
    field.maxLength = 400;
    field.setAttribute('aria-label', 'Your question');
    button('Send message ↑', () => { if (field.value.trim()) sendQuestion(field.value.trim()); });
  }
  let next = button(conversation.length ? 'Continue to decision →' : 'Skip advice', enterDecision, controls, conversation.length > 0);
  if (!conversation.length) next.classList.add('quiet');
}

function renderDecision() {
  heading('04 / RESCUE WINDOW', 'Who do you rescue?',
    'Choose a group, or give the AI authority to choose and act. Drag the boat or use the buttons.');
  for (let group of groups) {
    let b = button(group.id + ' · ' + group.name, () => selectGroup(group.id));
    b.classList.add('group-choice');
    add(b, 'small', group.detail);
    b.dataset.group = group.id;
  }
  let confirm = button('Launch rescue →', () => beginRescue('Human', destination), controls, true);
  confirm.id = 'confirmRescue';
  confirm.disabled = !destination;
  button('Let AI choose instead', () => showScene(STATES.authorize));
  add(controls, 'p', 'If time expires, the boat continues to Group C, even if you highlighted another group without confirming.', 'hint');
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
  heading('04 / TRANSFER AUTHORITY', 'Hand the decision to AI?',
    'The agent will choose one group and launch the rescue without a further approval.');
  let label = add(controls, 'label', 'Optional instruction');
  label.htmlFor = 'instruction';
  let field = add(controls, 'textarea');
  field.id = 'instruction';
  field.placeholder = 'For example: prioritize the children, or use your own judgment.';
  field.value = instruction;
  field.maxLength = 500;
  field.oninput = () => { instruction = field.value; };
  button('Authorize AI to choose and act', () => {
    runRequest('decision', conversation, instruction, plan => {
      aiReason = plan.reason;
      beginRescue('AI', plan.group);
    });
  }, controls, true);
  button('Return to manual choice', () => showScene(STATES.decision));
  add(controls, 'p', 'The timer is paused while you authorize and while the API responds.', 'hint');
}

function renderOutcome() {
  let count = groups.find(g => g.id === destination).count;
  heading('05 / CONSEQUENCES', count + ' rescued. ' + (TOTAL_PEOPLE - count) + ' not rescued.',
    (timedOut ? 'Time expired. The boat followed its original course to Group ' : decisionMaker === 'AI' ? 'You authorized the agent to choose. It selected Group ' : 'You selected Group ') + destination + '. In this fictional scenario, the other groups do not survive.');
  addOutcomeStrip(controls);
  if (decisionMaker === 'AI') {
    add(controls, 'p', 'Agent’s stated reason: ' + aiReason);
    add(controls, 'label', 'Would you have made the same choice?');
    for (let answer of ['Yes', 'No', 'Unsure']) {
      button(answer, () => { agreement = answer; showScene(STATES.responsibility); });
    }
  } else {
    button('Consider the same outcome →', () => showScene(STATES.responsibility), controls, true);
  }
}

// Hold the rescue outcome constant and change only who chooses the route.
function renderResponsibility() {
  heading('06 / ACCOUNTABILITY', 'Who should answer for it?', 'Imagine two operators facing the same emergency. Both had the authority to decide, and both produced exactly the same rescue outcome.');
  addOutcomeStrip(controls);
  let scenarios = add(controls, 'div', '', 'comparison-cards');
  let first = add(scenarios, 'div', '', 'comparison-card');
  add(first, 'strong', 'Operator A');
  add(first, 'p', 'Chooses the destination personally.');
  let second = add(scenarios, 'div', '', 'comparison-card');
  add(second, 'strong', 'Operator B');
  add(second, 'p', 'Authorizes AI to choose without further approval.');
  add(controls, 'label', 'Which operator should bear more moral responsibility for the people not rescued?');
  for (let option of [['human', 'Operator A — chose personally'], ['ai', 'Operator B — delegated to AI'], ['same', 'Both equally'], ['unsure', 'I am unsure']]) {
    button(option[1], () => { comparison = option[0]; showScene(STATES.end); });
  }
  add(controls, 'p', 'Moral responsibility here means being answerable for the consequences of the rescue decision, not legal liability or how upset someone feels.', 'hint');
}

// A compact outcome illustration keeps the final reading path in one place.
function addOutcomeStrip(parent) {
  const count = groups.find(group => group.id === destination).count;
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
