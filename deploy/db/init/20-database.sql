-- Who may do what in the database this file runs in: "shop" at the first start, and the new
-- database of every restore (deploy/restore.sh).
\set ON_ERROR_STOP on

REVOKE ALL ON DATABASE :"DBNAME" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"DBNAME" TO shop_migrator, shop_app, shop_backup;
-- For the extension unaccent, which a migration adds.
GRANT CREATE ON DATABASE :"DBNAME" TO shop_migrator;

REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO shop_migrator;
GRANT USAGE ON SCHEMA public TO shop_app;
