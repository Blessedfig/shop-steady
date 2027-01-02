// Copy this file to config.js and fill in your Supabase project's values
// (Supabase > Project Settings > API). The publishable key is designed to be public:
// Row Level Security in supabase/setup.sql is what keeps data private.
// NEVER put a "service_role" or "secret" key in any file the browser loads.
window.DESK_CONFIG = {
  supabaseUrl: "https://YOUR-PROJECT-REF.supabase.co",
  supabaseKey: "sb_publishable_REPLACE_ME"
};

// Who answers a store that needs help with the app: the same public address as on the website. Every "Email us" in the
// app reads it from here (trial.js). Leave it empty and nothing is offered.
window.APP_HELP = { email: '' };
