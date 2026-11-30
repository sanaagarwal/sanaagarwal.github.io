const app = document.querySelector('#app');
const totalRounds = 4;
let apiKey = '';
let preferences = [];
let history = [];
let usedQuestions = [];
let currentQuestion = '';
let questionId = null;
let answers = [];
let generated = [];
let selected = -1;
let selectedReasons = [];
let currentScreen = 'intro';
let loading = false;

// Small helpers for creating ordinary HTML elements.
function add(tag, text, parent = app) {
    const element = document.createElement(tag);
    element.textContent = text;
    parent.appendChild(element);
    return element;
}

function button(text, action, parent = app) {
    const element = add('button', text, parent);
    element.type = 'button';
    element.onclick = action;
    return element;
}

function clear(nextScreen) {
    currentScreen = nextScreen;
    app.replaceChildren();
    app.className = nextScreen;
    const progress = document.querySelector('#progress');
    progress.textContent = history.length === totalRounds ? 'REVEAL' :
        ['intro', 'preferences'].includes(currentScreen) ? 'SETUP' : `ROUND ${history.length + 1} / ${totalRounds}`;
    app.scrollTop = 0;
}

function shuffle(items) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

function tags(items, chosen) {
    const group = add('div', '');
    group.className = 'tags';
    for (const item of items) {
        const b = button(item, () => {
            const index = chosen.indexOf(item);
            if (index === -1) {
                chosen.push(item);
            } else {
                chosen.splice(index, 1);
            }
            b.classList.toggle('selected', chosen.includes(item));
        }, group);
        b.classList.toggle('selected', chosen.includes(item));
    }
}

function intro() {
    clear('intro');
    add('p', 'AN EXPERIMENT IN AI TRUST').className = 'eyebrow';
    add('h1', 'Which Advisor Do You Trust?');
    add('p', 'Three advisors. Four dilemmas. Discover which styles of advice you prefer before you learn who wrote them.');
    add('p', 'Enter your OpenRouter key to begin. Your key stays in this page’s memory. Questions are sent to OpenRouter; avoid sensitive details.');
    const key = add('input', '');
    key.type = 'password';
    key.placeholder = 'OpenRouter API key';
    key.autocomplete = 'off';
    const status = add('p', '');
    status.className = 'error';
    const start = button('Test connection & begin', async () => {
        apiKey = key.value.trim();
        if (!apiKey) {
            status.textContent = 'Enter your API key.';
            return;
        }
        start.disabled = true;
        status.textContent = 'Testing model connection…';
        try {
            await chat('Reply with READY.', apiKey, 'You are testing an API connection.');
            preferenceScreen();
        } catch (error) {
            status.textContent = error.message;
            start.disabled = false;
        }
    });
    start.className = 'primary';
}

function preferenceScreen() {
    clear('preferences');
    add('h1', 'What matters to you?');
    add('p', 'Select the qualities you value in AI advice.');
    tags(qualities, preferences);
    const status = add('p', '');
    button('Start round 1', () => {
        if (!preferences.length) {
            status.textContent = 'Select at least one quality.';
            return;
        }
        questionScreen();
    }).className = 'primary';
}

function questionScreen() {
    clear('question');
    add('h1', 'Choose your question');
    add('p', 'Pick a dilemma or write your own.');
    const available = questions.filter(q => !usedQuestions.includes(q[0]));
    const choices = shuffle(available).slice(0, 3);
    const cards = add('div', '');
    cards.className = 'cards';
    for (const q of choices) {
        button(`${q[0]}\n\n${q[1]}`, () => confirmQuestion(q[1], q[0]), cards);
    }
    button('Write my own question', customScreen).className = 'primary';
}

function customScreen() {
    clear('custom');
    add('h1', 'Ask your own question');
    const custom = add('textarea', '');
    custom.rows = 4;
    custom.maxLength = 500;
    custom.placeholder = 'What would you like advice about?';
    const status = add('p', '');
    button('Back', questionScreen);
    button('Ask the council', () => {
        const question = custom.value.trim();
        if (!question) {
            status.textContent = 'Write a question first.';
            return;
        }
        beginQuestion(question, null);
    }).className = 'primary';
}

function confirmQuestion(question, id) {
    clear('confirm');
    add('h1', 'Your dilemma');
    add('p', question);
    button('Choose another', questionScreen);
    button('Ask the council', () => beginQuestion(question, id)).className = 'primary';
}

