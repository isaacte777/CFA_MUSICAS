-- CFA Music multi-tenant foundation.
-- Apply only after deploying the matching tenant-aware app release and verifying a Supabase backup.
-- Targets the schema in drizzle/migrations/0000..0002; this is not an app migration.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE TABLE IF NOT EXISTS public.churches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 160),
  slug text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.churches (name, slug)
VALUES ('CFA Artes Caacupé', 'cfa-artes-caacupe')
ON CONFLICT (slug) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.super_admin_access (
  email text PRIMARY KEY CHECK (email = lower(trim(email))),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.super_admin_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.church_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  church_id uuid NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL DEFAULT '',
  role text NOT NULL CHECK (role IN ('church_admin', 'musician')),
  display_name text NOT NULL DEFAULT '',
  instrument text NOT NULL DEFAULT '',
  voice text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (church_id, user_id)
);

CREATE INDEX IF NOT EXISTS church_memberships_user_idx
  ON public.church_memberships (user_id, church_id);

CREATE TABLE IF NOT EXISTS public.church_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  church_id uuid NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
  email text NOT NULL CHECK (email = lower(trim(email))),
  role text NOT NULL CHECK (role IN ('church_admin', 'musician')),
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  invited_by uuid NOT NULL REFERENCES auth.users(id),
  accepted_by uuid REFERENCES auth.users(id),
  accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS church_invitations_church_idx
  ON public.church_invitations (church_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.church_roster_people (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  church_id uuid NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS church_roster_people_name_idx
  ON public.church_roster_people (church_id, lower(trim(name)));

CREATE TABLE IF NOT EXISTS public.church_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  church_id uuid NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS church_roles_name_idx
  ON public.church_roles (church_id, lower(trim(name)));

CREATE TABLE IF NOT EXISTS public.global_songs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  source text NOT NULL DEFAULT '' CHECK (length(source) <= 300),
  lead text NOT NULL DEFAULT '' CHECK (length(lead) <= 300),
  base_key text NOT NULL DEFAULT '' CHECK (length(base_key) <= 64),
  link text NOT NULL DEFAULT '' CHECK (
    length(link) <= 2048 AND (link = '' OR link ~* '^https?://')
  ),
  lyrics text NOT NULL DEFAULT '' CHECK (length(lyrics) <= 20000),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  name_key text GENERATED ALWAYS AS (lower(trim(name))) STORED,
  source_key text GENERATED ALWAYS AS (lower(trim(source))) STORED,
  CONSTRAINT global_songs_identity_key UNIQUE (name_key, source_key)
);

ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS church_id uuid REFERENCES public.churches(id);

UPDATE public.services
SET church_id = (SELECT id FROM public.churches WHERE slug = 'cfa-artes-caacupe')
WHERE church_id IS NULL;

ALTER TABLE public.services
  ALTER COLUMN church_id SET NOT NULL,
  ALTER COLUMN church_id DROP DEFAULT;

ALTER TABLE public.services DROP CONSTRAINT IF EXISTS services_pkey;
ALTER TABLE public.services
  ADD CONSTRAINT services_pkey PRIMARY KEY (church_id, service_date);

INSERT INTO public.church_memberships (church_id, user_id, email, role)
SELECT c.id, r.user_id, lower(coalesce(u.email, '')), 'church_admin'
FROM public.user_roles AS r
CROSS JOIN public.churches AS c
JOIN auth.users AS u ON u.id = r.user_id
WHERE c.slug = 'cfa-artes-caacupe'
  AND r.role::text = 'admin'
ON CONFLICT (church_id, user_id) DO UPDATE SET
  email = EXCLUDED.email,
  role = 'church_admin';

-- Seed identities only. Lyrics, links, leads and keys may contain church-specific
-- edits in saved setlists, so they are imported separately from the local library backup.
WITH service_songs AS (
  SELECT DISTINCT
    trim(song.value->>'name') AS name,
    trim(coalesce(song.value->>'source', '')) AS source
  FROM public.services
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE
      WHEN jsonb_typeof(services.content->'sections') = 'array'
        THEN services.content->'sections'
      ELSE '[]'::jsonb
    END
  ) AS section(value)
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE
      WHEN jsonb_typeof(section.value->'songs') = 'array'
        THEN section.value->'songs'
      ELSE '[]'::jsonb
    END
  ) AS song(value)
  WHERE length(trim(coalesce(song.value->>'name', ''))) > 0
)
INSERT INTO public.global_songs (name, source)
SELECT name, source
FROM service_songs
ON CONFLICT DO NOTHING;

