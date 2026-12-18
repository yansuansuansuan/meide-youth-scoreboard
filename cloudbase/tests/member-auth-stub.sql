CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA auth;
CREATE TABLE auth.users(sub text PRIMARY KEY,username text UNIQUE NOT NULL,name text,created_at timestamptz DEFAULT now());
CREATE FUNCTION auth.uid() RETURNS text LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('request.jwt.claim.sub',true),'') $$;
GRANT USAGE ON SCHEMA auth TO authenticated,anon;
