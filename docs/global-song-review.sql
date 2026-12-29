-- Owner-only staging area for songs. Nothing is copied into global_songs
-- until an authenticated Owner explicitly approves one row.
BEGIN;

CREATE TABLE IF NOT EXISTS public.global_song_review (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  source text NOT NULL DEFAULT '' CHECK (length(source) <= 300),
  lead text NOT NULL DEFAULT '' CHECK (length(lead) <= 300),
  base_key text NOT NULL DEFAULT '' CHECK (length(base_key) <= 64),
  link text NOT NULL DEFAULT '' CHECK (length(link) <= 2048 AND (link = '' OR link ~* '^https?://')),
  lyrics text NOT NULL DEFAULT '' CHECK (length(lyrics) <= 20000),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  name_key text GENERATED ALWAYS AS (lower(trim(name))) STORED,
  source_key text GENERATED ALWAYS AS (lower(trim(source))) STORED,
  CONSTRAINT global_song_review_identity_key UNIQUE (name_key, source_key)
);

ALTER TABLE public.global_song_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.global_song_review FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.global_song_review TO authenticated;

DROP POLICY IF EXISTS global_song_review_owner_only ON public.global_song_review;
CREATE POLICY global_song_review_owner_only
  ON public.global_song_review FOR ALL TO authenticated
  USING ((SELECT public.is_super_admin()))
  WITH CHECK ((SELECT public.is_super_admin()));

CREATE OR REPLACE FUNCTION public.stage_global_songs(p_songs jsonb)
RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE affected integer;
BEGIN
  IF NOT coalesce((SELECT public.is_super_admin()),false) THEN
    RAISE EXCEPTION 'Solo el Owner puede importar canciones pendientes';
  END IF;
  IF jsonb_typeof(p_songs) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Se esperaba una lista de canciones';
  END IF;
  IF jsonb_array_length(p_songs) > 2000 THEN
    RAISE EXCEPTION 'El lote supera las 2000 canciones';
  END IF;

  INSERT INTO public.global_song_review (name, source, lead, base_key, link, lyrics, updated_by)
  SELECT trim(song->>'name'), trim(coalesce(song->>'source','')), trim(coalesce(song->>'lead','')),
         trim(coalesce(song->>'note','')), trim(coalesce(song->>'link','')),
         coalesce(song->>'lyrics',''), (SELECT auth.uid())
  FROM jsonb_array_elements(p_songs) AS entry(song)
  WHERE length(trim(coalesce(song->>'name',''))) > 0
    AND NOT EXISTS (
      SELECT 1 FROM public.global_songs g
      WHERE g.name_key=lower(trim(song->>'name'))
        AND g.source_key=lower(trim(coalesce(song->>'source','')))
    )
  ON CONFLICT (name_key, source_key) DO NOTHING;

  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected;
END
$$;

CREATE OR REPLACE FUNCTION public.approve_global_song_review(p_id uuid)
RETURNS text
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE pending public.global_song_review%ROWTYPE;
        published_id uuid;
BEGIN
  IF NOT coalesce((SELECT public.is_super_admin()),false) THEN
    RAISE EXCEPTION 'Solo el Owner puede aprobar canciones';
  END IF;

  SELECT * INTO pending FROM public.global_song_review
  WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'La canción pendiente no existe'; END IF;

  INSERT INTO public.global_songs (name, source, lead, base_key, link, lyrics, updated_by)
  VALUES (pending.name, pending.source, pending.lead, pending.base_key, pending.link,
          pending.lyrics, (SELECT auth.uid()))
  ON CONFLICT (name_key, source_key) DO NOTHING
  RETURNING id INTO published_id;

  -- Never update or replace existing published charts or arrangements.
  IF published_id IS NULL THEN RETURN 'already_exists'; END IF;

  DELETE FROM public.global_song_review WHERE id=p_id;
  RETURN 'published';
END
$$;

REVOKE ALL ON FUNCTION public.stage_global_songs(jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.approve_global_song_review(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stage_global_songs(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.approve_global_song_review(uuid) TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
