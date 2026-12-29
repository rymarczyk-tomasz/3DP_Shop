-- Runs once, as the superuser, when the volume of the database is empty. Three users
-- (docs/SECURITY.md, section 8): the superuser for repairs, shop_migrator, which owns the tables
-- and changes them, and shop_app, which only reads and writes rows.
\set ON_ERROR_STOP on
\getenv migrator_password DB_MIGRATOR_PASSWORD
\getenv app_password DB_APP_PASSWORD

CREATE ROLE shop_migrator LOGIN PASSWORD :'migrator_password';
CREATE ROLE shop_app LOGIN PASSWORD :'app_password';

REVOKE ALL ON DATABASE shop FROM PUBLIC;
GRANT CONNECT ON DATABASE shop TO shop_migrator, shop_app;
-- For the extension unaccent, which a migration adds.
GRANT CREATE ON DATABASE shop TO shop_migrator;

REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO shop_migrator;
GRANT USAGE ON SCHEMA public TO shop_app;
