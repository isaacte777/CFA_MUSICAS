-- Avisos para todos los visitantes, gestionados por Super Admins.
-- Ejecutar una vez en la base de datos (requiere docs/multi-tenant-supabase.sql: usa public.is_super_admin()).

CREATE TABLE IF NOT EXISTS public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 160),
  body text NOT NULL CHECK (length(body) <= 4000),
  display_mode text NOT NULL DEFAULT 'once' CHECK (display_mode IN ('once', 'times', 'always')),
  max_views integer NOT NULL DEFAULT 1 CHECK (max_views BETWEEN 1 AND 100),
  active boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.announcements TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.announcements TO authenticated;
GRANT ALL ON public.announcements TO service_role;

ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone reads active announcements" ON public.announcements;
CREATE POLICY "Anyone reads active announcements" ON public.announcements
  FOR SELECT TO anon, authenticated USING (active);

DROP POLICY IF EXISTS "Super admins read all announcements" ON public.announcements;
CREATE POLICY "Super admins read all announcements" ON public.announcements
  FOR SELECT TO authenticated USING (public.is_super_admin());

DROP POLICY IF EXISTS "Super admins create announcements" ON public.announcements;
CREATE POLICY "Super admins create announcements" ON public.announcements
  FOR INSERT TO authenticated WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "Super admins update announcements" ON public.announcements;
CREATE POLICY "Super admins update announcements" ON public.announcements
  FOR UPDATE TO authenticated USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "Super admins delete announcements" ON public.announcements;
CREATE POLICY "Super admins delete announcements" ON public.announcements
  FOR DELETE TO authenticated USING (public.is_super_admin());
