# REST API Automation — TypeScript

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white) ![Node.js](https://img.shields.io/badge/Node.js-24-339933?style=flat-square&logo=nodedotjs&logoColor=white) ![REST](https://img.shields.io/badge/REST_API-Testing-2563EB?style=flat-square)

A **QA portfolio demo** of REST API automation against a self-contained, fictional transaction service using TypeScript, native Fetch and Node.js's test runner. No credentials, real payments, third-party API or external test data are required.

## Coverage

| ID | Scenario | Expected |
| --- | --- | --- |
| API_001 | Health and content type | 200 / JSON |
| API_002 | Authentication (missing & invalid token) | 401 |
| API_003 | Create transaction / response contract | 201 |
| API_004 | Invalid amount and currency | 400; no records |
| API_005 | Missing key and malformed JSON | 400 |
| API_006 | Duplicate-payment prevention | 200; same ID |
| API_007 | Idempotency key conflict | 409 |
| API_008 | Retrieve / unknown transaction | 200 / 404 |
| API_009 | Refund and double-refund prevention | 200 / 409 |
| API_010 | Unsupported state transition | 400; unchanged |

## Architecture

```text
tests/transactions.test.ts → src/api-client.ts → src/mock-api.ts
                                      |
                               HTTP status, body,
                               headers and assertions
```

The in-memory mock service is restarted for each test on a dynamic local port, so scenarios run independently and are reproducible. Business-rule assertions check persisted mock state as well as status codes.

## Run locally

Requires **Node.js 22.18+ or 24** (native TypeScript type stripping; no packages to install). From the repository root:

```bash
npm test
```

To explore the mock service manually:

```bash
npm start
curl http://127.0.0.1:3000/health
curl -H "Authorization: Bearer portfolio-demo-token" http://127.0.0.1:3000/transactions
```

The token above is a fictional fixture, not a secret. Amounts are positive integer demo units. The API supports GET, POST and PATCH; refunds are mock state transitions, not financial transactions.

## Continuous integration

GitHub Actions runs the automated suite on pushes and pull requests using Node.js 24. Check the Actions tab for actual results.

> Educational portfolio project. It uses a mock service and HTTP/JSON contract assertions rather than claiming experience with a live payment system.

Maintainer: [Mahesh Harne](https://github.com/Mahesh250197).
