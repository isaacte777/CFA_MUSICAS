import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json } from '@/integrations/supabase/types';

export type ChurchRole = 'church_admin' | 'musician';

type Table<Row, Insert = Partial<Row>, Update = Partial<Row>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

type ChurchRow = {
  id: string;
  name: string;
  slug: string;
  created_at: string;
  updated_at: string;
};

type MembershipRow = {
  id: string;
  church_id: string;
  user_id: string;
  email: string;
  role: ChurchRole;
  display_name: string;
  instrument: string;
  voice: string;
  created_at: string;
};

type RosterRow = { id: string; church_id: string; name: string; created_at: string };
type GlobalSongRow = {
  id: string;
  name: string;
  source: string;
  lead: string;
  base_key: string;
  link: string;
  lyrics: string;
  updated_at: string;
  updated_by: string | null;
  name_key: string;
  source_key: string;
};

type TenantPublic = Omit<Database['public'], 'Tables' | 'Functions'> & {
  Tables: Omit<Database['public']['Tables'], 'services'> & {
    services: Table<{
      church_id: string;
      service_date: string;
      content: Json;
      updated_at: string;
      updated_by: string | null;
    }>;
    churches: Table<ChurchRow>;
    church_memberships: Table<MembershipRow>;
    church_roster_people: Table<RosterRow & { repertoire_functions?: string[] | null }>;
    church_roles: Table<RosterRow>;
    global_songs: Table<GlobalSongRow>;
    global_song_review: Table<GlobalSongRow & {submission_source?: 'owner'|'creative';submitted_by?: string|null}>;
  };
  Functions: Database['public']['Functions'] & {
    list_public_services: {
      Args: { p_church_id: string | null; p_year: number };
      Returns: Array<{ content: Json; service_date: string; updated_at: string }>;
    };
    list_public_cfa_praise_team: { Args: never; Returns: Array<{ name: string; functions: string[] }> };
    claim_super_admin_access: { Args: never; Returns: boolean };
    is_super_admin: { Args: never; Returns: boolean };
    legacy_public_church_id: { Args: never; Returns: string };
    create_church: { Args: { p_name: string }; Returns: string };
    create_church_invitation: {
      Args: { p_church_id: string; p_email: string; p_role: ChurchRole };
      Returns: Array<{ token: string; expires_at: string }>;
    };
    accept_church_invitation: { Args: { p_token: string }; Returns: string };
    list_church_invitations: {
      Args: { p_church_id: string };
      Returns: Array<{ id: string; email: string; role: ChurchRole; expires_at: string; accepted_at: string | null; created_at: string }>;
    };
    cancel_church_invitation: { Args: { p_church_id: string; p_invitation_id: string }; Returns: boolean };
    remove_church_member: { Args: { p_church_id: string; p_user_id: string }; Returns: boolean };
    submit_creative_song: { Args: { p_name:string;p_source:string;p_lead:string;p_base_key:string;p_link:string;p_lyrics:string }; Returns:string };
    can_edit_creative_lyrics: { Args: Record<string, never>; Returns: boolean };
    save_creative_song_lyrics: { Args: { p_id: string; p_lyrics: string; p_expected_updated_at: number }; Returns: boolean };
    import_global_songs: { Args: { p_songs: Json }; Returns: number };
    stage_global_songs: { Args: { p_songs: Json }; Returns: number };
    approve_global_song_review: { Args: { p_id: string }; Returns: string };
    import_church_roster: { Args: { p_church_id: string; p_people: Json; p_roles: Json }; Returns: undefined };
    save_church_service: {
      Args: { p_church_id: string; p_date: string; p_content: Json; p_original_date?: string | null; p_expected_updated_at?: string | null };
      Returns: string;
    };
    delete_church_service: {
      Args: { p_church_id: string; p_date: string; p_expected_updated_at: string };
      Returns: boolean;
    };
    hide_past_services: {
      Args: { p_before_date: string; p_church_id: string | null };
      Returns: number;
    };
  };
};

export type TenantDatabase = Omit<Database, 'public'> & { public: TenantPublic };

/**
 * The generated Supabase schema stays untouched until the user applies the SQL
 * proposal. Keep the temporary schema extension at this single adapter boundary.
 */
export function withTenantSchema(client: SupabaseClient<Database>): SupabaseClient<TenantDatabase> {
  return client as unknown as SupabaseClient<TenantDatabase>;
}
