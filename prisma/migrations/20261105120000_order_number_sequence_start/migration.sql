-- Order numbers start at 1001 (20261103150000_orders_payments_shipments sets the current value).
-- Making 1001 the sequence's start value too keeps it after TRUNCATE ... RESTART IDENTITY, which
-- the e2e database preparation uses. The current value does not change.
DO $$
BEGIN
  EXECUTE format('ALTER SEQUENCE %s START WITH 1001', pg_get_serial_sequence('"Order"', 'number'));
END
$$;
