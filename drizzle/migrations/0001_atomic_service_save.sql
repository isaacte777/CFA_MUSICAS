CREATE FUNCTION public.save_service(_date date, _content jsonb, _original_date date DEFAULT NULL, _expected_updated_at timestamptz DEFAULT NULL) RETURNS timestamptz LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE current_version timestamptz; next_version timestamptz := clock_timestamp();
BEGIN
 IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Acceso denegado'; END IF;
 IF _original_date IS NOT NULL THEN
  SELECT updated_at INTO current_version FROM public.services WHERE service_date=_original_date FOR UPDATE;
  IF NOT FOUND OR current_version IS DISTINCT FROM _expected_updated_at THEN RAISE EXCEPTION 'La lista cambió. Ciérrala y vuelve a abrirla antes de guardar.'; END IF;
  IF _date = _original_date THEN
   UPDATE public.services SET content=_content,updated_at=next_version,updated_by=auth.uid() WHERE service_date=_original_date;
   RETURN next_version;
  END IF;
 END IF;
 INSERT INTO public.services(service_date,content,updated_at,updated_by) VALUES(_date,_content,next_version,auth.uid());
 IF _original_date IS NOT NULL THEN DELETE FROM public.services WHERE service_date=_original_date; END IF;
 RETURN next_version;
END $$;
REVOKE ALL ON FUNCTION public.save_service(date,jsonb,date,timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_service(date,jsonb,date,timestamptz) TO authenticated;