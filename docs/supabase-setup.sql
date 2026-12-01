-- =====================================================================
-- CONFIGURACIÓN COMPLETA DE SUPABASE PARA CFA MÚSICAS (Idempotente)
-- Ejecuta este script en el SQL Editor de tu proyecto de Supabase
-- =====================================================================

-- 1. Enum y Roles
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('admin');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE(user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;

DROP POLICY IF EXISTS own_roles ON public.user_roles;
CREATE POLICY own_roles ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());

-- 2. Tabla de acceso de administradores por correo
CREATE TABLE IF NOT EXISTS public.admin_access (
  email text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.admin_access TO authenticated;
GRANT ALL ON public.admin_access TO service_role;
ALTER TABLE public.admin_access ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS admins_read_access ON public.admin_access;
CREATE POLICY admins_read_access ON public.admin_access FOR SELECT TO authenticated USING(public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS admins_add_access ON public.admin_access;
CREATE POLICY admins_add_access ON public.admin_access FOR INSERT TO authenticated WITH CHECK(public.has_role(auth.uid(), 'admin'));

INSERT INTO public.admin_access (email) VALUES ('cfaartes@gmail.com') ON CONFLICT DO NOTHING;

-- 3. Tabla de servicios (Calendario)
CREATE TABLE IF NOT EXISTS public.services (
  service_date date PRIMARY KEY,
  content jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
GRANT SELECT ON public.services TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.services TO authenticated;
GRANT ALL ON public.services TO service_role;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS public_calendar ON public.services;
CREATE POLICY public_calendar ON public.services FOR SELECT TO anon, authenticated USING(true);

DROP POLICY IF EXISTS admins_insert_services ON public.services;
CREATE POLICY admins_insert_services ON public.services FOR INSERT TO authenticated WITH CHECK(public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS admins_update_services ON public.services;
CREATE POLICY admins_update_services ON public.services FOR UPDATE TO authenticated USING(public.has_role(auth.uid(), 'admin')) WITH CHECK(public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS admins_delete_services ON public.services;
CREATE POLICY admins_delete_services ON public.services FOR DELETE TO authenticated USING(public.has_role(auth.uid(), 'admin'));

-- 4. Funciones de administración y guardado atómico
CREATE OR REPLACE FUNCTION public.claim_admin_access()
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE verified_email text;
BEGIN
  SELECT lower(email) INTO verified_email FROM auth.users WHERE id = auth.uid() AND email_confirmed_at IS NOT NULL;
  IF verified_email IS NULL THEN RETURN false; END IF;
  IF EXISTS(SELECT 1 FROM public.admin_access WHERE lower(email) = verified_email) THEN
    INSERT INTO public.user_roles(user_id, role) VALUES(auth.uid(), 'admin') ON CONFLICT DO NOTHING;
    RETURN true;
  END IF;
  RETURN public.has_role(auth.uid(), 'admin');
END $$;
REVOKE ALL ON FUNCTION public.claim_admin_access() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_admin_access() TO authenticated;

CREATE OR REPLACE FUNCTION public.revoke_admin_access(target_email text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Acceso denegado'; END IF;
  IF EXISTS(SELECT 1 FROM auth.users WHERE id = auth.uid() AND lower(email) = lower(target_email)) THEN RAISE EXCEPTION 'No puedes quitar tu propio acceso'; END IF;
  DELETE FROM public.user_roles WHERE user_id IN (SELECT id FROM auth.users WHERE lower(email) = lower(target_email)) AND role = 'admin';
  DELETE FROM public.admin_access WHERE email = lower(target_email);
END $$;
REVOKE ALL ON FUNCTION public.revoke_admin_access(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.revoke_admin_access(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.save_service(_date date, _content jsonb, _original_date date DEFAULT NULL, _expected_updated_at timestamptz DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE current_version timestamptz;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Acceso denegado'; END IF;
  IF _original_date IS NOT NULL THEN
    SELECT updated_at INTO current_version FROM public.services WHERE service_date = _original_date FOR UPDATE;
    IF FOUND AND _expected_updated_at IS NOT NULL AND current_version <> _expected_updated_at THEN
      RAISE EXCEPTION 'La lista cambió. Vuelve a abrirla antes de guardar.';
    END IF;
  END IF;
  IF _original_date IS NOT NULL THEN
    UPDATE public.services SET service_date = _date, content = _content, updated_at = clock_timestamp(), updated_by = auth.uid() WHERE service_date = _original_date;
  ELSE
    INSERT INTO public.services(service_date, content, updated_at, updated_by) VALUES(_date, _content, clock_timestamp(), auth.uid())
    ON CONFLICT (service_date) DO UPDATE SET content = _content, updated_at = clock_timestamp(), updated_by = auth.uid();
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.save_service(date, jsonb, date, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_service(date, jsonb, date, timestamptz) TO authenticated;
