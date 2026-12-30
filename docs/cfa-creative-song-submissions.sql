-- Creative submissions use the existing Owner-only review queue; never publish here.
ALTER TABLE public.global_song_review
 ADD COLUMN submission_source text NOT NULL DEFAULT 'owner' CHECK(submission_source IN ('owner','creative')),
 ADD COLUMN submitted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE FUNCTION cfa_private.protect_song_submission_origin() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NEW.submission_source IS DISTINCT FROM OLD.submission_source
 OR (NEW.submitted_by IS NOT NULL AND NEW.submitted_by IS DISTINCT FROM OLD.submitted_by) THEN
  RAISE EXCEPTION 'No se puede cambiar el origen de la propuesta' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER cfa_protect_song_submission_origin BEFORE UPDATE ON public.global_song_review
FOR EACH ROW EXECUTE FUNCTION cfa_private.protect_song_submission_origin();

CREATE FUNCTION public.submit_creative_song(p_name text,p_source text,p_lead text,p_base_key text,p_link text,p_lyrics text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE affected integer;
BEGIN
 IF NOT public.can_edit_creative_lyrics() THEN RAISE EXCEPTION 'No tenés permiso para proponer canciones' USING ERRCODE='42501'; END IF;
 IF p_name IS NULL OR char_length(btrim(p_name)) NOT BETWEEN 1 AND 200
 OR p_source IS NULL OR char_length(p_source)>300 OR p_lead IS NULL OR char_length(p_lead)>300
 OR p_base_key IS NULL OR char_length(p_base_key)>64
 OR p_link IS NULL OR char_length(p_link)>2048 OR (p_link<>'' AND p_link!~* '^https?://')
 OR p_lyrics IS NULL OR char_length(p_lyrics)>20000
 OR p_lyrics ~* '\[\[/?(BATERIA_PDF|SONGSTERR_TAB)\]\]'
 THEN RAISE EXCEPTION 'Datos inválidos. Las partituras y archivos adjuntos los gestiona el Owner.' USING ERRCODE='22023';
 END IF;
 IF EXISTS (SELECT 1 FROM public.global_songs g WHERE g.name_key=lower(btrim(p_name)) AND g.source_key=lower(btrim(p_source))) THEN RETURN 'already_exists'; END IF;
 INSERT INTO public.global_song_review(name,source,lead,base_key,link,lyrics,updated_by,submission_source,submitted_by)
 VALUES(btrim(p_name),btrim(p_source),btrim(p_lead),btrim(p_base_key),btrim(p_link),p_lyrics,(SELECT auth.uid()),'creative',(SELECT auth.uid()))
 ON CONFLICT (name_key,source_key) DO NOTHING;
 GET DIAGNOSTICS affected=ROW_COUNT;
 RETURN CASE WHEN affected=1 THEN 'submitted' ELSE 'already_exists' END;
END;
$$;
REVOKE ALL ON FUNCTION public.submit_creative_song(text,text,text,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.submit_creative_song(text,text,text,text,text,text) TO authenticated;
