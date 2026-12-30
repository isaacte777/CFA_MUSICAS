-- Managed accounts use Supabase Auth; this registry contains no passwords.
-- Public calendar/catalog remain read-only by design. Managed privileges are revocable.
CREATE SCHEMA IF NOT EXISTS cfa_private;
REVOKE ALL ON SCHEMA cfa_private FROM PUBLIC;
GRANT USAGE ON SCHEMA cfa_private TO authenticated;

CREATE TABLE public.managed_musicians (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  church_id uuid NOT NULL REFERENCES public.churches(id) ON DELETE RESTRICT,
  code text NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9][a-z0-9-]{5,31}$'),
  display_name text NOT NULL CHECK (length(btrim(display_name)) BETWEEN 1 AND 160),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','revoked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.managed_musicians ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.managed_musicians FROM anon, authenticated;
GRANT SELECT ON public.managed_musicians TO authenticated;
GRANT ALL ON public.managed_musicians TO service_role;
CREATE POLICY musician_owner_read ON public.managed_musicians FOR SELECT TO authenticated
USING ((SELECT public.is_super_admin()));

CREATE FUNCTION cfa_private.musician_status()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE((
    SELECT CASE
      WHEN mm.user_id IS NOT NULL THEN
        CASE WHEN mm.status = 'active' AND NOT EXISTS (
          SELECT 1 FROM public.church_memberships cm
          WHERE cm.user_id = u.id AND cm.church_id = mm.church_id AND cm.role = 'musician'
        ) THEN 'revoked' ELSE mm.status END
      WHEN COALESCE(u.raw_app_meta_data->>'cfa_managed_musician','') = 'true'
        OR lower(COALESCE(u.email,'')) LIKE '%@musicos.cfa.invalid' THEN 'revoked'
      ELSE 'legacy' END
    FROM auth.users u LEFT JOIN public.managed_musicians mm ON mm.user_id=u.id
    WHERE u.id=(SELECT auth.uid())
  ), 'signed_out');
$$;
REVOKE ALL ON FUNCTION cfa_private.musician_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION cfa_private.musician_status() TO authenticated, service_role;

-- Server-validated current status, not a stale claim from the JWT.
CREATE FUNCTION public.musician_access_status()
RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT cfa_private.musician_status();
$$;
REVOKE ALL ON FUNCTION public.musician_access_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.musician_access_status() TO authenticated;

CREATE OR REPLACE FUNCTION public.is_church_member(p_church_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT cfa_private.musician_status() IN ('legacy','active') AND EXISTS (
    SELECT 1 FROM public.church_memberships WHERE church_id=p_church_id AND user_id=(SELECT auth.uid())
  );
$$;
CREATE OR REPLACE FUNCTION public.has_church_role(p_church_id uuid, p_role text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT cfa_private.musician_status() IN ('legacy','active') AND EXISTS (
    SELECT 1 FROM public.church_memberships
    WHERE church_id=p_church_id AND user_id=(SELECT auth.uid()) AND role=p_role
  );
$$;

-- Even a stale JWT cannot read an authenticated membership after suspension.
CREATE POLICY musician_access_memberships ON public.church_memberships AS RESTRICTIVE
  FOR ALL TO authenticated USING ((SELECT cfa_private.musician_status()) IN ('legacy','active'))
  WITH CHECK ((SELECT cfa_private.musician_status()) IN ('legacy','active'));
-- Managed users may never use the old self-edit path to grant themselves an admin role.
CREATE POLICY musician_membership_edit_guard ON public.church_memberships AS RESTRICTIVE
  FOR UPDATE TO authenticated USING ((SELECT cfa_private.musician_status()) = 'legacy')
  WITH CHECK ((SELECT cfa_private.musician_status()) = 'legacy');

-- Guard legacy SECURITY DEFINER RPCs that create churches or accept invitations.
CREATE FUNCTION cfa_private.prevent_managed_church_creation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND cfa_private.musician_status() <> 'legacy' THEN
    RAISE EXCEPTION 'Los músicos no pueden crear iglesias' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION cfa_private.prevent_managed_church_creation() FROM PUBLIC;
CREATE TRIGGER managed_musicians_no_create_church BEFORE INSERT ON public.churches
  FOR EACH ROW EXECUTE FUNCTION cfa_private.prevent_managed_church_creation();

CREATE FUNCTION cfa_private.prevent_managed_membership_changes()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND cfa_private.musician_status() <> 'legacy' THEN
    RAISE EXCEPTION 'Solo el propietario administra los accesos de músicos' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION cfa_private.prevent_managed_membership_changes() FROM PUBLIC;
CREATE TRIGGER managed_musicians_no_membership_changes BEFORE INSERT OR UPDATE ON public.church_memberships
  FOR EACH ROW EXECUTE FUNCTION cfa_private.prevent_managed_membership_changes();

-- This transaction establishes both account and membership, without any client-provided role.
CREATE FUNCTION public.register_managed_musician(p_user_id uuid, p_code text, p_name text, p_church_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE expected_email text := p_code || '@musicos.cfa.invalid';
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM auth.users
    WHERE id=p_user_id AND email=expected_email AND raw_app_meta_data->>'cfa_managed_musician'='true'
  ) THEN RAISE EXCEPTION 'Cuenta de músico no válida' USING ERRCODE='42501'; END IF;
  IF EXISTS(SELECT 1 FROM public.super_admin_users WHERE user_id=p_user_id) THEN
    RAISE EXCEPTION 'No se puede modificar un Owner' USING ERRCODE='42501';
  END IF;
  INSERT INTO public.managed_musicians (user_id,church_id,code,display_name)
    VALUES(p_user_id,p_church_id,p_code,p_name);
  INSERT INTO public.church_memberships(church_id,user_id,email,role,display_name)
    VALUES(p_church_id,p_user_id,expected_email,'musician',p_name);
END;
$$;
-- Service role may not have auth.users SELECT via the API; use a narrowly authorized definer.
ALTER FUNCTION public.register_managed_musician(uuid,text,text,uuid) SECURITY DEFINER;
REVOKE ALL ON FUNCTION public.register_managed_musician(uuid,text,text,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_managed_musician(uuid,text,text,uuid) TO service_role;
