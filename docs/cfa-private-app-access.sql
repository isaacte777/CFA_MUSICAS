-- CFA access private: only the existing verified Owner and Owner-created active musicians.
-- No musical, calendar or membership records are deleted.
CREATE OR REPLACE FUNCTION cfa_private.musician_status()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT COALESCE((
    SELECT CASE
      WHEN mm.user_id IS NOT NULL THEN
        CASE WHEN mm.status='active' AND NOT EXISTS (
          SELECT 1 FROM public.church_memberships cm
          WHERE cm.user_id=u.id AND cm.church_id=mm.church_id AND cm.role='musician'
        ) THEN 'revoked' ELSE mm.status END
      WHEN EXISTS (SELECT 1 FROM public.super_admin_users su WHERE su.user_id=u.id)
        AND u.email_confirmed_at IS NOT NULL THEN 'legacy'
      ELSE 'revoked' END
    FROM auth.users u LEFT JOIN public.managed_musicians mm ON mm.user_id=u.id
    WHERE u.id=(SELECT auth.uid())
  ),'signed_out');
$$;
CREATE FUNCTION cfa_private.allowed_member()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT cfa_private.musician_status() IN ('legacy','active');
$$;
REVOKE ALL ON FUNCTION cfa_private.allowed_member() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION cfa_private.allowed_member() TO authenticated;

-- Email signup is closed. Only the server-side Owner endpoint can set the
-- non-user-editable app metadata marker and opaque internal musician email.
CREATE FUNCTION cfa_private.only_owner_created_auth_accounts()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF COALESCE(NEW.raw_app_meta_data->>'cfa_managed_musician','') <> 'true'
     OR COALESCE(NEW.email,'') !~ '^acct-[a-f0-9]{24}@musicos[.]cfa[.]invalid$' THEN
    RAISE EXCEPTION 'El Owner debe crear el acceso a CFA Músicas.' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION cfa_private.only_owner_created_auth_accounts() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER cfa_owner_only_signup BEFORE INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION cfa_private.only_owner_created_auth_accounts();

-- Revoke the old anonymous Data API grants and ensure authenticated callers
-- must still pass the live account check (including stale access tokens).
REVOKE ALL ON TABLE public.admin_access,public.announcements,public.church_invitations,
public.church_memberships,public.church_roles,public.church_roster_people,public.churches,
public.global_song_review,public.global_songs,public.managed_musicians,public.playback_access_settings,
public.playback_pin_attempts,public.services,public.super_admin_access,public.super_admin_users,public.user_roles
FROM anon,PUBLIC;

CREATE POLICY cfa_private_global_songs ON public.global_songs AS RESTRICTIVE FOR ALL TO authenticated
USING ((SELECT cfa_private.allowed_member())) WITH CHECK ((SELECT cfa_private.allowed_member()));
CREATE POLICY cfa_private_announcements ON public.announcements AS RESTRICTIVE FOR ALL TO authenticated
USING ((SELECT cfa_private.allowed_member())) WITH CHECK ((SELECT cfa_private.allowed_member()));
CREATE POLICY cfa_private_services ON public.services AS RESTRICTIVE FOR ALL TO authenticated
USING ((SELECT cfa_private.allowed_member())) WITH CHECK ((SELECT cfa_private.allowed_member()));
CREATE POLICY cfa_private_churches ON public.churches AS RESTRICTIVE FOR ALL TO authenticated
USING ((SELECT cfa_private.allowed_member())) WITH CHECK ((SELECT cfa_private.allowed_member()));
CREATE POLICY cfa_private_roles ON public.church_roles AS RESTRICTIVE FOR ALL TO authenticated
USING ((SELECT cfa_private.allowed_member())) WITH CHECK ((SELECT cfa_private.allowed_member()));
CREATE POLICY cfa_private_roster ON public.church_roster_people AS RESTRICTIVE FOR ALL TO authenticated
USING ((SELECT cfa_private.allowed_member())) WITH CHECK ((SELECT cfa_private.allowed_member()));
CREATE POLICY cfa_private_user_roles ON public.user_roles AS RESTRICTIVE FOR ALL TO authenticated
USING ((SELECT cfa_private.allowed_member())) WITH CHECK ((SELECT cfa_private.allowed_member()));
CREATE POLICY cfa_private_admin_access ON public.admin_access AS RESTRICTIVE FOR ALL TO authenticated
USING ((SELECT cfa_private.allowed_member())) WITH CHECK ((SELECT cfa_private.allowed_member()));

