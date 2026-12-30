-- Runs once, as the superuser, when the volume of the database is empty. Four users
-- (docs/SECURITY.md, section 8): the superuser for repairs, shop_migrator, which owns the tables
-- and changes them, shop_app, which only reads and writes rows, and shop_backup, which only reads.
\set ON_ERROR_STOP on
\getenv migrator_password DB_MIGRATOR_PASSWORD
\getenv app_password DB_APP_PASSWORD
\getenv backup_password DB_BACKUP_PASSWORD

CREATE ROLE shop_migrator LOGIN PASSWORD :'migrator_password';
CREATE ROLE shop_app LOGIN PASSWORD :'app_password';
-- An empty password lets nobody in: PostgreSQL then stores none.
CREATE ROLE shop_backup LOGIN PASSWORD :'backup_password' IN ROLE pg_read_all_data;