INSERT INTO public.church_roles (church_id, name)
SELECT DISTINCT services.church_id, trim(role.value->>'name')
FROM public.services
CROSS JOIN LATERAL jsonb_array_elements(
  CASE
    WHEN jsonb_typeof(services.content->'roles') = 'array'
      THEN services.content->'roles'
    ELSE '[]'::jsonb
  END
) AS role(value)
WHERE length(trim(coalesce(role.value->>'name', ''))) > 0
ON CONFLICT DO NOTHING;

INSERT INTO public.church_roster_people (church_id, name)
SELECT DISTINCT services.church_id, trim(person_name)
FROM public.services
CROSS JOIN LATERAL (
  SELECT role.value->>'person' AS person_name
  FROM jsonb_array_elements(
    CASE
      WHEN jsonb_typeof(services.content->'roles') = 'array'
        THEN services.content->'roles'
      ELSE '[]'::jsonb
    END
  ) AS role(value)
  UNION ALL
  SELECT voice.value
  FROM jsonb_array_elements_text(
    CASE
      WHEN jsonb_typeof(services.content->'voces') = 'array'
        THEN services.content->'voces'
      ELSE '[]'::jsonb
    END
  ) AS voice(value)
) AS people
WHERE length(trim(coalesce(person_name, ''))) > 0
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.super_admin_users
    WHERE user_id = (SELECT auth.uid())
  )
$$;

CREATE OR REPLACE FUNCTION public.is_church_member(p_church_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.church_memberships
    WHERE church_id = p_church_id
      AND user_id = (SELECT auth.uid())
  )
$$;

CREATE OR REPLACE FUNCTION public.has_church_role(p_church_id uuid, p_role text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.church_memberships
    WHERE church_id = p_church_id
      AND user_id = (SELECT auth.uid())
      AND role = p_role
  )
$$;

CREATE OR REPLACE FUNCTION public.legacy_public_church_id()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT id FROM public.churches WHERE slug = 'cfa-artes-caacupe'
$$;

CREATE OR REPLACE FUNCTION public.claim_super_admin_access()
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  verified_email text;
BEGIN
  SELECT lower(email)
  INTO verified_email
  FROM auth.users
  WHERE id = (SELECT auth.uid())
    AND email_confirmed_at IS NOT NULL;

  IF verified_email IS NULL THEN
    RETURN false;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.super_admin_access
    WHERE email = verified_email
  ) THEN
    INSERT INTO public.super_admin_users (user_id)
    VALUES ((SELECT auth.uid()))
    ON CONFLICT (user_id) DO NOTHING;
    RETURN true;
  END IF;

  RETURN public.is_super_admin();
END
$$;

CREATE OR REPLACE FUNCTION public.claim_admin_access()
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  verified_email text;
  legacy_church_id uuid;
