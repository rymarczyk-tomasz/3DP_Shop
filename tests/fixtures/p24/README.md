# Przelewy24 fixtures

Responses for the Przelewy24 contract and unit tests (`tests/unit/p24-payments.test.ts`, served by `tests/unit/helpers/p24-fake.ts`).

- **Built from the OpenAPI specification** (`developers.przelewy24.pl/yaml/pl_documentation_1.0.yaml`, 4.11.2026): `register`, `verify-success`, `transaction-paid`, `refunds-none`, `refund-accepted`, `refund-conflict`, `notification`, `refund-notification`. Notification fixtures carry no `sign`; the tests sign them with a test CRC key.
- `npm run p24:record` replaces the read responses with sandbox recordings, cut down to the fields the module reads (no e-mail or name).
