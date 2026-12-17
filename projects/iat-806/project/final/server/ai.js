import { buildMessages } from './prompt.js';
import { parseDecision } from './validation.js';

export class ServiceError extends Error {
  constructor(message, status = 503) {
    super(message);
    this.status = status;
  }
}

export async function callModel(settings, input, fetcher = fetch) {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new ServiceError('AI is not configured yet. You can continue independently.');
  let response;
  try {
    response = await fetcher('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json',
        'X-Title': 'In Your Hands',
      },
      body: JSON.stringify({
        model: settings.model,
        messages: buildMessages(input.mode, input.messages, input.instruction),
        // REVIEW: If the provider produces empty responses, check its reasoning settings.
        max_tokens: 240,
        temperature: 0.4,
        reasoning: { enabled: false },
        // Gemma supports JSON mode; the NVIDIA alternative may not.
        // In both cases parseDecision still validates the returned group.
        ...(input.mode === 'decision' && settings.model.startsWith('google/gemma-4')
          ? { response_format: { type: 'json_object' } }
          : {}),
        provider: { data_collection: 'allow', max_price: { prompt: 0, completion: 0, request: 0 } },
      }),
      signal: AbortSignal.timeout(21500),
    });
  } catch {
    throw new ServiceError(
      'The AI is taking too long or unavailable. Continue independently or try again later.',
    );
  }
  const data = await response.json().catch(() => ({}));
  const choice = data.choices?.[0];
  const providerError = data.error || choice?.error;
  const status = Number(providerError?.code || response.status);
  if (response.status === 429 || status === 429) {
    throw new ServiceError(
      'The free AI is busy or has reached its request limit. Try later or tomorrow, or continue independently.',
      429,
    );
  }
  if (status === 404) {
    throw new ServiceError('No compatible AI provider is available. You can continue manually.');
  }
  if (status === 401 || status === 403) {
    throw new ServiceError('The AI service denied access. Please continue manually.');
  }
  if (!response.ok || providerError) {
    throw new ServiceError(
      'The free AI is unavailable right now. Continue independently or come back later.',
    );
  }
  const raw = choice?.message?.content;
  if (typeof raw !== 'string' || !raw.trim() || choice.finish_reason === 'length') {
    throw new ServiceError(
      'The AI returned an incomplete answer. No action was taken. Try again or continue independently.',
    );
  }
  if (input.mode === 'advice') return raw.trim().slice(0, 1000);
  try {
    return parseDecision(raw);
  } catch (error) {
    throw new ServiceError(error.message, 422);
  }
}
