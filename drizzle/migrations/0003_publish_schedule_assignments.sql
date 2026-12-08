DO $migration$
DECLARE
  existing_policy record;
BEGIN
  FOR existing_policy IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'services'
      AND cmd IN ('SELECT', 'ALL')
  LOOP
    EXECUTE format('DROP POLICY %I ON public.services', existing_policy.policyname);
  END LOOP;
END
$migration$;

ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;

CREATE POLICY services_admin_read
ON public.services
FOR SELECT
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin')
  OR public.is_super_admin()
  OR (
    church_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.church_memberships AS membership
      WHERE membership.church_id = services.church_id
        AND membership.user_id = auth.uid()
        AND membership.role = 'church_admin'
    )
  )
);

REVOKE SELECT ON TABLE public.services FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.services TO authenticated;

CREATE OR REPLACE FUNCTION public.list_public_services(p_year integer, p_church_id uuid DEFAULT NULL)
RETURNS TABLE(service_date date, content jsonb, updated_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT
    service.service_date,
    CASE
      WHEN public.has_role(auth.uid(), 'admin')
        OR public.is_super_admin()
        OR (
          service.church_id IS NOT NULL
          AND EXISTS (
            SELECT 1
            FROM public.church_memberships AS membership
            WHERE membership.church_id = service.church_id
              AND membership.user_id = auth.uid()
              AND membership.role = 'church_admin'
          )
        )
      THEN service.content
      ELSE jsonb_set(
        jsonb_set(
          jsonb_set(
            service.content,
            '{roles}',
            CASE
              WHEN COALESCE((service.content->>'publishRoles')::boolean, false)
              THEN COALESCE(service.content->'roles', '[]'::jsonb)
              ELSE COALESCE(
                (
                  SELECT jsonb_agg(
                    jsonb_set(role.value, '{person}', '""'::jsonb, true)
                    ORDER BY role.ordinality
                  )
                  FROM jsonb_array_elements(COALESCE(service.content->'roles', '[]'::jsonb))
                    WITH ORDINALITY AS role(value, ordinality)
                ),
                '[]'::jsonb
              )
            END,
            true
          ),
          '{voces}',
          CASE
            WHEN COALESCE((service.content->>'publishVoices')::boolean, false)
            THEN COALESCE(service.content->'voces', '[]'::jsonb)
            ELSE '[]'::jsonb
          END,
          true
        ),
        '{sections}',
        CASE
          WHEN COALESCE((service.content->>'publishVoices')::boolean, false)
          THEN COALESCE(service.content->'sections', '[]'::jsonb)
          ELSE COALESCE(
            (
              SELECT jsonb_agg(
                jsonb_set(
                  section.value,
                  '{songs}',
                  COALESCE(
                    (
                      SELECT jsonb_agg(
                        jsonb_set(song.value, '{lead}', '""'::jsonb, true)
                        ORDER BY song.ordinality
                      )
                      FROM jsonb_array_elements(COALESCE(section.value->'songs', '[]'::jsonb))
                        WITH ORDINALITY AS song(value, ordinality)
                    ),
                    '[]'::jsonb
                  ),
                  true
                )
                ORDER BY section.ordinality
              )
              FROM jsonb_array_elements(COALESCE(service.content->'sections', '[]'::jsonb))
                WITH ORDINALITY AS section(value, ordinality)
            ),
            '[]'::jsonb
          )
        END,
        true
      )
    END AS content,
    service.updated_at
  FROM public.services AS service
  WHERE EXTRACT(YEAR FROM service.service_date)::integer = p_year
    AND service.church_id IS NOT DISTINCT FROM p_church_id
  ORDER BY service.service_date
  LIMIT 366;
$function$;

REVOKE ALL ON FUNCTION public.list_public_services(integer, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_public_services(integer, uuid) TO anon, authenticated;