BEGIN
  SELECT lower(email)
  INTO verified_email
  FROM auth.users
  WHERE id = (SELECT auth.uid())
    AND email_confirmed_at IS NOT NULL;

  IF verified_email IS NULL THEN
    RETURN false;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.admin_access WHERE lower(email) = verified_email
  ) THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES ((SELECT auth.uid()), 'admin')
    ON CONFLICT (user_id, role) DO NOTHING;

    SELECT id INTO legacy_church_id
    FROM public.churches
    WHERE slug = 'cfa-artes-caacupe';

    INSERT INTO public.church_memberships (church_id, user_id, email, role)
    VALUES (legacy_church_id, (SELECT auth.uid()), verified_email, 'church_admin')
    ON CONFLICT (church_id, user_id) DO UPDATE SET
      email = EXCLUDED.email,
      role = 'church_admin';
    RETURN true;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.church_memberships
    WHERE user_id = (SELECT auth.uid())
      AND role = 'church_admin'
  );
END
$$;

CREATE OR REPLACE FUNCTION public.create_church(p_name text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  new_church_id uuid;
  clean_name text := trim(coalesce(p_name, ''));
  base_slug text;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión para crear una iglesia';
  END IF;
  IF length(clean_name) NOT BETWEEN 1 AND 160 THEN
    RAISE EXCEPTION 'El nombre debe tener entre 1 y 160 caracteres';
  END IF;

  base_slug := trim(both '-' FROM regexp_replace(lower(clean_name), '[^a-z0-9]+', '-', 'g'));
  IF base_slug = '' THEN
    base_slug := 'iglesia';
  END IF;

  INSERT INTO public.churches (name, slug)
  VALUES (clean_name, left(base_slug, 100) || '-' || substr(encode(extensions.gen_random_bytes(4), 'hex'), 1, 8))
  RETURNING id INTO new_church_id;

  INSERT INTO public.church_memberships (church_id, user_id, email, role, display_name)
  VALUES (
    new_church_id,
    (SELECT auth.uid()),
    lower(coalesce((SELECT email FROM auth.users WHERE id = (SELECT auth.uid())), '')),
    'church_admin',
    ''
  );

  RETURN new_church_id;
END
$$;

CREATE OR REPLACE FUNCTION public.create_church_invitation(
  p_church_id uuid,
  p_email text,
  p_role text
)
RETURNS TABLE (token text, expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  clean_email text := lower(trim(coalesce(p_email, '')));
  raw_token text := encode(extensions.gen_random_bytes(32), 'hex');
  expiry timestamptz := now() + interval '7 days';
BEGIN
  IF NOT public.has_church_role(p_church_id, 'church_admin') THEN
    RAISE EXCEPTION 'Solo un administrador de esa iglesia puede invitar usuarios';
  END IF;
  IF p_role IS NULL OR p_role NOT IN ('church_admin', 'musician') THEN
    RAISE EXCEPTION 'Rol de invitación inválido';
  END IF;
  IF clean_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' THEN
    RAISE EXCEPTION 'Correo electrónico inválido';
  END IF;

  DELETE FROM public.church_invitations
  WHERE church_id = p_church_id
    AND email = clean_email
    AND accepted_at IS NULL;

  INSERT INTO public.church_invitations (
    church_id, email, role, token_hash, expires_at, invited_by
  )
  VALUES (
    p_church_id,
    clean_email,
    p_role,
    encode(extensions.digest(raw_token, 'sha256'), 'hex'),
    expiry,
    (SELECT auth.uid())
  );

  RETURN QUERY SELECT raw_token, expiry;
END
$$;

CREATE OR REPLACE FUNCTION public.accept_church_invitation(p_token text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  invite public.church_invitations%ROWTYPE;
  verified_email text;
BEGIN
  SELECT lower(email)
  INTO verified_email
  FROM auth.users
  WHERE id = (SELECT auth.uid())
    AND email_confirmed_at IS NOT NULL;

  IF verified_email IS NULL THEN
    RAISE EXCEPTION 'Confirma tu correo e inicia sesión para aceptar la invitación';
  END IF;

  SELECT *
  INTO invite
  FROM public.church_invitations
  WHERE token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
    AND accepted_at IS NULL
    AND expires_at > now()
  FOR UPDATE;

  IF NOT FOUND OR invite.email <> verified_email THEN
    RAISE EXCEPTION 'La invitación no es válida, expiró o pertenece a otro correo';
  END IF;

  INSERT INTO public.church_memberships (church_id, user_id, email, role)
  VALUES (invite.church_id, (SELECT auth.uid()), verified_email, invite.role)
  ON CONFLICT (church_id, user_id) DO UPDATE SET
    email = EXCLUDED.email,
    role = EXCLUDED.role;

  UPDATE public.church_invitations
  SET accepted_by = (SELECT auth.uid()), accepted_at = now()
  WHERE id = invite.id;

  RETURN invite.church_id;
END
$$;

CREATE OR REPLACE FUNCTION public.list_church_invitations(p_church_id uuid)
RETURNS TABLE (
  id uuid,
  email text,
  role text,
  expires_at timestamptz,
  accepted_at timestamptz,
  created_at timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT i.id, i.email, i.role, i.expires_at, i.accepted_at, i.created_at
  FROM public.church_invitations AS i
  WHERE i.church_id = p_church_id
    AND public.has_church_role(p_church_id, 'church_admin')
  ORDER BY i.created_at DESC
$$;

CREATE OR REPLACE FUNCTION public.cancel_church_invitation(p_church_id uuid, p_invitation_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  affected integer;
BEGIN
  IF NOT public.has_church_role(p_church_id, 'church_admin') THEN
    RAISE EXCEPTION 'Solo un administrador de esa iglesia puede cancelar invitaciones';
  END IF;

  DELETE FROM public.church_invitations
  WHERE id = p_invitation_id
    AND church_id = p_church_id
    AND accepted_at IS NULL;
  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected = 1;
END
$$;

CREATE OR REPLACE FUNCTION public.remove_church_member(p_church_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  affected integer;
BEGIN
  IF NOT public.has_church_role(p_church_id, 'church_admin') THEN
    RAISE EXCEPTION 'Solo un administrador de esa iglesia puede gestionar integrantes';
  END IF;
  PERFORM 1 FROM public.churches WHERE id = p_church_id FOR UPDATE;

  DELETE FROM public.church_memberships AS target
  WHERE target.church_id = p_church_id
    AND target.user_id = p_user_id
    AND target.user_id <> (SELECT auth.uid())
    AND (
      target.role = 'musician'
      OR (
        target.role = 'church_admin'
        AND (
          SELECT count(*)
          FROM public.church_memberships AS admins
          WHERE admins.church_id = p_church_id
            AND admins.role = 'church_admin'
        ) > 1
      )
    );
  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected = 1;
END
$$;

CREATE OR REPLACE FUNCTION public.import_global_songs(p_songs jsonb)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  affected integer;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Solo Super Admin puede importar el catálogo global';
  END IF;
  IF jsonb_typeof(p_songs) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'El catálogo debe ser una lista de canciones';
  END IF;
  IF jsonb_array_length(p_songs) > 2000 THEN
    RAISE EXCEPTION 'El catálogo no puede superar 2000 canciones por importación';
  END IF;

  INSERT INTO public.global_songs AS existing (name, source, lead, base_key, link, lyrics, updated_by)
  SELECT
    trim(item.song->>'name'),
    trim(coalesce(item.song->>'source', '')),
    trim(coalesce(item.song->>'lead', '')),
    trim(coalesce(item.song->>'note', item.song->>'base_key', '')),
    trim(coalesce(item.song->>'link', '')),
    coalesce(item.song->>'lyrics', ''),
    (SELECT auth.uid())
  FROM jsonb_array_elements(p_songs) AS item(song)
  WHERE length(trim(coalesce(item.song->>'name', ''))) > 0
  ON CONFLICT (name_key, source_key) DO UPDATE SET
    lead = coalesce(nullif(EXCLUDED.lead, ''), existing.lead),
    base_key = coalesce(nullif(EXCLUDED.base_key, ''), existing.base_key),
    link = coalesce(nullif(EXCLUDED.link, ''), existing.link),
    lyrics = coalesce(nullif(EXCLUDED.lyrics, ''), existing.lyrics),
    updated_at = now(),
    updated_by = (SELECT auth.uid());

  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected;
END
$$;

CREATE OR REPLACE FUNCTION public.import_church_roster(
  p_church_id uuid,
  p_people jsonb,
  p_roles jsonb
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.has_church_role(p_church_id, 'church_admin') THEN
    RAISE EXCEPTION 'Solo un administrador de esa iglesia puede importar convocados';
  END IF;
  IF jsonb_typeof(p_people) IS DISTINCT FROM 'array'
    OR jsonb_typeof(p_roles) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Los convocados y roles deben ser listas';
  END IF;
  IF jsonb_array_length(p_people) > 2000 OR jsonb_array_length(p_roles) > 200 THEN
    RAISE EXCEPTION 'El respaldo supera los límites de importación';
  END IF;

  INSERT INTO public.church_roster_people (church_id, name)
  SELECT p_church_id, trim(coalesce(item.person->>'name', item.person #>> '{}'))
  FROM jsonb_array_elements(p_people) AS item(person)
  WHERE length(trim(coalesce(item.person->>'name', item.person #>> '{}'))) > 0
  ON CONFLICT DO NOTHING;

  INSERT INTO public.church_roles (church_id, name)
  SELECT p_church_id, trim(coalesce(item.role->>'name', item.role #>> '{}'))
  FROM jsonb_array_elements(p_roles) AS item(role)
  WHERE length(trim(coalesce(item.role->>'name', item.role #>> '{}'))) > 0
  ON CONFLICT DO NOTHING;
END
$$;

CREATE OR REPLACE FUNCTION public.save_church_service(
  p_church_id uuid,
  p_date date,
  p_content jsonb,
  p_original_date date DEFAULT NULL,
  p_expected_updated_at timestamptz DEFAULT NULL
)
RETURNS timestamptz
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  current_version timestamptz;
  next_version timestamptz := clock_timestamp();
BEGIN
  IF NOT public.has_church_role(p_church_id, 'church_admin') THEN
    RAISE EXCEPTION 'Solo un administrador de esa iglesia puede modificar sus listas';
  END IF;
  IF jsonb_typeof(p_content) IS DISTINCT FROM 'object'
    OR jsonb_typeof(p_content->'roles') IS DISTINCT FROM 'array'
    OR jsonb_typeof(p_content->'voces') IS DISTINCT FROM 'array'
    OR jsonb_typeof(p_content->'sections') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Formato de lista inválido';
  END IF;

  IF p_original_date IS NOT NULL THEN
    SELECT updated_at INTO current_version
    FROM public.services
    WHERE church_id = p_church_id AND service_date = p_original_date
    FOR UPDATE;

    IF NOT FOUND OR current_version IS DISTINCT FROM p_expected_updated_at THEN
      RAISE EXCEPTION 'La lista cambió. Vuelve a abrirla antes de guardar.';
    END IF;

    IF p_date = p_original_date THEN
      UPDATE public.services
      SET content = p_content, updated_at = next_version, updated_by = auth.uid()
      WHERE church_id = p_church_id AND service_date = p_original_date;
      RETURN next_version;
    END IF;
  END IF;

  INSERT INTO public.services (church_id, service_date, content, updated_at, updated_by)
  VALUES (p_church_id, p_date, p_content, next_version, auth.uid());

  IF p_original_date IS NOT NULL THEN
    DELETE FROM public.services
    WHERE church_id = p_church_id AND service_date = p_original_date;
  END IF;
  RETURN next_version;
END
$$;

CREATE OR REPLACE FUNCTION public.delete_church_service(
  p_church_id uuid,
  p_date date,
  p_expected_updated_at timestamptz
)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  affected integer;
BEGIN
  IF NOT public.has_church_role(p_church_id, 'church_admin') THEN
    RAISE EXCEPTION 'Solo un administrador de esa iglesia puede eliminar sus listas';
  END IF;

  DELETE FROM public.services
  WHERE church_id = p_church_id
    AND service_date = p_date
    AND updated_at = p_expected_updated_at;
  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected = 1;
END
$$;

ALTER TABLE public.churches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.super_admin_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.super_admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.church_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.church_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.church_roster_people ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.church_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.global_songs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS public_calendar ON public.services;
DROP POLICY IF EXISTS admins_insert_services ON public.services;
DROP POLICY IF EXISTS admins_update_services ON public.services;
DROP POLICY IF EXISTS admins_delete_services ON public.services;
DROP POLICY IF EXISTS church_services_read ON public.services;
DROP POLICY IF EXISTS church_services_insert ON public.services;
DROP POLICY IF EXISTS church_services_update ON public.services;
DROP POLICY IF EXISTS church_services_delete ON public.services;
DROP POLICY IF EXISTS public_legacy_calendar_read ON public.services;
DROP POLICY IF EXISTS church_member_read ON public.churches;
DROP POLICY IF EXISTS church_admin_update ON public.churches;
DROP POLICY IF EXISTS own_super_admin_status ON public.super_admin_users;
DROP POLICY IF EXISTS own_membership_read ON public.church_memberships;
DROP POLICY IF EXISTS membership_profile_update ON public.church_memberships;
DROP POLICY IF EXISTS church_roster_read ON public.church_roster_people;
DROP POLICY IF EXISTS church_roster_insert ON public.church_roster_people;
DROP POLICY IF EXISTS church_roster_update ON public.church_roster_people;
DROP POLICY IF EXISTS church_roster_delete ON public.church_roster_people;
DROP POLICY IF EXISTS church_roles_read ON public.church_roles;
DROP POLICY IF EXISTS church_roles_insert ON public.church_roles;
DROP POLICY IF EXISTS church_roles_update ON public.church_roles;
DROP POLICY IF EXISTS church_roles_delete ON public.church_roles;
DROP POLICY IF EXISTS global_songs_public_read ON public.global_songs;
DROP POLICY IF EXISTS global_songs_super_admin_insert ON public.global_songs;
DROP POLICY IF EXISTS global_songs_super_admin_update ON public.global_songs;
DROP POLICY IF EXISTS global_songs_super_admin_delete ON public.global_songs;

CREATE POLICY church_services_read ON public.services
  FOR SELECT TO authenticated USING (public.is_church_member(church_id));
-- Preserve the existing public CFA calendar only; every newly created church is private.
CREATE POLICY public_legacy_calendar_read ON public.services
  FOR SELECT TO anon, authenticated
  USING (church_id = public.legacy_public_church_id());
CREATE POLICY church_member_read ON public.churches
  FOR SELECT TO authenticated USING (public.is_church_member(id));
CREATE POLICY church_admin_update ON public.churches
  FOR UPDATE TO authenticated
  USING (public.has_church_role(id, 'church_admin'))
  WITH CHECK (public.has_church_role(id, 'church_admin'));

CREATE POLICY own_super_admin_status ON public.super_admin_users
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_super_admin());

CREATE POLICY own_membership_read ON public.church_memberships
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.has_church_role(church_id, 'church_admin'));
CREATE POLICY membership_profile_update ON public.church_memberships
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.has_church_role(church_id, 'church_admin'))
  WITH CHECK (user_id = (SELECT auth.uid()) OR public.has_church_role(church_id, 'church_admin'));

CREATE POLICY church_roster_read ON public.church_roster_people
  FOR SELECT TO authenticated USING (public.is_church_member(church_id));
CREATE POLICY church_roster_insert ON public.church_roster_people
  FOR INSERT TO authenticated WITH CHECK (public.has_church_role(church_id, 'church_admin'));
CREATE POLICY church_roster_update ON public.church_roster_people
  FOR UPDATE TO authenticated
  USING (public.has_church_role(church_id, 'church_admin'))
  WITH CHECK (public.has_church_role(church_id, 'church_admin'));
CREATE POLICY church_roster_delete ON public.church_roster_people
  FOR DELETE TO authenticated USING (public.has_church_role(church_id, 'church_admin'));

CREATE POLICY church_roles_read ON public.church_roles
  FOR SELECT TO authenticated USING (public.is_church_member(church_id));
CREATE POLICY church_roles_insert ON public.church_roles
  FOR INSERT TO authenticated WITH CHECK (public.has_church_role(church_id, 'church_admin'));
CREATE POLICY church_roles_update ON public.church_roles
  FOR UPDATE TO authenticated
  USING (public.has_church_role(church_id, 'church_admin'))
  WITH CHECK (public.has_church_role(church_id, 'church_admin'));
CREATE POLICY church_roles_delete ON public.church_roles
  FOR DELETE TO authenticated USING (public.has_church_role(church_id, 'church_admin'));

CREATE POLICY global_songs_public_read ON public.global_songs
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY global_songs_super_admin_insert ON public.global_songs
  FOR INSERT TO authenticated WITH CHECK (public.is_super_admin());
CREATE POLICY global_songs_super_admin_update ON public.global_songs
  FOR UPDATE TO authenticated
  USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());
CREATE POLICY global_songs_super_admin_delete ON public.global_songs
  FOR DELETE TO authenticated USING (public.is_super_admin());

GRANT SELECT ON public.churches, public.church_memberships,
  public.church_roster_people, public.church_roles TO authenticated;
GRANT UPDATE (name) ON public.churches TO authenticated;
GRANT UPDATE (display_name, instrument, voice) ON public.church_memberships TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.church_roster_people, public.church_roles TO authenticated;
GRANT SELECT ON public.global_songs TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.global_songs TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.services FROM authenticated;
REVOKE ALL ON public.services FROM anon;
GRANT SELECT ON public.services TO authenticated;
GRANT SELECT ON public.services TO anon;
REVOKE ALL ON public.church_invitations, public.super_admin_access, public.super_admin_users FROM anon, authenticated;
GRANT SELECT ON public.super_admin_users TO authenticated;

REVOKE ALL ON FUNCTION public.is_super_admin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_church_member(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.has_church_role(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.legacy_public_church_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.claim_super_admin_access() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_church(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_church_invitation(uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.accept_church_invitation(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.list_church_invitations(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_church_invitation(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.remove_church_member(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.import_global_songs(jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.import_church_roster(uuid, jsonb, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_church_service(uuid, date, jsonb, date, timestamptz) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_church_service(uuid, date, timestamptz) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_church_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_church_role(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.legacy_public_church_id() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_super_admin_access() TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_church(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_church_invitation(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_church_invitation(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_church_invitations(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_church_invitation(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_church_member(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.import_global_songs(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.import_church_roster(uuid, jsonb, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_church_service(uuid, date, jsonb, date, timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_church_service(uuid, date, timestamptz) TO authenticated;

-- Old clients must not keep writing with the pre-tenant global calendar RPC.
REVOKE ALL ON FUNCTION public.save_service(date, jsonb, date, timestamptz)
  FROM PUBLIC, anon, authenticated;
DO $$
BEGIN
  IF to_regprocedure('public.save_service_shared(date,jsonb,date,timestamptz)') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.save_service_shared(date,jsonb,date,timestamptz) FROM PUBLIC, anon, authenticated';
  END IF;
END
$$;

COMMIT;

-- After applying:
-- 1. Add the verified initial Super Admin email to public.super_admin_access using the SQL editor.
-- 2. Sign in with that verified email; the tenant context claims Super Admin access automatically.
-- 3. Regenerate Supabase TypeScript definitions and remove the temporary tenant schema adapter.
-- 4. Export the local repertory backup from the app and import it through the repertory interface.
