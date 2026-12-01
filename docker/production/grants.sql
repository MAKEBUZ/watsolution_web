-- Run as the schema owner after secure-migration.js, with psql -v runtime_role=...
-- psql identifier quoting keeps the deployment-specific role out of source code.
\set ON_ERROR_STOP on
BEGIN;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.testimonial TO :"runtime_role";
GRANT USAGE, SELECT ON SEQUENCE public.testimonial_id_seq TO :"runtime_role";
COMMIT;