-- Existing calendar and roster RPC names retained for native app compatibility;
-- they now authorize the caller rather than providing a public projection.
CREATE OR REPLACE FUNCTION public.legacy_public_church_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT id FROM public.churches WHERE slug='cfa-artes-caacupe' AND cfa_private.allowed_member()
$$;
CREATE OR REPLACE FUNCTION public.list_public_services(p_year integer,p_church_id uuid DEFAULT NULL::uuid)
RETURNS TABLE(service_date date,content jsonb,updated_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT s.service_date,
   CASE WHEN public.is_super_admin() OR public.has_church_role(s.church_id,'church_admin') THEN s.content
        WHEN COALESCE((s.content->>'publishSchedule')::boolean,true)=false THEN
        jsonb_build_object('roles','[]'::jsonb,'voces','[]'::jsonb,'sections','[]'::jsonb,'publishSchedule',false)
        ELSE s.content END,
   s.updated_at
 FROM public.services s
 WHERE cfa_private.allowed_member()
 AND (public.is_super_admin() OR public.is_church_member(s.church_id))
 AND extract(year from s.service_date)::integer=p_year
 AND s.church_id IS NOT DISTINCT FROM p_church_id
 ORDER BY s.service_date LIMIT 366
$$;
CREATE OR REPLACE FUNCTION public.list_public_cfa_praise_team()
RETURNS TABLE(name text,functions text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT r.name,COALESCE(r.repertoire_functions,ARRAY[]::text[])
 FROM public.church_roster_people r
 WHERE cfa_private.allowed_member()
 AND (public.is_super_admin() OR public.is_church_member(r.church_id))
 AND r.church_id=public.legacy_public_church_id()
 AND lower(btrim(r.name)) NOT IN ('a confirmar','confirmar','por confirmar','track')
 ORDER BY r.name
$$;
REVOKE EXECUTE ON FUNCTION public.legacy_public_church_id(),public.list_public_services(integer,uuid),
public.list_public_cfa_praise_team(),public.claim_admin_access(),public.has_role(uuid,public.app_role),
public.revoke_admin_access(text),public.verify_playback_pin_public(text) FROM anon,PUBLIC;
GRANT EXECUTE ON FUNCTION public.legacy_public_church_id(),public.list_public_services(integer,uuid),
public.list_public_cfa_praise_team(),public.claim_admin_access(),public.has_role(uuid,public.app_role),
public.revoke_admin_access(text),public.verify_playback_pin_public(text) TO authenticated;

-- Restrict role probing and all old admin authorization paths to the Owner.
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid,_role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT cfa_private.musician_status()='legacy'
 AND (auth.uid()=_user_id OR public.is_super_admin())
 AND EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role)
$$;
CREATE OR REPLACE FUNCTION public.verify_playback_pin_public(p_pin text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_headers jsonb; v_ip text;
BEGIN
  IF NOT cfa_private.allowed_member() THEN RETURN false; END IF;
  v_headers:=COALESCE(NULLIF(current_setting('request.headers',true),''),'{}')::jsonb;
  v_ip:=COALESCE(NULLIF(btrim(v_headers->>'cf-connecting-ip'),''),NULLIF(btrim(v_headers->>'x-real-ip'),''),
    NULLIF(btrim(split_part(COALESCE(v_headers->>'x-forwarded-for',''),',',1)),''));
  IF v_ip IS NULL THEN RETURN false; END IF;
  RETURN public.verify_playback_pin(p_pin,encode(extensions.digest(v_ip,'sha256'),'hex'));
END;
$$;

-- Access is issued in the Owner's managed-musicians section, not email invitations.
REVOKE EXECUTE ON FUNCTION public.create_church_invitation(uuid,text,text),public.accept_church_invitation(text) FROM anon,PUBLIC,authenticated;

-- The nine existing PDF/JSON objects are not deleted or moved. Make the
-- existing bucket private, and keep its authenticated read/upload workflow.
UPDATE storage.buckets SET public=false WHERE id='drum-sheets';
DROP POLICY "Lectura publica de drum-sheets" ON storage.objects;
DROP POLICY "Subida autenticada a drum-sheets" ON storage.objects;
CREATE POLICY "CFA miembros autorizados leen drum-sheets" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id='drum-sheets' AND (SELECT cfa_private.allowed_member()));
CREATE POLICY "CFA miembros autorizados suben drum-sheets" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id='drum-sheets' AND (SELECT cfa_private.allowed_member()));
