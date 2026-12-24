// Supabase project "shop-steady". The publishable key is designed to be public:
// Row Level Security in supabase/setup.sql is what keeps data private.
// NEVER put a "service_role" or "secret" key in any file the browser loads.
window.DESK_CONFIG = {
  supabaseUrl: "https://rtgpxuiwcdfdpnepfnoy.supabase.co",
  supabaseKey: "sb_publishable_lwwKrczqNXcR-E1pFlUM3w_Gk2Sn889"
};
// Where stores pay for the app (supabase/functions/billing, docs/BILLING.md). One address for every store, so it stays
// here even when stores.js points the app at another store's database.
window.STUBE_BILLING = "https://rtgpxuiwcdfdpnepfnoy.supabase.co/functions/v1/billing";
