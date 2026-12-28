import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { randomUUID } from "node:crypto";

type Transaction = { id: string; amount: number; currency: string; status: "paid" | "refunded" };
type Replay = { id: string; amount: number; currency: string };
const token = "portfolio-demo-token"; // Not a production credential.

function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}
async function parseJson(req: IncomingMessage): Promise<Record<string, unknown> | null> {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk.toString();
    if (raw.length > 8192) return null;
  }
  try {
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === "object" && !Array.isArray(value)
      ? value as Record<string, unknown> : null;
  } catch { return null; }
}

/** In-memory mock API: no external services, real payments or personal data. */
export function createMockApi() {
  const transactions = new Map<string, Transaction>();
  const idempotency = new Map<string, Replay>();
  return createServer(async (req, res) => {
    try {
      const path = new URL(req.url ?? "/", "http://localhost").pathname;
      const method = req.method;
      if (method === "GET" && path === "/health") return send(res, 200, { status: "ok" });
      if (req.headers.authorization !== `Bearer ${token}`) return send(res, 401, { error: "UNAUTHORIZED" });
      if (method === "GET" && path === "/transactions") return send(res, 200, { items: [...transactions.values()] });
      if (method === "POST" && path === "/transactions") {
        const key = req.headers["idempotency-key"];
        const data = await parseJson(req);
        const amount = data?.amount, currency = data?.currency;
        if (typeof key !== "string" || !key.trim() || typeof amount !== "number"
            || !Number.isSafeInteger(amount) || amount <= 0 || currency !== "INR") {
          return send(res, 400, { error: "INVALID_REQUEST" });
        }
        const replay = idempotency.get(key);
        if (replay) {
          if (replay.amount !== amount || replay.currency !== currency) return send(res, 409, { error: "IDEMPOTENCY_CONFLICT" });
          return send(res, 200, transactions.get(replay.id));
        }
        const tx: Transaction = { id: randomUUID(), amount, currency, status: "paid" };
        transactions.set(tx.id, tx);
        idempotency.set(key, { id: tx.id, amount, currency });
        return send(res, 201, tx);
      }
      const match = /^\/transactions\/([^/]+)$/.exec(path);
      if (match) {
        const tx = transactions.get(match[1]);
        if (!tx) return send(res, 404, { error: "NOT_FOUND" });
        if (method === "GET") return send(res, 200, tx);
        if (method === "PATCH") {
          const data = await parseJson(req);
          if (data?.status !== "refunded") return send(res, 400, { error: "INVALID_STATUS" });
          if (tx.status === "refunded") return send(res, 409, { error: "ALREADY_REFUNDED" });
          tx.status = "refunded";
          return send(res, 200, tx);
        }
        return send(res, 405, { error: "METHOD_NOT_ALLOWED" });
      }
      return send(res, 404, { error: "NOT_FOUND" });
    } catch {
      if (!res.headersSent) send(res, 500, { error: "INTERNAL_ERROR" });
      else res.end();
    }
  });
}
