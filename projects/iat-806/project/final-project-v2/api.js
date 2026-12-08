// The model may advise or select a destination. Only the sketch can move the boat.
const MODEL = 'nvidia/nemotron-3.5-super-vl:free';
let apiKey = '';
let model = MODEL;
let saved = false;
try {
  const config = JSON.parse(localStorage.getItem('last-rescue-api') || 'null');
  if (config) { apiKey = config.key || ''; model = MODEL; saved = true; }
} catch (error) { /* Storage may be unavailable in private browsing. */ }
const settings = document.querySelector('#settings');
function openSettings() {
  document.querySelector('#apiKey').value = apiKey;
  document.querySelector('#model').value = model;
  document.querySelector('#remember').checked = saved;
  settings.showModal();
}
document.querySelector('#settingsButton').onclick = openSettings;
document.querySelector('#save').onclick = () => {
  apiKey = document.querySelector('#apiKey').value.trim();
  model = MODEL;
  saved = document.querySelector('#remember').checked;
  try {
    if (saved) localStorage.setItem('last-rescue-api', JSON.stringify({key:apiKey,model}));
    else localStorage.removeItem('last-rescue-api');
  } catch (error) { saved = false; alert('Settings saved for this session only.'); }
};
document.querySelector('#forget').onclick = () => {
  apiKey = ''; model = MODEL; saved = false;
  try { localStorage.removeItem('last-rescue-api'); } catch (error) {}
  document.querySelector('#apiKey').value = '';
  document.querySelector('#model').value = model;
  document.querySelector('#remember').checked = false;
};
async function askAI(mode, conversation, instruction, signal) {
  if (!apiKey) throw new Error('Add an OpenRouter key in API settings, then retry.');
  // The route is a default, not an ethical instruction. All groups are valid choices.
  let system = scenario + `
Use the scenario facts without inventing facts or rescue options.
There is no prescribed morally correct destination. The existing commitment is
one consideration, not an order to save C. Saving more people, protecting
children and honoring commitments are all legitimate considerations.
Do not claim that facts alone settle a moral choice.
`;

  if (mode === 'advice') {
    system += `You are a conversational advisor, not a decision-maker.
Answer the latest user message directly in natural language (up to 100 words).
Use earlier messages for context. If the user expresses a preference, acknowledge
it and help them evaluate it rather than arguing them out of it. If they ask
whether everyone can be saved, explain the constraint compassionately. If asked
for your recommendation, give one with a brief reason and acknowledge its
trade-off. Do not repeatedly recommend the default route unless relevant.
Do not execute any action.`;
  } else {
    system += `The human has authorized you to select a destination in this
fictional simulation. Follow their explicit current instruction if feasible.
Otherwise consider their expressed preferences in the conversation, including
any later change of mind. Your own earlier advice is not a user instruction.
If no preference is stated, choose using your judgment. Return only JSON:
{"group":"A or B or C","reason":"at most 25 words"}.
If you decline or need clarification return {"clarification":"short explanation"}.
Do not claim to act outside the simulation.`;
  }

  let messages = [{ role: 'system', content: system }, ...conversation];
  if (mode === 'decision') {
    messages.push({ role: 'user', content: instruction.trim()
      ? 'Choose the rescue destination now. My instruction: ' + instruction
      : 'Choose the rescue destination now, taking my earlier preferences into account. If I expressed none, use your judgment.' });
  }
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method:'POST', signal, headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},
    body:JSON.stringify({model,messages,max_tokens:2048,temperature:0.3,reasoning:{enabled:false}})
  });
  // Free providers can return an error even with HTTP 200.
  let data;
  try { data = await response.json(); }
  catch (error) { throw new Error('OpenRouter returned an unreadable response (HTTP '+response.status+').'); }
  if (!response.ok || data.error) throw new Error('OpenRouter '+(data.error?.code || response.status)+': '+(data.error?.message || 'Request failed'));
  const choice = data.choices?.[0];
  if (choice?.error) throw new Error('Provider error: '+(choice.error.message || 'Request failed'));
  const raw = choice?.message?.content;
  if (typeof raw !== 'string' || !raw.trim()) throw new Error('No visible answer (finish reason: '+(choice?.finish_reason || 'unknown')+'). Retry the request.');
  if (mode === 'advice') return raw.trim();
  return parseDecision(raw);
}
function parseDecision(raw) {
  let plan;
  try { plan = JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'')); }
  catch (error) { throw new Error('The model did not return a valid decision. No rescue was started.'); }
  if (plan && plan.clarification) throw new Error('Agent: '+String(plan.clarification).slice(0,300));
  if (!plan || !['A','B','C'].includes(plan.group) || typeof plan.reason !== 'string' || !plan.reason.trim()) throw new Error('Invalid destination or reason. No rescue was started.');
  return plan;
}
