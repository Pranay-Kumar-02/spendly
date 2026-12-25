// Settings of the server functions. The AI key is read here, on the server, and never reaches a browser.
export const DATABASE = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "https://qxxojctvzcvnqeaxevdw.supabase.co";
export const PUBLIC_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF4eG9qY3R2emN2bnFlYXhldmR3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc0Mjg2OTQsImV4cCI6MjEwMzAwNDY5NH0.zlodfz7yuNLF5eQKXA_9sRfrOiOWcbsQvwysMua0RIk";
export const ai = () => ({
  key: process.env.AI_API_KEY,
  base: process.env.AI_BASE_URL || "https://openrouter.ai/api/v1",
  model: process.env.AI_MODEL || "openrouter/free",
});
