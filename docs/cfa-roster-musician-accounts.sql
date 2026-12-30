-- Link an access to the canonical Convocados record. Existing manual accounts
-- remain unlinked until the Owner selects the right person explicitly.
ALTER TABLE public.managed_musicians ADD COLUMN roster_person_id uuid
 REFERENCES public.church_roster_people(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX managed_musicians_unique_roster_person
 ON public.managed_musicians(roster_person_id) WHERE roster_person_id IS NOT NULL;

CREATE FUNCTION public.register_roster_musician(p_user_id uuid,p_code text,p_roster_person_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_name text; v_church uuid;
BEGIN
 SELECT r.name,r.church_id INTO v_name,v_church FROM public.church_roster_people r WHERE r.id=p_roster_person_id FOR UPDATE;
 IF NOT FOUND OR lower(btrim(v_name)) IN ('a confirmar','confirmar','por confirmar','track') THEN
  RAISE EXCEPTION 'Convocado no disponible' USING ERRCODE='42501';
 END IF;
 IF EXISTS(SELECT 1 FROM public.managed_musicians m WHERE m.roster_person_id=p_roster_person_id) THEN
  RAISE EXCEPTION 'La persona ya tiene acceso' USING ERRCODE='23505';
 END IF;
 -- Reuse the one-time authorized Auth provisioning transaction.
 PERFORM public.register_managed_musician(p_user_id,p_code,v_name,v_church);
 UPDATE public.managed_musicians SET roster_person_id=p_roster_person_id WHERE user_id=p_user_id;
END;
$$;
REVOKE ALL ON FUNCTION public.register_roster_musician(uuid,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.register_roster_musician(uuid,text,uuid) TO service_role;

CREATE FUNCTION public.link_owner_musician_roster(p_user_id uuid,p_roster_person_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_church uuid; v_name text;
BEGIN
 IF cfa_private.musician_status()<>'legacy' OR NOT public.is_super_admin() THEN RAISE EXCEPTION 'Solo Owner' USING ERRCODE='42501'; END IF;
 SELECT r.church_id,r.name INTO v_church,v_name FROM public.church_roster_people r WHERE r.id=p_roster_person_id FOR UPDATE;
 IF NOT FOUND OR lower(btrim(v_name)) IN ('a confirmar','confirmar','por confirmar','track') THEN RETURN false; END IF;
 IF EXISTS(SELECT 1 FROM public.managed_musicians m WHERE m.roster_person_id=p_roster_person_id) THEN RETURN false; END IF;
 UPDATE public.managed_musicians SET roster_person_id=p_roster_person_id
 WHERE user_id=p_user_id AND church_id=v_church AND roster_person_id IS NULL;
 RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.link_owner_musician_roster(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.link_owner_musician_roster(uuid,uuid) TO authenticated;
