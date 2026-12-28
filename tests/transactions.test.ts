import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createMockApi } from "../src/mock-api.ts";
import { request } from "../src/api-client.ts";

const auth = "portfolio-demo-token";
type Tx = { id: string; amount: number; currency: string; status: string };
let server: Server, base: string;

beforeEach(async () => {
  server = createMockApi();
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterEach(async () => {
  if (server?.listening) {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

const create = (key = "key-1", amount = 1250) => request<Tx>(base, "/transactions", {
  method: "POST", token: auth, key, body: { amount, currency: "INR" }
});
const list = () => request<{ items: Tx[] }>(base, "/transactions", { token: auth });

test("API_001 health returns HTTP 200 and JSON", async () => {
  const result = await request(base, "/health");
  assert.equal(result.status, 200);
  assert.match(result.contentType ?? "", /application\/json/);
  assert.deepEqual(result.body, { status: "ok" });
});

test("API_002 rejects missing and invalid authorization", async () => {
  for (const token of [undefined, "wrong-token"]) {
    const result = await request(base, "/transactions", { token });
    assert.equal(result.status, 401);
    assert.equal(result.body.error, "UNAUTHORIZED");
  }
});

test("API_003 creates transaction and validates response fields", async () => {
  const result = await create();
  assert.equal(result.status, 201);
  assert.match(result.body.id, /^[0-9a-f-]{36}$/);
  assert.equal(result.body.status, "paid");
  assert.equal(result.body.amount, 1250);
  assert.equal(result.body.currency, "INR");
});

test("API_004 rejects bad payloads without creating records", async () => {
  const invalid = [{ amount: -1, currency: "INR" }, { amount: 1.5, currency: "INR" },
    { amount: 100, currency: "USD" }, { currency: "INR" }];
  for (const body of invalid) {
    const result = await request(base, "/transactions", { method: "POST", token: auth, key: "bad", body });
    assert.equal(result.status, 400);
    assert.equal(result.body.error, "INVALID_REQUEST");
  }
  assert.deepEqual((await list()).body.items, []);
});

test("API_005 rejects missing idempotency key and malformed JSON", async () => {
  const noKey = await request(base, "/transactions", { method: "POST", token: auth, body: { amount: 100, currency: "INR" } });
  assert.equal(noKey.status, 400);
  const malformed = await request(base, "/transactions", { method: "POST", token: auth, key: "malformed", rawBody: "{broken" });
  assert.equal(malformed.status, 400);
  assert.equal((await list()).body.items.length, 0);
});

test("API_006 same idempotency key replays existing record without duplicates", async () => {
  const first = await create();
  const replay = await create();
  assert.equal(first.status, 201);
  assert.equal(replay.status, 200);
  assert.equal(replay.body.id, first.body.id);
  assert.equal((await list()).body.items.length, 1);
});

test("API_007 detects conflicting idempotency key reuse", async () => {
  await create();
  const conflict = await create("key-1", 2000);
  assert.equal(conflict.status, 409);
  assert.equal((await list()).body.items.length, 1);
});

test("API_008 retrieves persisted record and returns 404 for unknown ID", async () => {
  const created = await create();
  const found = await request<Tx>(base, `/transactions/${created.body.id}`, { token: auth });
  assert.equal(found.status, 200);
  assert.deepEqual(found.body, created.body);
  const missing = await request(base, "/transactions/missing-id", { token: auth });
  assert.equal(missing.status, 404);
  assert.equal(missing.body.error, "NOT_FOUND");
});

test("API_009 updates refund state and rejects double refund", async () => {
  const { body } = await create();
  const path = `/transactions/${body.id}`;
  const refund = await request<Tx>(base, path, { method: "PATCH", token: auth, body: { status: "refunded" } });
  assert.equal(refund.status, 200);
  assert.equal(refund.body.status, "refunded");
  const second = await request(base, path, { method: "PATCH", token: auth, body: { status: "refunded" } });
  assert.equal(second.status, 409);
  assert.equal(second.body.error, "ALREADY_REFUNDED");
  const persisted = await request<Tx>(base, path, { token: auth });
  assert.equal(persisted.body.status, "refunded");
});

test("API_010 rejects unsupported state change without mutation", async () => {
  const { body } = await create();
  const path = `/transactions/${body.id}`;
  const bad = await request(base, path, { method: "PATCH", token: auth, body: { status: "pending" } });
  assert.equal(bad.status, 400);
  assert.equal((await request<Tx>(base, path, { token: auth })).body.status, "paid");
});
