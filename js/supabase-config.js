export const SUPABASE_URL = "https://ajatxappmpaclduiqkjw.supabase.co";
export const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFqYXR4YXBwbXBhY2xkdWlxa2p3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcyODYxMDcsImV4cCI6MjA5Mjg2MjEwN30.0TesxxyeYrhiHgwFzjdyPDJmMC6TKfWVPERCsvXXfSA";

export function isSupabaseConfigured() {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}
