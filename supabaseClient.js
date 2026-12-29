const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = window.GITFORGE_CONFIG;
window.sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

window.appState = {
  currentUser: null,
  currentProfile: null,
  allRepos: [],
  currentRepo: null,
  currentTab: "code"
};
