-- Each installation requests access using a cryptographic public key.
-- The first installation is atomically approved; later ones require Owner approval.
CREATE TABLE cfa_private.musician_devices(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES public.managed_musicians(user_id) ON DELETE CASCADE,
 public_key text NOT NULL CHECK(public_key ~ '^[A-Za-z0-9_-]{100,180}$'),
 status text NOT NULL CHECK(status IN ('pending','approved','revoked')),
 request_code text NOT NULL CHECK(request_code ~ '^[A-F0-9]{8}$'),
 requested_at timestamptz NOT NULL DEFAULT now(),
 approved_at timestamptz,
 last_login timestamptz,
 UNIQUE(user_id,public_key)
);
CREATE INDEX musician_devices_by_user ON cfa_private.musician_devices(user_id,status);
CREATE TABLE cfa_private.musician_device_enrollment(
 user_id uuid PRIMARY KEY REFERENCES public.managed_musicians(user_id) ON DELETE CASCADE,
 first_claimed boolean NOT NULL DEFAULT false
);
CREATE TABLE cfa_private.musician_device_sessions(
 session_id uuid PRIMARY KEY,
 device_id uuid NOT NULL REFERENCES cfa_private.musician_devices(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES public.managed_musicians(user_id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX musician_device_sessions_by_device ON cfa_private.musician_device_sessions(device_id);
CREATE TABLE cfa_private.musician_device_challenges(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 public_key text NOT NULL CHECK(public_key ~ '^[A-Za-z0-9_-]{100,180}$'),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '2 minutes'
);
ALTER TABLE cfa_private.musician_device_enrollment ENABLE ROW LEVEL SECURITY;
ALTER TABLE cfa_private.musician_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE cfa_private.musician_device_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE cfa_private.musician_device_challenges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cfa_private.musician_device_enrollment,cfa_private.musician_devices,cfa_private.musician_device_sessions,cfa_private.musician_device_challenges FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.issue_musician_device_challenge(p_key text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_id uuid;
BEGIN
 IF p_key !~ '^[A-Za-z0-9_-]{100,180}$' THEN RAISE EXCEPTION 'Clave inválida' USING ERRCODE='22023'; END IF;
 DELETE FROM cfa_private.musician_device_challenges WHERE expires_at<=now();
 -- A key cannot flood the pending challenge table.
 IF (SELECT count(*) FROM cfa_private.musician_device_challenges WHERE public_key=p_key)>=5 OR (SELECT count(*) FROM cfa_private.musician_device_challenges)>=500 THEN
   RAISE EXCEPTION 'Demasiados intentos' USING ERRCODE='42501';
 END IF;
 INSERT INTO cfa_private.musician_device_challenges(public_key) VALUES(p_key) RETURNING id INTO v_id;
 RETURN v_id;
END;
$$;

CREATE FUNCTION public.consume_musician_device_challenge(p_id uuid,p_key text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 DELETE FROM cfa_private.musician_device_challenges WHERE id=p_id AND public_key=p_key AND expires_at>now();
 RETURN FOUND;
END;
$$;

CREATE FUNCTION public.bind_musician_device_login(p_user_id uuid,p_session_id uuid,p_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE d cfa_private.musician_devices%ROWTYPE;
 BEGIN
 PERFORM 1 FROM public.managed_musicians m WHERE m.user_id=p_user_id AND m.status='active' FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM auth.sessions s WHERE s.id=p_session_id AND s.user_id=p_user_id) THEN
  RAISE EXCEPTION 'No habilitado' USING ERRCODE='42501';
 END IF;
 -- Expired pending requests do not count against a new request. Keep no old
 -- unapproved installation keys beyond the window. Approved devices remain.
 DELETE FROM cfa_private.musician_devices WHERE user_id=p_user_id AND status='pending' AND requested_at<=now()-interval '15 minutes';
 -- The managed-account row lock serializes competing first claims.
 INSERT INTO cfa_private.musician_device_enrollment(user_id,first_claimed) VALUES(p_user_id,false) ON CONFLICT DO NOTHING;
 IF NOT (SELECT first_claimed FROM cfa_private.musician_device_enrollment WHERE user_id=p_user_id) THEN
   INSERT INTO cfa_private.musician_devices(user_id,public_key,status,request_code,approved_at,last_login)
   VALUES(p_user_id,p_key,'approved',upper(encode(extensions.gen_random_bytes(4),'hex')),now(),now())
   ON CONFLICT(user_id,public_key) DO UPDATE SET status='approved',approved_at=now(),last_login=now()
   RETURNING * INTO d;
   UPDATE cfa_private.musician_device_enrollment SET first_claimed=true WHERE user_id=p_user_id;
   INSERT INTO cfa_private.musician_device_sessions(session_id,device_id,user_id) VALUES(p_session_id,d.id,p_user_id);
   RETURN jsonb_build_object('status','approved');
 END IF;
 SELECT * INTO d FROM cfa_private.musician_devices WHERE user_id=p_user_id AND public_key=p_key;
 IF FOUND AND d.status='approved' THEN
   INSERT INTO cfa_private.musician_device_sessions(session_id,device_id,user_id) VALUES(p_session_id,d.id,p_user_id)
   ON CONFLICT(session_id) DO NOTHING;
   UPDATE cfa_private.musician_devices SET last_login=now() WHERE id=d.id;
   RETURN jsonb_build_object('status','approved');
 END IF;
 IF FOUND AND d.status='pending' THEN
   RETURN jsonb_build_object('status','pending','request_code',d.request_code);
 END IF;
 IF (SELECT count(*) FROM cfa_private.musician_devices WHERE user_id=p_user_id AND status='pending')>=5 THEN
   RAISE EXCEPTION 'Demasiadas solicitudes' USING ERRCODE='42501';
 END IF;
 INSERT INTO cfa_private.musician_devices(user_id,public_key,status,request_code)
 VALUES(p_user_id,p_key,'pending',upper(encode(extensions.gen_random_bytes(4),'hex')))
 ON CONFLICT(user_id,public_key) DO UPDATE SET status='pending',request_code=EXCLUDED.request_code,requested_at=now(),approved_at=NULL
 RETURNING * INTO d;
 RETURN jsonb_build_object('status','pending','request_code',d.request_code);
END;
$$;

CREATE FUNCTION public.owner_musician_devices(p_user_id uuid)
RETURNS TABLE(id uuid,user_id uuid,status text,request_code text,requested_at timestamptz,approved_at timestamptz,last_login timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF cfa_private.musician_status()<>'legacy' OR NOT public.is_super_admin() THEN RAISE EXCEPTION 'Solo Owner' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT d.id,d.user_id,d.status,d.request_code,d.requested_at,d.approved_at,d.last_login
 FROM cfa_private.musician_devices d WHERE (p_user_id IS NULL OR d.user_id=p_user_id)
 AND (d.status='approved' OR (d.status='pending' AND d.requested_at>now()-interval '15 minutes'))
 ORDER BY d.status,d.requested_at DESC;
END;
$$;

CREATE FUNCTION public.owner_change_musician_device(p_user_id uuid,p_device_id uuid,p_action text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE d cfa_private.musician_devices%ROWTYPE;
BEGIN
 IF cfa_private.musician_status()<>'legacy' OR NOT public.is_super_admin() THEN RAISE EXCEPTION 'Solo Owner' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.managed_musicians m WHERE m.user_id=p_user_id AND m.status<>'revoked' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Cuenta no disponible' USING ERRCODE='42501'; END IF;
 IF p_action='reset' THEN
   UPDATE cfa_private.musician_devices SET status='revoked' WHERE user_id=p_user_id AND status<>'revoked';
   DELETE FROM cfa_private.musician_device_sessions WHERE user_id=p_user_id;
   INSERT INTO cfa_private.musician_device_enrollment(user_id,first_claimed) VALUES(p_user_id,false) ON CONFLICT(user_id) DO UPDATE SET first_claimed=false;
   RETURN true;
 END IF;
 SELECT * INTO d FROM cfa_private.musician_devices WHERE id=p_device_id AND user_id=p_user_id;
 IF NOT FOUND THEN RETURN false; END IF;
 IF p_action='approve' AND d.status='pending' AND d.requested_at>now()-interval '15 minutes' THEN
   IF (SELECT count(*) FROM cfa_private.musician_devices WHERE user_id=p_user_id AND status='approved')>=2 THEN
     RAISE EXCEPTION 'Ya tiene dos dispositivos autorizados. Revocá uno primero.' USING ERRCODE='42501';
   END IF;
   UPDATE cfa_private.musician_devices SET status='approved',approved_at=now() WHERE id=d.id;
 ELSIF (p_action='reject' AND d.status='pending') OR (p_action='revoke' AND d.status='approved') THEN
   UPDATE cfa_private.musician_devices SET status='revoked' WHERE id=d.id;
   DELETE FROM cfa_private.musician_device_sessions WHERE device_id=d.id;
 ELSE RETURN false;
 END IF;
 RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION cfa_private.musician_status()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT COALESCE((
   SELECT CASE
    WHEN mm.user_id IS NOT NULL THEN CASE
      WHEN mm.status<>'active' THEN mm.status
      WHEN NOT EXISTS(SELECT 1 FROM public.church_memberships cm WHERE cm.user_id=u.id AND cm.church_id=mm.church_id AND cm.role='musician') THEN 'revoked'
      WHEN NOT EXISTS(SELECT 1 FROM cfa_private.musician_device_sessions ds
        JOIN cfa_private.musician_devices d ON d.id=ds.device_id AND d.user_id=ds.user_id AND d.status='approved'
        JOIN auth.sessions s ON s.id=ds.session_id AND s.user_id=ds.user_id
        WHERE ds.user_id=u.id AND ds.session_id::text=(auth.jwt()->>'session_id')) THEN 'revoked'
      ELSE 'active' END
    WHEN EXISTS(SELECT 1 FROM public.super_admin_users su WHERE su.user_id=u.id) AND u.email_confirmed_at IS NOT NULL THEN 'legacy'
    ELSE 'revoked' END
   FROM auth.users u LEFT JOIN public.managed_musicians mm ON mm.user_id=u.id WHERE u.id=auth.uid()
 ),'signed_out')
$$;

CREATE FUNCTION cfa_private.invalidate_musician_device_sessions()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.status<>OLD.status AND NEW.status<>'active' THEN
  DELETE FROM cfa_private.musician_device_sessions WHERE user_id=NEW.user_id;
 END IF;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION cfa_private.invalidate_musician_device_sessions() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER invalidate_musician_device_sessions AFTER UPDATE OF status ON public.managed_musicians
FOR EACH ROW EXECUTE FUNCTION cfa_private.invalidate_musician_device_sessions();

REVOKE ALL ON FUNCTION public.issue_musician_device_challenge(text),public.consume_musician_device_challenge(uuid,text),public.bind_musician_device_login(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.issue_musician_device_challenge(text),public.consume_musician_device_challenge(uuid,text),public.bind_musician_device_login(uuid,uuid,text) TO service_role;
REVOKE ALL ON FUNCTION public.owner_musician_devices(uuid),public.owner_change_musician_device(uuid,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.owner_musician_devices(uuid),public.owner_change_musician_device(uuid,uuid,text) TO authenticated;
