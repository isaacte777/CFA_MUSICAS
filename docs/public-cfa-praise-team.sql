-- Run once in the CFA Músicas Supabase SQL Editor.
-- Public read only: CFA Artes Caacupé's ministry display names and functions.
-- Do not change the roster table policies, membership policies or write grants.
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.list_public_cfa_praise_team()
RETURNS TABLE(name text, functions text[])
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT r.name, COALESCE(r.repertoire_functions, ARRAY[]::text[])
  FROM public.church_roster_people AS r
  WHERE r.church_id = public.legacy_public_church_id()
    AND lower(btrim(r.name)) NOT IN ('a confirmar', 'confirmar', 'por confirmar', 'track')
  ORDER BY r.name;
$$;

REVOKE ALL ON FUNCTION public.list_public_cfa_praise_team() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_public_cfa_praise_team() TO anon, authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
