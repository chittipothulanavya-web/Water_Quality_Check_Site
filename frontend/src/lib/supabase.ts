import { createClient, type User } from '@supabase/supabase-js';
import type { PredictRequest, PredictResponse, ScanRecord, UserProfile } from '../types';

function normalizeSupabaseUrl(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/\/rest\/v1\/?$/i, '')
    .replace(/\/+$/, '');
}

const supabaseUrl = normalizeSupabaseUrl(import.meta.env.VITE_SUPABASE_URL as string | undefined);
const supabaseAnonKey = (
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? ''
).trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

interface ProfileRow {
  id: string;
  email: string;
  full_name: string;
  role: string;
  organization: string;
}

interface WaterScanRow {
  id: string;
  user_id: string;
  label: string;
  source: 'live' | 'demo';
  request_payload: PredictRequest;
  response_payload: PredictResponse;
  created_at: string;
}

function buildFallbackProfile(user: User): UserProfile {
  const email = user.email ?? 'operator@aquasense.local';
  const metaName =
    typeof user.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()
      ? user.user_metadata.full_name.trim()
      : email.split('@')[0].replace(/[._-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const metaOrg =
    typeof user.user_metadata?.organization === 'string' && user.user_metadata.organization.trim()
      ? user.user_metadata.organization.trim()
      : 'AquaSense Field Lab';

  return {
    name: metaName,
    email,
    role: 'Water Quality Operator',
    organization: metaOrg,
  };
}

export async function fetchOrCreateProfile(user: User): Promise<UserProfile> {
  if (!supabase) return buildFallbackProfile(user);

  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, full_name, role, organization')
    .eq('id', user.id)
    .maybeSingle<ProfileRow>();

  if (error) {
    throw error;
  }

  if (data) {
    return {
      name: data.full_name || buildFallbackProfile(user).name,
      email: data.email || user.email || '',
      role: data.role || 'Water Quality Operator',
      organization: data.organization || 'AquaSense Field Lab',
    };
  }

  const fallback = buildFallbackProfile(user);
  const { error: insertError } = await supabase.from('profiles').insert({
    id: user.id,
    email: fallback.email,
    full_name: fallback.name,
    role: fallback.role,
    organization: fallback.organization,
  });

  if (insertError) {
    throw insertError;
  }

  return fallback;
}

export async function updateUserProfile(userId: string, profile: UserProfile): Promise<void> {
  if (!supabase) return;

  const { error } = await supabase
    .from('profiles')
    .update({
      full_name: profile.name,
      role: profile.role,
      organization: profile.organization,
    })
    .eq('id', userId);

  if (error) throw error;
}

export async function fetchUserScans(userId: string): Promise<ScanRecord[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('water_scans')
    .select('id, user_id, label, source, request_payload, response_payload, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(200)
    .returns<WaterScanRow[]>();

  if (error) throw error;

  return (data ?? []).map((row) => ({
    id: row.id,
    timestamp: row.created_at,
    label: row.label,
    source: row.source,
    request: row.request_payload,
    response: row.response_payload,
  }));
}

export async function insertUserScan(
  userId: string,
  scan: Omit<ScanRecord, 'id'>
): Promise<ScanRecord> {
  if (!supabase) {
    throw new Error('Supabase client is not configured.');
  }

  const { data, error } = await supabase
    .from('water_scans')
    .insert({
      user_id: userId,
      label: scan.label,
      source: scan.source,
      temp: scan.response.main_measured.temp,
      tds: scan.response.main_measured.tds,
      ec_input: scan.request.ec,
      ph: scan.response.main_measured.ph,
      best_suitable_use: scan.response.best_suitable_use,
      is_usable: scan.response.is_usable,
      led_alert: scan.response.led_alert,
      wqi_primary: scan.response.main_measured.wqi_primary,
      reason: scan.response.reason,
      request_payload: scan.request,
      response_payload: scan.response,
    })
    .select('id, user_id, label, source, request_payload, response_payload, created_at')
    .single<WaterScanRow>();

  if (error) throw error;

  return {
    id: data.id,
    timestamp: data.created_at,
    label: data.label,
    source: data.source,
    request: data.request_payload,
    response: data.response_payload,
  };
}

export async function deleteUserScan(userId: string, scanId: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('water_scans')
    .delete()
    .eq('id', scanId)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function clearUserScans(userId: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('water_scans').delete().eq('user_id', userId);
  if (error) throw error;
}
