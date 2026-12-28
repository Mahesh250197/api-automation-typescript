import { createMockApi } from "./mock-api.ts";
const port = Number(process.env.PORT ?? 3000);
if (!Number.isSafeInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
createMockApi().listen(port, "127.0.0.1", () => console.log(`Demo API listening at http://127.0.0.1:${port}`));
