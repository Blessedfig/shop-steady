// Supabase project "shop-steady". The publishable key is designed to be public:
// Row Level Security in supabase/setup.sql is what keeps data private.
// NEVER put a "service_role" or "secret" key in any file the browser loads.
window.DESK_CONFIG = {
  supabaseUrl: "https://rtgpxuiwcdfdpnepfnoy.supabase.co",
  supabaseKey: "sb_publishable_lwwKrczqNXcR-E1pFlUM3w_Gk2Sn889"
};

// Who answers a store that needs help with the app: the same public address as on the website. Every "Email us" in the
// app reads it from here (trial.js). Leave it empty and nothing is offered.
window.APP_HELP = { email: 'owner@theblessedfigtree.com' };
