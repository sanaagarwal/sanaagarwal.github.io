const { PGlite } = require('@electric-sql/pglite');
const fs = require('fs');
const assert = require('node:assert/strict');
(async () => {
  const db = new PGlite();
  await db.exec('create role anon; create role authenticated; create role service_role;');
  await db.exec(fs.readFileSync('database/setup.sql', 'utf8'));
  await db.exec(fs.readFileSync('database/update.sql', 'utf8'));
  const query = async (sql, args) => (await db.query(sql, args)).rows[0];
  const plan = {
    path: 'assisted',
    responsibility: 'same',
    group: 'B',
    reason: 'none',
    advice: 'received',
    agreement: 'skip',
  };
  const vote = (scope, session) =>
    query('select public.rescue_vote($1,$2,$3,$4::jsonb) as result', [
      scope,
      session,
      'hashnetwork',
      JSON.stringify(plan),
    ]);
  const reserve = (session, mode) =>
    query('select public.rescue_reserve_ai($1,$2,$3,$4,$5) as result', [
      session,
      'hashnetwork',
      mode,
      6,
      10,
    ]);
  assert.equal((await vote('test-v1', 'hash1')).result, 'ok');
  assert.equal((await vote('test-v1', 'hash1')).result, 'duplicate');
  assert.equal((await vote('public-v1', 'hash1')).result, 'ok');
  const get = async (s) => (await query('select public.rescue_stats($1) as stats', [s])).stats;
  assert.equal((await get('test-v1')).total, 1);
  assert.equal((await get('test-v1'))['cross.assisted.same'], 1);
  assert.equal((await get('public-v1')).total, 1);
  for (let i = 0; i < 4; i++) assert.equal((await reserve('ai1', 'advice')).result, 'ok');
  assert.equal((await reserve('ai1', 'advice')).result, 'session');
  for (let i = 0; i < 2; i++) assert.equal((await reserve('ai1', 'decision')).result, 'ok');
  assert.equal((await reserve('ai2', 'advice')).result, 'daily');
  await db.exec(fs.readFileSync('database/reset-test.sql', 'utf8'));
  assert.deepEqual(await get('test-v1'), {});
  assert.equal((await get('public-v1')).total, 1);
  await db.exec('set role anon');
  await assert.rejects(query('select public.rescue_stats($1) as stats', ['public-v1']));
  await db.exec('reset role; set role service_role;');
  assert.equal((await get('public-v1')).total, 1);
  await db.close();
  console.log(
    'PASS real PostgreSQL/WASM: SQL setup, counters, dedup, dataset isolation, limits, reset, permissions',
  );
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
