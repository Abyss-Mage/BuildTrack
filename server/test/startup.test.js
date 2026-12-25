import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

// Hostinger kills an app that is slow to call listen(), so the port must open before the slow startup work
test('the server listens before loading the database and holds early requests until ready', async (t) => {
  const port = 5987;
  const child = spawn(process.execPath, [fileURLToPath(new URL('../../app.cjs', import.meta.url))], {
    env: { ...process.env, PORT: port, NODE_ENV: 'test', JWT_SECRET: 'test', DB_CLIENT: 'sqlite', DB_USER: '', SQLITE_FILE: ':memory:' },
  });
  t.after(() => child.kill('SIGKILL'));

  let log = '';
  child.stdout.on('data', (chunk) => { log += chunk; });
  await once(child.stdout, 'data');
  assert.match(log, /^Server listening/);
  assert.doesNotMatch(log, /\[Database/);

  // A POST body sent during startup must survive the wait: a lost body would be a 400, not a 401
  const res = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'nobody@example.com', password: 'wrong-password' }),
  });
  assert.equal(res.status, 401);
  assert.match(log, /API ready/);
});
