-- Runs after every migration, as shop_migrator: new tables belong to it, and the app gets the rows
-- but never the structure.
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO shop_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO shop_app;
REVOKE ALL ON TABLE "_prisma_migrations" FROM shop_app;
