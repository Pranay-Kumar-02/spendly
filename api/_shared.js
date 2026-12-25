// Settings of the server function. Both values are public.
export const DATABASE = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "https://qxxojctvzcvnqeaxevdw.supabase.co";
export const PUBLIC_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF4eG9qY3R2emN2bnFlYXhldmR3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc0Mjg2OTQsImV4cCI6MjEwMzAwNDY5NH0.zlodfz7yuNLF5eQKXA_9sRfrOiOWcbsQvwysMua0RIk";