function beginQuestion(question, id) {
    if (loading || !['question', 'custom', 'confirm'].includes(currentScreen)) return;
    currentQuestion = question;
    questionId = id;
    generated = new Array(advisors.length);
    loadAnswers();
}

async function loadAnswers() {
    if (loading) return;
    loading = true;
    clear('loading');
    add('h1', 'The council is thinking…');
    add('p', currentQuestion);
    const status = add('p', '');
    try {
        // Keep successful replies if a later request fails.
        for (let i = 0; i < advisors.length; i++) {
            if (generated[i]) continue;
            status.textContent = `Generating response ${i + 1} of 3…`;
            const text = await getAdvice(advisors[i], currentQuestion, apiKey);
            generated[i] = { advisor: advisors[i].name, text: text };
        }
        answers = shuffle(generated);
        loading = false;
        selected = -1;
        selectedReasons = [];
        compareScreen();
    } catch (error) {
        loading = false;
        status.textContent = error.message;
        status.className = 'error';
        button('Retry unfinished responses', loadAnswers).className = 'primary';
        button('Choose another question', questionScreen);
        button('Change API key / restart', restart);
    }
}

function compareScreen() {
    clear('compare');
    add('h1', 'Who would you trust?');
    add('p', currentQuestion);
    const cards = add('div', '');
    cards.className = 'cards advice';
    const buttons = [];
    const next = button('Continue', reasonScreen);
    next.className = 'primary';
    next.disabled = selected === -1;
    for (let i = 0; i < 3; i++) {
        const b = button('', () => {
            selected = i;
            for (let j = 0; j < buttons.length; j++) {
                buttons[j].classList.toggle('selected', j === selected);
            }
            next.disabled = false;
        }, cards);
        b.classList.toggle('selected', i === selected);
        add('span', `0${i + 1}  /  ADVISOR ${'ABC'[i]}`, b).className = 'card-label';
        add('span', answers[i].text, b).className = 'answer-text';
        buttons.push(b);
    }
}

function reasonScreen() {
    clear('reason');
    add('h1', 'Why this advisor?');
    add('p', `You chose Advisor ${'ABC'[selected]}.`);

    tags(reasons, selectedReasons);
    const status = add('p', '');
    button('Back to responses', compareScreen);
    button(history.length === totalRounds - 1 ? 'Reveal results' : 'Next round', () => {
        if (!selectedReasons.length) {
            status.textContent = 'Select at least one reason.';
            return;
        }
        history.push({
            question: currentQuestion,
            advisor: answers[selected].advisor,
            reasons: [...selectedReasons],
            answers: [...answers],
            selected: selected
        });
        if (questionId) {
            usedQuestions.push(questionId);
        }
        if (history.length === totalRounds) {
            resultScreen();
        } else {
            questionScreen();
        }
    }).className = 'primary';
}

async function resultScreen() {
    clear('results');
    add('h1', 'Meet your advisors');
    const summary = add('div', '');
    summary.className = 'result-grid';
    for (const result of countChoices()) {
        const card = add('div', '', summary);
        add('h3', result.name, card);
        add('strong', `${result.count} / ${totalRounds}`, card);
        const bar = add('div', '', card);
        bar.className = 'bar';
        const fill = add('div', '', bar);
        fill.style.width = `${result.count / totalRounds * 100}%`;
    }
    button('Continue to reflection', reflectionScreen).className = 'primary';
}

async function reflectionScreen() {
    clear('reflection');
    add('h1', 'Your trust reflection');
    add('h3', 'What you valued');
    add('p', preferences.join(' · '));
    const chosenReasons = reasons.filter(reason => history.some(round => round.reasons.includes(reason)));
    add('h3', 'Why you chose');
    add('p', chosenReasons.map(reason => `${reason} (${history.filter(round => round.reasons.includes(reason)).length})`).join(' · '));
    const details = add('div', '');
    add('h3', 'Round-by-round reveal', details);
    for (let i = 0; i < history.length; i++) {
        const round = history[i];
        add('p', `Round ${i + 1}: ${round.advisor}`, details);
    }
    const reflection = add('p', 'Generating reflection…');
    add('p', 'Four choices cannot establish which advice is objectively trustworthy.');
    button('Back to results', resultScreen);
    button('Start again', restart).className = 'primary';
    try {
        reflection.textContent = await getReflection();
    } catch (error) {
        reflection.textContent = `Reflection unavailable: ${error.message}`;
    }
}

function restart() {
    apiKey = '';
    preferences = [];
    history = [];
    usedQuestions = [];
    answers = [];
    generated = [];
    selectedReasons = [];
    intro();
}

intro();
