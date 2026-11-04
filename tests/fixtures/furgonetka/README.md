# Furgonetka fixtures

Responses for the Furgonetka contract and unit tests (`tests/unit/furgonetka-*.test.ts`).

- **Recorded read-only** with `npm run furgonetka:record` (parsed down to the fields the module reads, no personal data): `account-services`, `points-inpost-elblag`, `points-lockers-elblag`, `point-by-id`, `package-ordered`, `tracking-no-events`, `price-inpost`.
- **Recorded from the first sandbox test shipment** (4.11.2026, order 1067, Furgonetka package 21847554, owner's OK), cut down to the fields the module reads: `command-create-queueing`, `command-create-successful`, `command-order-running`, `command-order-successful`, `package-locker-ordered`, `tracking-delivered` (after `PUT /packages/tracking/simulate` to `transit` and `delivered`).
- **Built from the OpenAPI specification and docs/FURGONETKA.md**, because the sandbox did not produce them: `command-error` (a carrier refusal) and `webhook-delivered` (no webhook can reach a local server; the checksum is computed in the tests).
