export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

// Preview mode (no Supabase project wired up): the auth gate is skipped and
// screens render mock data. Lets the design be reviewed with `npm run dev`
// and no backend — see docs/PROPOSAL.md phase 2.
export const isSupabaseConfigured = supabaseUrl !== "" && supabaseAnonKey !== "";
