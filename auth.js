let isSignUpMode = false;

function toggleAuthMode(e) {
  if (e) e.preventDefault();
  isSignUpMode = !isSignUpMode;
  document.getElementById("username-field-wrap").classList.toggle("hidden", !isSignUpMode);
  document.getElementById("auth-title").textContent = isSignUpMode ? "Create your GitForge account" : "Sign in to GitForge";
  document.getElementById("auth-toggle-link").textContent = isSignUpMode
    ? "Already have an account? Sign in →"
    : "New to GitForge? Pick a username & sign up →";
}

async function ensureProfile(user) {
  let { data: profile } = await sb.from("profiles").select("*").eq("id", user.id).single();
  if (!profile) {
    const chosen =
      user.user_metadata?.username ||
      document.getElementById("auth-username")?.value.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "") ||
      "user_" + user.id.slice(0, 6);
    const { data: created } = await sb.from("profiles").insert({ id: user.id, username: chosen }).select().single();
    profile = created || { id: user.id, username: chosen, bio: "", website: "", pinned_repo_ids: [] };
  }
  return profile;
}

async function refreshNavbar() {
  const uname = appState.currentProfile.username;
  const { data: unread } = await sb
    .from("notifications")
    .select("id")
    .eq("recipient_username", uname)
    .eq("is_read", false);
  const count = (unread || []).length;

  document.getElementById("nav-user").innerHTML = `
    <a href="#notifications" class="gh-btn gh-btn-sm" title="Notifications">
      🔔 ${count > 0 ? `<strong style="color:#cf222e;">${count}</strong>` : "0"}
    </a>
    <a href="#users/${uname}" class="gh-user-pill">@${uname}</a>
    <button onclick="sb.auth.signOut()" class="gh-btn gh-btn-sm">Sign out</button>
  `;
}

async function loadUserOrgs() {
  const uname = appState.currentProfile.username;
  const { data } = await sb.from("org_members").select("org_name").eq("username", uname);
  appState.userOrgs = (data || []).map((m) => m.org_name);

  const select = document.getElementById("new-repo-owner");
  if (select) {
    select.innerHTML = [
      `<option value="user:${uname}">@${uname} (Personal)</option>`,
      ...appState.userOrgs.map((o) => `<option value="org:${o}">🏢 ${o} (Organization)</option>`)
    ].join("");
  }
}

sb.auth.onAuthStateChange(async (_event, session) => {
  appState.currentUser = session?.user || null;
  document.getElementById("auth-view").classList.toggle("hidden", !!appState.currentUser);
  document.getElementById("app-view").classList.toggle("hidden", !appState.currentUser);

  if (appState.currentUser) {
    appState.currentProfile = await ensureProfile(appState.currentUser);
    await Promise.all([refreshNavbar(), loadUserOrgs(), loadAllRepos()]);
    handleRoute();
  }
});

async function handleSignUp() {
  if (!isSignUpMode) {
    toggleAuthMode();
    document.getElementById("auth-status").textContent = "Pick a public @username above, then click Create account.";
    return;
  }
  const username = document.getElementById("auth-username").value.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
  const email = document.getElementById("auth-email").value.trim();
  const password = document.getElementById("auth-pass").value;

  if (!username || username.length < 2) {
    document.getElementById("auth-status").textContent = "Username must be at least 2 characters.";
    return;
  }
  const { data: taken } = await sb.from("profiles").select("username").eq("username", username).maybeSingle();
  if (taken) {
    document.getElementById("auth-status").textContent = "That @username is already taken.";
    return;
  }
  const { data, error } = await sb.auth.signUp({ email, password, options: { data: { username } } });
  if (error) document.getElementById("auth-status").textContent = error.message;
  else if (data.user && !data.session) document.getElementById("auth-status").textContent = "Check your email to confirm, then sign in.";
}

async function handleSignIn() {
  const email = document.getElementById("auth-email").value.trim();
  const password = document.getElementById("auth-pass").value;
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) document.getElementById("auth-status").textContent = error.message;
}
