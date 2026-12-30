-- Private first-party activity telemetry. No audio, key contents, URLs,
-- screen or device monitoring. Foreground usage only, approximate by 15s slots.
CREATE TABLE cfa_private.musician_activity (
 user_id uuid NOT NULL REFERENCES public.managed_musicians(user_id) ON DELETE CASCADE,
 slot timestamptz NOT NULL,
 session_id uuid NOT NULL,
 section text NOT NULL CHECK (section IN ('Calendario','Año completo','Repertorio','Convocados','Playback')),
 song text NOT NULL DEFAULT '' CHECK(char_length(song)<=160),
 seconds smallint NOT NULL CHECK(seconds BETWEEN 1 AND 15),
 PRIMARY KEY(user_id,slot)
);
CREATE INDEX musician_activity_slot_idx ON cfa_private.musician_activity(slot);
ALTER TABLE cfa_private.musician_activity ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cfa_private.musician_activity FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.record_musician_activity(p_section text,p_song text,p_seconds integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_session uuid; v_user uuid:=auth.uid(); v_now timestamptz:=clock_timestamp(); v_slot timestamptz;
BEGIN
 IF cfa_private.musician_status()<>'active' OR v_user IS NULL THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE='42501'; END IF;
 IF p_section NOT IN ('Calendario','Año completo','Repertorio','Convocados','Playback') OR p_seconds NOT BETWEEN 1 AND 15 OR char_length(COALESCE(p_song,''))>160 THEN
   RAISE EXCEPTION 'Actividad inválida' USING ERRCODE='22023';
 END IF;
 v_session:=(auth.jwt()->>'session_id')::uuid;
 IF v_session IS NULL THEN RAISE EXCEPTION 'Sesión inválida' USING ERRCODE='42501'; END IF;
 -- All tabs and devices for one user share the same server slot; retries
 -- cannot exceed 15 seconds of activity per user per slot.
 v_slot:=to_timestamp(floor(extract(epoch FROM v_now)/15)*15);
 INSERT INTO cfa_private.musician_activity(user_id,slot,session_id,section,song,seconds)
 VALUES(v_user,v_slot,v_session,p_section,COALESCE(p_song,''),p_seconds)
 ON CONFLICT(user_id,slot) DO UPDATE SET
 seconds=greatest(cfa_private.musician_activity.seconds,EXCLUDED.seconds),
 section=CASE WHEN EXCLUDED.seconds>cfa_private.musician_activity.seconds THEN EXCLUDED.section ELSE cfa_private.musician_activity.section END,
 song=CASE WHEN EXCLUDED.seconds>cfa_private.musician_activity.seconds THEN EXCLUDED.song ELSE cfa_private.musician_activity.song END;
 -- Roll data out after 90 days on active traffic. Report is also limited to 90 days.
 DELETE FROM cfa_private.musician_activity WHERE slot<v_now-interval '90 days';
END;
$$;
REVOKE ALL ON FUNCTION public.record_musician_activity(text,text,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.record_musician_activity(text,text,integer) TO authenticated;

CREATE FUNCTION public.owner_musician_activity(p_days integer DEFAULT 30)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb; cutoff timestamptz;
BEGIN
 IF cfa_private.musician_status()<>'legacy' OR NOT public.is_super_admin() THEN RAISE EXCEPTION 'Solo Owner' USING ERRCODE='42501'; END IF;
 IF p_days NOT BETWEEN 1 AND 90 THEN RAISE EXCEPTION 'Período inválido' USING ERRCODE='22023'; END IF;
 cutoff:=date_trunc('day',now() AT TIME ZONE 'America/Asuncion') AT TIME ZONE 'America/Asuncion' - make_interval(days=>p_days-1);
 SELECT jsonb_build_object(
   'musicians',COALESCE((SELECT jsonb_agg(to_jsonb(m)) FROM (
     SELECT mm.user_id,mm.display_name,mm.status,COALESCE(sum(a.seconds),0) AS active_seconds,
       COALESCE(sum(a.seconds) FILTER(WHERE a.song<>''),0) AS practice_seconds,
       count(DISTINCT a.session_id) sessions, count(DISTINCT (a.slot AT TIME ZONE 'America/Asuncion')::date) days,max(a.slot) last_active
     FROM public.managed_musicians mm LEFT JOIN cfa_private.musician_activity a ON a.user_id=mm.user_id AND a.slot>=cutoff
     GROUP BY mm.user_id,mm.display_name,mm.status ORDER BY active_seconds DESC,mm.display_name
    ) m),'[]'::jsonb),
   'detail',COALESCE((SELECT jsonb_agg(to_jsonb(d)) FROM (
     SELECT user_id,(slot AT TIME ZONE 'America/Asuncion')::date AS "day",section,song,sum(seconds) seconds,count(DISTINCT session_id) sessions
     FROM cfa_private.musician_activity WHERE slot>=cutoff
     GROUP BY user_id,"day",section,song ORDER BY "day" DESC,seconds DESC
    ) d),'[]'::jsonb)
 ) INTO result;
 RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.owner_musician_activity(integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.owner_musician_activity(integer) TO authenticated;
