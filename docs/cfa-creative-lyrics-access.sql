-- Dedicated permission follows the explicitly linked Equipo creativo Convocados entry.
-- No account, password, device, song, or roster identity is created or deleted.
ALTER TABLE public.church_roster_people ADD COLUMN creative_lyrics_access boolean NOT NULL DEFAULT false;
DO $$
DECLARE chosen uuid;
BEGIN
 SELECT p.id INTO STRICT chosen
 FROM public.church_roster_people p
 JOIN public.managed_musicians m ON m.roster_person_id=p.id AND m.church_id=p.church_id
 WHERE lower(btrim(p.name))='equipo creativo' AND lower(btrim(m.display_name))='equipo creativo';
 UPDATE public.church_roster_people SET creative_lyrics_access=true WHERE id=chosen;
END;
$$;

-- Only trusted migrations/service or the Owner may change the protected flag.
CREATE FUNCTION cfa_private.protect_creative_roster_flag() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF (TG_OP='INSERT' AND NEW.creative_lyrics_access)
 OR (TG_OP='UPDATE' AND NEW.creative_lyrics_access IS DISTINCT FROM OLD.creative_lyrics_access) THEN
  IF current_user NOT IN ('postgres','service_role','supabase_admin') AND NOT public.is_super_admin() THEN
   RAISE EXCEPTION 'Solo el Owner concede este permiso' USING ERRCODE='42501';
  END IF;
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER cfa_protect_creative_roster_flag BEFORE INSERT OR UPDATE ON public.church_roster_people
FOR EACH ROW EXECUTE FUNCTION cfa_private.protect_creative_roster_flag();

CREATE FUNCTION public.can_edit_creative_lyrics() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT cfa_private.musician_status()='active' AND EXISTS (
  SELECT 1 FROM public.managed_musicians m
  JOIN public.church_roster_people p ON p.id=m.roster_person_id AND p.church_id=m.church_id
  WHERE m.user_id=(SELECT auth.uid()) AND m.status='active' AND p.creative_lyrics_access
 )
$$;
REVOKE ALL ON FUNCTION public.can_edit_creative_lyrics() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_edit_creative_lyrics() TO authenticated;

-- The catalog stores other fields in reserved tagged suffixes of lyrics.
-- Preserve those exact bytes from the locked row, and reject marker injection.
-- Accept only a song ID, replacement text, and optimistic version.
CREATE FUNCTION public.save_creative_song_lyrics(p_id uuid,p_lyrics text,p_expected_updated_at bigint)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE old_value text; old_version timestamptz; protected_suffix text; next_value text;
BEGIN
 IF NOT public.can_edit_creative_lyrics() THEN RAISE EXCEPTION 'No tenés permiso para editar letras y acordes' USING ERRCODE='42501'; END IF;
 IF p_lyrics IS NULL OR char_length(p_lyrics)>20000 OR p_lyrics ~* '\[\[/?(BATERIA(_PDF|_BPM|_VIDEO)?|SONGSTERR_TAB|CFA_CATEGORY_V1)(\]\]|:)' THEN
  RAISE EXCEPTION 'Texto inválido: no se pueden modificar metadatos de la canción' USING ERRCODE='22023';
 END IF;
 SELECT lyrics,updated_at INTO old_value,old_version FROM public.global_songs WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Canción no encontrada' USING ERRCODE='P0002'; END IF;
 IF p_expected_updated_at IS NULL OR floor(extract(epoch from old_version)*1000)::bigint<>p_expected_updated_at THEN
  RAISE EXCEPTION 'La canción cambió. Cerrá y volvé a abrir el editor para revisar los cambios.' USING ERRCODE='40001';
 END IF;
 protected_suffix := substring(old_value FROM '(?is)(\[\[(?:/?BATERIA(?:_PDF|_BPM|_VIDEO)?|/?SONGSTERR_TAB|CFA_CATEGORY_V1)(?:\]\]|:).*)');
 next_value := regexp_replace(p_lyrics, '[\r\n]+$', '');
 IF protected_suffix IS NOT NULL THEN
  next_value := next_value || CASE WHEN next_value<>'' THEN E'\n\n' ELSE E'\n' END || protected_suffix;
 END IF;
 IF char_length(next_value)>20000 THEN RAISE EXCEPTION 'La letra y metadatos superan el límite permitido' USING ERRCODE='22023'; END IF;
 UPDATE public.global_songs SET lyrics=next_value,updated_by=(SELECT auth.uid()),updated_at=clock_timestamp() WHERE id=p_id;
 RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.save_creative_song_lyrics(uuid,text,bigint) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_creative_song_lyrics(uuid,text,bigint) TO authenticated;
