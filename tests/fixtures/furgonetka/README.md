# Furgonetka fixtures

Responses for the Furgonetka contract and unit tests (`tests/unit/furgonetka-*.test.ts`).

- **Recorded** on the sandbox with `npm run furgonetka:record` (read-only, cut down to the fields the module reads, no personal data): `account-services`, `points-inpost-elblag`, `points-lockers-elblag`, `point-by-id`, `package-ordered`, `tracking-no-events`, `price-inpost`.
- **Built from the OpenAPI specification and docs/FURGONETKA.md**, because recording them creates and orders a shipment: `command-create-successful`, `command-order-successful`, `command-error`, `tracking-delivered`, `webhook-delivered`. Re-record them from the first sandbox test shipment.
