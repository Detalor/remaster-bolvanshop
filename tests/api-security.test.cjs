const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'bolvanshop-test-'));
const port = 24000 + Math.floor(Math.random() * 10000);
let child;

async function waitForServer() {
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}/api/products`); if (r.ok) return; } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('test server did not start');
}

test.before(async () => {
  child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: { ...process.env, NODE_ENV: 'test', PORT: String(port), HOST: '127.0.0.1', DATABASE_FILE: path.join(temp, 'test.db'), ADMIN_API_KEY: 'test_admin_key_32_characters_long', TELEGRAM_BOT_TOKEN: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await waitForServer();
});

test.after(async () => {
  if (child && child.exitCode === null) {
    child.kill('SIGTERM');
    await new Promise((resolve) => child.once('exit', resolve));
  }
  for (let i = 0; i < 10; i++) {
    try { fs.rmSync(temp, { recursive: true, force: true }); break; }
    catch { await new Promise((resolve) => setTimeout(resolve, 50)); }
  }
});

test('security headers are present', async () => {
  const res = await fetch(`http://127.0.0.1:${port}/`);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  assert.match(res.headers.get('content-security-policy'), /default-src 'self'/);
});

test('admin endpoints reject missing and injected keys', async () => {
  for (const key of [undefined, "' OR 1=1 --", '<script>alert(1)</script>']) {
    const headers = key ? { 'x-admin-key': key } : {};
    const res = await fetch(`http://127.0.0.1:${port}/api/admin/products`, { headers });
    assert.equal(res.status, 401);
  }
});

test('admin validation rejects unsafe product values and status injection', async () => {
  const headers = { 'x-admin-key': 'test_admin_key_32_characters_long', 'content-type': 'application/json' };
  const product = await fetch(`http://127.0.0.1:${port}/api/admin/products/totem`, { method: 'PATCH', headers, body: JSON.stringify({ name: '<script>alert(1)</script>', image: 'images/totem.png', category: 'simple', price: -1, stock: -5, pack_size: 0 }) });
  assert.equal(product.status, 400);
  const order = await fetch(`http://127.0.0.1:${port}/api/admin/orders/1/status`, { method: 'PATCH', headers, body: JSON.stringify({ status: "confirmed'; DROP TABLE orders;--", cell_number: '1 OR 1=1' }) });
  assert.equal(order.status, 400);
});

test('unknown API routes return JSON 404 instead of SPA HTML', async () => {
  const res = await fetch(`http://127.0.0.1:${port}/api/not-a-route`);
  assert.equal(res.status, 404);
  assert.match(res.headers.get('content-type'), /application\/json/);
});

test('login validation rejects SQL injection and weak passwords', async () => {
  const attempts = [
    { username: "' OR 1=1 --", password: 'passwordpassword' },
    { username: 'valid_user', password: 'short' },
    { username: { $ne: null }, password: 'passwordpassword' },
  ];
  for (const body of attempts) {
    const res = await fetch(`http://127.0.0.1:${port}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    assert.equal(res.status, 400);
  }
});

test('registration rejects malformed payloads and XSS-shaped usernames', async () => {
  const res = await fetch(`http://127.0.0.1:${port}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: '<img src=x onerror=alert(1)>', password: 'long-enough-password', code: '123456' }) });
  assert.equal(res.status, 400);
});

test('orders require authentication', async () => {
  const res = await fetch(`http://127.0.0.1:${port}/api/orders`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ items: [{ productId: 'totem', quantity: 1 }] }) });
  assert.equal(res.status, 401);
});

test('oversized JSON is rejected', async () => {
  const res = await fetch(`http://127.0.0.1:${port}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'valid_user', password: 'x'.repeat(70_000) }) });
  assert.equal(res.status, 413);
});
