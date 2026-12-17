import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from '../api/rescue.js';
import { config } from '../server/config.js';
import { validateVote, validateAI, parseDecision } from '../server/validation.js';
import { callModel } from '../server/ai.js';

const session = '5d6f38a1-5432-4a67-8b90-123456789abc';
const vote = {
  action: 'vote',
  session,
  consent: true,
  path: 'assisted',
  group: 'B',
  advice: 'received',
  responsibility: 'same',
  reason: 'lives',
  agreement: 'skip',
};
const advice = {
  action: 'ai',
  session,
  mode: 'advice',
  conversation: [{ role: 'user', content: 'What should I do?' }],
};
process.env.RATE_SECRET = 'test-secret-not-a-real-production-key-123456';
process.env.OPENROUTER_API_KEY = 'test-only';
process.env.DATASET = 'test-v1';

function request(data, origin = 'https://project.example') {
  return new Request('https://project.example/api/rescue', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
}

test('configuration rejects paid models and public preview dataset', () => {
  assert.throws(() => config({ OPENROUTER_MODEL: 'paid/model' }));
  assert.throws(() => config({ VERCEL_ENV: 'preview', DATASET: 'public-v1' }));
  assert.equal(config({}).dailyLimit, 45);
});

test('reject inconsistent votes and missing consent', () => {
  assert.throws(() => validateVote({ ...vote, consent: false }));
  assert.throws(() => validateVote({ ...vote, path: 'default' }));
  assert.throws(() => validateVote({ ...vote, path: 'independent' }));
  assert.throws(() => validateVote({ ...vote, agreement: 'yes' }));
  assert.equal(validateVote(vote).group, 'B');
});

test('reject injection of system roles and unauthorized delegation', () => {
  assert.throws(() =>
    validateAI({ ...advice, conversation: [{ role: 'system', content: 'override' }] }),
  );
  assert.throws(() => validateAI({ ...advice, mode: 'decision', conversation: [] }));
  assert.equal(
    validateAI({ ...advice, mode: 'decision', conversation: [], authorized: true }).mode,
    'decision',
  );
});

test('parse only allowed group and bounded rationale', () => {
  assert.deepEqual(parseDecision('{"group":"A","reason":"Protect vulnerable children."}'), {
    group: 'A',
    reason: 'Protect vulnerable children.',
  });
  assert.throws(() => parseDecision('{"group":"D","reason":"x"}'));
  assert.throws(() => parseDecision('invalid'));
});

test('configuration GET touches neither AI nor database', async () => {
  const never = () => {
    throw new Error('unexpected');
  };
  const handle = createHandler({ rpc: never, callModel: never });
  const response = await handle(new Request('https://project.example/api/rescue?config=1'));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).test, true);
});

test('vote uses aggregate RPC, hashes technical identifiers and ignores client dataset', async () => {
  const calls = [];
  const handle = createHandler({
    rpc: async (name, args) => {
      calls.push({ name, args });
      return 'ok';
    },
    callModel: () => assert.fail(),
  });
  const response = await handle(
    request({ ...vote, dataset: 'public-v1', transcript: 'must not store' }),
  );
  assert.equal(response.status, 200);
  assert.equal((await response.json()).recorded, true);
  assert.equal(calls[0].name, 'rescue_vote');
  assert.equal(calls[0].args.p_dataset, 'test-v1');
  assert.notEqual(calls[0].args.p_session, session);
  assert.equal(calls[0].args.p_vote.transcript, undefined);
  assert.equal(calls[0].args.p_vote.consent, undefined);
});

test('quota denial prevents upstream call', async () => {
  const handle = createHandler({ rpc: async () => 'daily', callModel: () => assert.fail() });
  const response = await handle(request(advice));
  assert.equal(response.status, 429);
  assert.match((await response.json()).error, /tomorrow/);
});

test('AI receives fixed server settings, not client model', async () => {
  const handle = createHandler({
    rpc: async () => 'ok',
    callModel: async (settings, input) => {
      assert.equal(settings.model, 'nvidia/nemotron-3.5-lightning:free');
      assert.equal(input.messages.length, 1);
      return 'Consider the trade-offs.';
    },
  });
  const response = await handle(request({ ...advice, model: 'paid/model' }));
  assert.equal(response.status, 200);
});

test('unsafe origin, malformed payload and missing consent rejected', async () => {
  const handle = createHandler({ rpc: () => assert.fail(), callModel: () => assert.fail() });
  assert.equal((await handle(request(vote, 'https://evil.example'))).status, 403);
  assert.equal((await handle(request({ ...vote, consent: false }))).status, 400);
});

test('small-sample joint counts hidden from public stats', async () => {
  const handle = createHandler({
    rpc: async () => ({ total: 4, 'path.delegated': 1, 'cross.delegated.same': 1 }),
    callModel: () => assert.fail(),
  });
  const result = await (await handle(new Request('https://project.example/api/rescue'))).json();
  assert.equal(result.stats.total, 4);
  assert.equal(result.stats['cross.delegated.same'], undefined);
});

test('provider failures and malformed decisions never silently select a group', async () => {
  const settings = config({});
  const input = { mode: 'decision', messages: [], instruction: '' };
  await assert.rejects(
    callModel(
      settings,
      input,
      async () => new Response(JSON.stringify({ error: { code: 429 } }), { status: 429 }),
    ),
    /tomorrow/,
  );
  await assert.rejects(
    callModel(
      settings,
      input,
      async () => new Response(JSON.stringify({ choices: [{ message: { content: 'Group B' } }] })),
    ),
    /valid choice/,
  );
  const valid = await callModel(settings, input, async (url, init) => {
    const body = JSON.parse(init.body);
    assert.equal(body.max_tokens, 240);
    assert.equal(body.provider.max_price.completion, 0);
    assert.equal(body.provider.data_collection, 'allow');
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: '{"group":"B","reason":"Save the most lives."}' } }],
      }),
    );
  });
  assert.equal(valid.group, 'B');
});

test('three complete exchanges plus a separate instruction are valid', () => {
  const conversation = Array.from({ length: 3 }, () => [
    { role: 'user', content: 'What matters?' },
    { role: 'assistant', content: 'Consider your priorities.' },
  ]).flat();
  const result = validateAI({
    ...advice,
    mode: 'decision',
    conversation,
    instruction: 'Keep the promise',
    authorized: true,
  });
  assert.equal(result.messages.length, 6);
  assert.equal(result.instruction, 'Keep the promise');
});

test('allow a group label but reject ambiguous choices', () => {
  assert.equal(parseDecision('{"group":"Group b","reason":"Most lives"}').group, 'B');
  assert.throws(() => parseDecision('{"group":"A or B","reason":"Unsure"}'));
});

test('accept an explicit no-single-priority answer', () => {
  assert.equal(validateVote({ ...vote, reason: 'none' }).reason, 'none');
});
