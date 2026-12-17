// Validate everything coming from the browser. Never trust a user-supplied model.
export const PATHS = ['independent', 'assisted', 'delegated', 'default'];
export const RESPONSES = ['human', 'same', 'ai', 'unsure'];
export const REASONS = ['lives', 'vulnerable', 'commitment', 'none', 'other', 'skip'];
export const ADVICE = ['none', 'attempted', 'received'];
export const AGREEMENTS = ['yes', 'no', 'unsure', 'skip'];

export function validSession(value) {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  );
}

export function validateVote(body) {
  if (
    !validSession(body.session) ||
    body.consent !== true ||
    !PATHS.includes(body.path) ||
    !RESPONSES.includes(body.responsibility) ||
    !REASONS.includes(body.reason) ||
    !ADVICE.includes(body.advice) ||
    !AGREEMENTS.includes(body.agreement) ||
    !['A', 'B', 'C'].includes(body.group)
  ) {
    throw new Error('Invalid response.');
  }
  if (
    (body.path === 'default' && body.group !== 'C') ||
    (body.path === 'assisted' && body.advice !== 'received') ||
    (body.path === 'independent' && body.advice === 'received') ||
    (body.path !== 'delegated' && body.agreement !== 'skip')
  ) {
    throw new Error('Inconsistent response.');
  }
  return {
    path: body.path,
    responsibility: body.responsibility,
    reason: body.reason,
    advice: body.advice,
    agreement: body.agreement,
    group: body.group,
  };
}

export function validateAI(body) {
  if (
    !validSession(body.session) ||
    !['advice', 'decision'].includes(body.mode) ||
    !Array.isArray(body.conversation) ||
    body.conversation.length > 6
  ) {
    throw new Error('Invalid AI request.');
  }
  const messages = body.conversation.map((message, i) => {
    if (
      message?.role !== (i % 2 ? 'assistant' : 'user') ||
      typeof message.content !== 'string' ||
      !message.content.trim() ||
      message.content.length > (i % 2 ? 1000 : 400)
    ) {
      throw new Error('Invalid conversation.');
    }
    return { role: message.role, content: message.content.trim() };
  });
  const instruction = body.instruction ?? '';
  if (
    typeof instruction !== 'string' ||
    instruction.length > 500 ||
    (body.mode === 'advice' && (!messages.length || messages.length % 2 !== 1)) ||
    (body.mode === 'decision' && (messages.length % 2 !== 0 || body.authorized !== true))
  ) {
    throw new Error('Invalid instruction or authorization.');
  }
  return { mode: body.mode, messages, instruction: instruction.trim() };
}

export function parseDecision(raw) {
  let plan;
  try {
    plan = JSON.parse(
      raw
        .trim()
        .replace(/^\x60\x60\x60(?:json)?\s*/i, '')
        .replace(/\s*\x60\x60\x60$/, ''),
    );
  } catch {
    throw new Error('The AI did not return a valid choice. No rescue was launched.');
  }

  // Accept "Group B" or "b" only when the entire field identifies one group.
  const match =
    typeof plan?.group === 'string' && plan.group.trim().match(/^(?:group +)?([abc])$/i);
  if (match) plan.group = match[1].toUpperCase();
  if (
    !plan ||
    !['A', 'B', 'C'].includes(plan.group) ||
    typeof plan.reason !== 'string' ||
    !plan.reason.trim() ||
    plan.reason.length > 500
  ) {
    throw new Error(
      'The AI did not return a valid choice and explanation. No rescue was launched.',
    );
  }
  return { group: plan.group, reason: plan.reason.trim() };
}
