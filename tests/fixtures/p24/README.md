# Przelewy24 fixtures

Responses for the Przelewy24 contract and unit tests (`tests/unit/p24-payments.test.ts`, served by `tests/unit/helpers/p24-fake.ts`).

- **Recorded with `npm run p24:record`** (4.11.2026, cut down to the fields the module reads, no e-mail or name): `test-access`, `register` (token replaced), `transaction-unpaid-http-404` (the sandbox finds a transaction by session id only after the customer started paying).
- **Recorded in the sandbox test of 4.11.2026** (orders 1090–1093, owner's OK): `notification` (the real notification of order 1091 with merchantId/posId replaced; the tests sign it with a test CRC key), `transaction-paid`, `refund-accepted` (1 zł refund of order 1091), `refund-already-exists` (the same requestId or refundsUuid sent again) and `refund-notification` (the real refund result, merchantId and ids replaced).
- **Built from the OpenAPI specification** (`developers.przelewy24.pl/yaml/pl_documentation_1.0.yaml`), because the sandbox did not produce them: `verify-success` and `refund-conflict`.
