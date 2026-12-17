// All sensitive values are read only inside Vercel functions.
export const DEFAULT_MODEL = 'nvidia/nemotron-3.5-lightning:free';

// REVIEW: Free models change. Verify a replacement in OpenRouter's catalogue.
// Only these exact text models may be used; no paid or arbitrary model routing.
export const FREE_MODELS = [
  DEFAULT_MODEL,
  'google/gemma-4-26b-a4b-it:free',
  'nvidia/nemotron-3.5-super-vl:free',
  'google/gemma-4-31b-it:free',
];

export function config(env = process.env) {
  const model = env.OPENROUTER_MODEL || DEFAULT_MODEL;
  const dataset = env.DATASET || (env.VERCEL_ENV === 'production' ? 'public-v1' : 'test-v1');
  if (!FREE_MODELS.includes(model)) throw new Error('Unsupported model configuration');
  if (!/^(public|test)-[a-z0-9-]{1,30}$/.test(dataset)) throw new Error('Invalid dataset');
  if (env.VERCEL_ENV === 'preview' && dataset.startsWith('public-'))
    throw new Error('Preview must use test data');
  const limit = (value, fallback, max) => {
    const n = Number(value || fallback);
    if (!Number.isInteger(n) || n < 1 || n > max) throw new Error('Invalid request limit');
    return n;
  };
  return {
    model,
    dataset,
    test: dataset.startsWith('test-'),
    dailyLimit: limit(env.AI_DAILY_LIMIT, 45, 1000),
    networkLimit: limit(env.AI_NETWORK_LIMIT, 20, 1000),
  };
}
