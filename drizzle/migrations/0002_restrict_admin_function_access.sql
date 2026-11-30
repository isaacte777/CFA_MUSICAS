REVOKE EXECUTE ON FUNCTION public.has_role(uuid,public.app_role) FROM anon;
REVOKE EXECUTE ON FUNCTION public.claim_admin_access() FROM anon;
REVOKE EXECUTE ON FUNCTION public.revoke_admin_access(text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.save_service(date,jsonb,date,timestamptz) FROM anon;