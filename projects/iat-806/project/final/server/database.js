// A tiny REST client: no browser SDK or database secret in the frontend.
export async function rpc(name, args) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('Database not configured');
  const headers = { apikey: key, 'Content-Type': 'application/json' };
  // Legacy service_role keys are JWTs; new sb_secret keys use apikey only.
  if (key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key;
  const response = await fetch(url.replace(/\/$/, '') + '/rest/v1/rpc/' + name, {
    method: 'POST',
    headers,
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(6500),
  });
  if (!response.ok) throw new Error('Database service unavailable');
  return response.json();
}
