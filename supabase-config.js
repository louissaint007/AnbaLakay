// Isolated staging candidate: Vercel rewrites this path to /api/staging-config.
// A static server outside the approved preview must not accidentally use production.
const SUPABASE_URL='https://unconfigured.invalid';
const SUPABASE_PUBLISHABLE_KEY='unconfigured';
