// Vercel Web Handler. The browser never sees either secret key.
import { createHmac } from 'node:crypto';
import { config } from '../server/config.js';
import { validateAI, validateVote } from '../server/validation.js';
import { rpc } from '../server/database.js';
import { callModel, ServiceError } from '../server/ai.js';

function tokens(request, session) {
  const secret = process.env.RATE_SECRET;
  if (!secret || secret.length < 32) throw new Error('Rate limit secret not configured');
  const hash = (value) => createHmac('sha256', secret).update(value).digest('hex');
  // Vercel overwrites x-forwarded-for. Never persist the raw IP.
  // Rotate the network bucket daily; purge expired technical keys at next write.
  const ip =
    request.headers.get('x-vercel-forwarded-for') ||
    request.headers.get('x-forwarded-for') ||
    'local';
  const day = new Date().toISOString().slice(0, 10);
  return {
    session: hash('session:' + session),
    network: hash('network:' + day + ':' + ip.split(',')[0].trim()),
  };
}

export function createHandler(services = { rpc, callModel }) {
  return async function handle(request) {
    const origin = request.headers.get('origin');
    const ownOrigin = new URL(request.url).origin;
    const allowed = !origin || origin === ownOrigin || origin === process.env.ALLOWED_ORIGIN;
    const headers = {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      Vary: 'Origin',
    };
    if (origin && allowed) {
      headers['Access-Control-Allow-Origin'] = origin;
      headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
      headers['Access-Control-Allow-Headers'] = 'Content-Type';
    }
    const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers });
    if (!allowed) return reply({ error: 'Origin not allowed.' }, 403);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });

    try {
      const settings = config();
      if (request.method === 'GET') {
        if (new URL(request.url).searchParams.get('config') === '1') {
          return reply({ model: settings.model, test: settings.test });
        }
        const stats = await services.rpc('rescue_stats', { p_dataset: settings.dataset });
        // Do not expose sparse joint statistics through the public API.
        if (
          (stats.total || 0) < 50 ||
          (stats['path.independent'] || 0) + (stats['path.assisted'] || 0) < 10 ||
          (stats['path.delegated'] || 0) < 10
        ) {
          for (const key of Object.keys(stats)) if (key.startsWith('cross.')) delete stats[key];
        }
        return reply({ stats, model: settings.model, test: settings.test });
      }
      if (request.method !== 'POST') return reply({ error: 'Method not allowed.' }, 405);

      const raw = await request.text();
      if (raw.length > 12000) return reply({ error: 'Request too large.' }, 413);
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        return reply({ error: 'Invalid JSON.' }, 400);
      }
      if (!body || typeof body !== 'object' || Array.isArray(body))
        return reply({ error: 'Invalid request.' }, 400);

      if (body.action === 'vote') {
        let vote;
        try {
          vote = validateVote(body);
        } catch (error) {
          return reply({ error: error.message }, 400);
        }
        const ids = tokens(request, body.session);
        const result = await services.rpc('rescue_vote', {
          p_dataset: settings.dataset,
          p_session: ids.session,
          p_network: ids.network,
          p_vote: vote,
        });
        if (result === 'limited')
          return reply(
            { error: 'Too many contributions today. You can still view the reflection.' },
            429,
          );
        if (!['ok', 'duplicate'].includes(result)) throw new Error('Unexpected vote result');
        // Return confirmation separately from stats. If fetching stats fails,
        // a retry cannot count the same run twice.
        return reply({ recorded: true, duplicate: result === 'duplicate', test: settings.test });
      }

      if (body.action !== 'ai') return reply({ error: 'Unknown action.' }, 400);
      let input;
      try {
        input = validateAI(body);
      } catch (error) {
        return reply({ error: error.message }, 400);
      }
      if (!process.env.OPENROUTER_API_KEY)
        return reply({ error: 'AI is not configured yet. You can continue independently.' }, 503);
      const ids = tokens(request, body.session);
      const quota = await services.rpc('rescue_reserve_ai', {
        p_session: ids.session,
        p_network: ids.network,
        p_mode: input.mode,
        p_daily_limit: settings.dailyLimit,
        p_network_limit: settings.networkLimit,
      });
      if (quota !== 'ok') {
        const message =
          quota === 'session'
            ? 'You have reached the AI request limit for this experience. You can continue independently.'
            : quota === 'minute'
              ? 'The free AI is busy. Try again shortly or continue independently.'
              : 'The free AI allowance has been reached for now. Please return tomorrow or continue independently.';
        return reply({ error: message }, 429);
      }

      const result = await services.callModel(settings, input);
      return reply({ result, model: settings.model });
    } catch (error) {
      // Do not log raw prompts, upstream error bodies, credentials, or IPs.
      if (error instanceof ServiceError) return reply({ error: error.message }, error.status);
      return reply(
        {
          error:
            'The online service is unavailable. You can still finish the experience independently.',
        },
        503,
      );
    }
  };
}

export default { fetch: createHandler() };
