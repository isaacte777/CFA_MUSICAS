-- Owner-issued numeric passwords, never stored in plaintext or public identifiers.
-- At migration time there are no existing managed accounts; never silently invalidate one.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.managed_musicians) THEN
    RAISE EXCEPTION 'Hay cuentas existentes. No se pueden convertir sin una decisión del Owner.';
  END IF;
END $$;

CREATE TABLE cfa_private.numeric_secret_key (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  key_hex text NOT NULL
);
INSERT INTO cfa_private.numeric_secret_key(singleton,key_hex)
VALUES (true,encode(extensions.gen_random_bytes(32),'hex'));
ALTER TABLE cfa_private.numeric_secret_key ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cfa_private.numeric_secret_key FROM PUBLIC, anon, authenticated;

CREATE TABLE cfa_private.numeric_musician_secrets (
  digest text PRIMARY KEY CHECK (digest ~ '^[a-f0-9]{64}$'),
  user_id uuid NOT NULL REFERENCES public.managed_musicians(user_id) ON DELETE CASCADE
);
CREATE INDEX numeric_musician_secrets_user_idx ON cfa_private.numeric_musician_secrets(user_id);
ALTER TABLE cfa_private.numeric_musician_secrets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cfa_private.numeric_musician_secrets FROM PUBLIC, anon, authenticated;

CREATE TABLE cfa_private.numeric_login_limits (
  bucket text NOT NULL,
  window_start timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 1,
  PRIMARY KEY (bucket,window_start)
);
ALTER TABLE cfa_private.numeric_login_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cfa_private.numeric_login_limits FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.numeric_musician_key()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT key_hex FROM cfa_private.numeric_secret_key WHERE singleton
$$;
REVOKE ALL ON FUNCTION public.numeric_musician_key() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.numeric_musician_key() TO service_role;

CREATE FUNCTION public.reserve_numeric_musician_secret(p_user_id uuid,p_digest text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM 1 FROM public.managed_musicians WHERE user_id=p_user_id AND status<>'revoked' FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Acceso no habilitado' USING ERRCODE='42501';
  END IF;
  IF (SELECT count(*) FROM cfa_private.numeric_musician_secrets WHERE user_id=p_user_id) >= 2 THEN
    RAISE EXCEPTION 'Hay una renovación en curso' USING ERRCODE='55000';
  END IF;
  INSERT INTO cfa_private.numeric_musician_secrets(digest,user_id) VALUES(p_digest,p_user_id);
END;
$$;
REVOKE ALL ON FUNCTION public.reserve_numeric_musician_secret(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_numeric_musician_secret(uuid,text) TO service_role;

-- Rotation: temporarily both lookup digests can resolve, but only the current
-- Supabase Auth password can authenticate. This avoids orphaning the account.
CREATE FUNCTION public.finalize_numeric_musician_secret(p_user_id uuid,p_digest text,p_success boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF p_success THEN
    DELETE FROM cfa_private.numeric_musician_secrets WHERE user_id=p_user_id AND digest<>p_digest;
  ELSE
    DELETE FROM cfa_private.numeric_musician_secrets WHERE user_id=p_user_id AND digest=p_digest;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.finalize_numeric_musician_secret(uuid,text,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_numeric_musician_secret(uuid,text,boolean) TO service_role;

CREATE FUNCTION public.resolve_numeric_musician(p_digest text,p_bucket text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  slot timestamptz:=to_timestamp(floor(extract(epoch FROM now())/300)*300);
  global_count int;
  ip_count int;
  found_email text;
BEGIN
  IF p_digest !~ '^[a-f0-9]{64}$' OR p_bucket !~ '^[a-f0-9]{64}$' THEN RETURN NULL; END IF;
  DELETE FROM cfa_private.numeric_login_limits WHERE window_start < now()-interval '30 minutes';
  INSERT INTO cfa_private.numeric_login_limits(bucket,window_start) VALUES('global',slot)
    ON CONFLICT(bucket,window_start) DO UPDATE SET attempts=cfa_private.numeric_login_limits.attempts+1
    RETURNING attempts INTO global_count;
  IF global_count>300 THEN RETURN NULL; END IF;
  INSERT INTO cfa_private.numeric_login_limits(bucket,window_start) VALUES(p_bucket,slot)
    ON CONFLICT(bucket,window_start) DO UPDATE SET attempts=cfa_private.numeric_login_limits.attempts+1
    RETURNING attempts INTO ip_count;
  IF ip_count>10 THEN RETURN NULL; END IF;
  SELECT u.email INTO found_email FROM cfa_private.numeric_musician_secrets ns
  JOIN public.managed_musicians mm ON mm.user_id=ns.user_id
  JOIN auth.users u ON u.id=mm.user_id
  JOIN public.church_memberships cm ON cm.user_id=mm.user_id AND cm.church_id=mm.church_id AND cm.role='musician'
  WHERE ns.digest=p_digest AND mm.status='active';
  RETURN found_email;
END;
$$;
REVOKE ALL ON FUNCTION public.resolve_numeric_musician(text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_numeric_musician(text,text) TO service_role;
