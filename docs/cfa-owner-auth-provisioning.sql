-- GoTrue creates auth.users before writing admin-supplied app_metadata.
-- A server-only, one-time random alias reservation proves Owner provisioning
-- without ever permitting public signup or trusting caller-supplied metadata.
CREATE TABLE cfa_private.owner_auth_provisions(
 email text PRIMARY KEY CHECK(email ~ '^acct-[a-f0-9]{24}@musicos[.]cfa[.]invalid$'),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '5 minutes',
 auth_user_id uuid UNIQUE
);
ALTER TABLE cfa_private.owner_auth_provisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cfa_private.owner_auth_provisions FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.prepare_owner_musician_auth()
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE alias text;
BEGIN
 DELETE FROM cfa_private.owner_auth_provisions WHERE expires_at<=now();
 alias:='acct-'||encode(extensions.gen_random_bytes(12),'hex');
 INSERT INTO cfa_private.owner_auth_provisions(email) VALUES(alias||'@musicos.cfa.invalid');
 RETURN alias;
END;
$$;
REVOKE ALL ON FUNCTION public.prepare_owner_musician_auth() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_owner_musician_auth() TO service_role;

CREATE OR REPLACE FUNCTION cfa_private.only_owner_created_auth_accounts()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF COALESCE(NEW.email,'') !~ '^acct-[a-f0-9]{24}@musicos[.]cfa[.]invalid$' THEN
   RAISE EXCEPTION 'El Owner debe crear el acceso a CFA Músicas.' USING ERRCODE='42501';
 END IF;
 UPDATE cfa_private.owner_auth_provisions SET auth_user_id=NEW.id
 WHERE email=NEW.email AND auth_user_id IS NULL AND expires_at>now();
 IF NOT FOUND THEN
   RAISE EXCEPTION 'El Owner debe crear el acceso a CFA Músicas.' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.register_managed_musician(p_user_id uuid,p_code text,p_name text,p_church_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE expected_email text:=p_code||'@musicos.cfa.invalid';
BEGIN
 PERFORM 1 FROM cfa_private.owner_auth_provisions p WHERE p.email=expected_email AND p.auth_user_id=p_user_id AND p.expires_at>now() FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=p_user_id AND email=expected_email AND email_confirmed_at IS NOT NULL) THEN
   RAISE EXCEPTION 'Cuenta de músico no autorizada' USING ERRCODE='42501';
 END IF;
 IF EXISTS(SELECT 1 FROM public.super_admin_users WHERE user_id=p_user_id) THEN RAISE EXCEPTION 'No se puede modificar un Owner' USING ERRCODE='42501'; END IF;
 INSERT INTO public.managed_musicians(user_id,church_id,code,display_name) VALUES(p_user_id,p_church_id,p_code,p_name);
 INSERT INTO public.church_memberships(church_id,user_id,email,role,display_name) VALUES(p_church_id,p_user_id,expected_email,'musician',p_name);
 DELETE FROM cfa_private.owner_auth_provisions WHERE email=expected_email AND auth_user_id=p_user_id;
END;
$$;
REVOKE ALL ON FUNCTION public.register_managed_musician(uuid,text,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.register_managed_musician(uuid,text,text,uuid) TO service_role;
