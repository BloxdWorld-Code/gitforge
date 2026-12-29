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

    const { data: created } = await sb
      .from("profiles")
      .insert({ id: user.id, username: chosen })
      .select()
      .single();
    profile = created || { id: user.id, username: chosen };
  }
  return profile;
}

sb.auth.onAuthStateChange(async (_event, session) => {
  appState.currentUser = session?.user || null;
  document.getElementById("auth-view").classList.toggle("hidden", !!appState.currentUser);
  document.getElementById("app-view").classList.toggle("hidden", !appState.currentUser);

  if (appState.currentUser) {
    appState.currentProfile = await ensureProfile(appState.currentUser);
    const uname = appState.currentProfile.username;
    document.getElementById("nav-user").innerHTML = `
      <a href="#users/${uname}" class="gh-user-pill">@${uname}</a>
      <button onclick="sb.auth.signOut()" class="gh-btn gh-btn-sm">Sign out</button>
    `;
    await loadAllRepos();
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
    document.getElementById("auth-status").textContent = "Please enter a valid username (at least 2 letters/numbers).";
    return;
  }

  const { data: taken } = await sb.from("profiles").select("username").eq("username", username).maybeSingle();
  if (taken) {
    document.getElementById("auth-status").textContent = "That @username is already taken.";
    return;
  }

  const { data, error } = await sb.auth.signUp({
    email,
    password,
    options: { data: { username } }
  });

  if (error) {
    document.getElementById("auth-status").textContent = error.message;
  } else if (data.user && !data.session) {
    document.getElementById("auth-status").textContent = "Account created! Check your email to confirm, then sign in.";
  }
}

async function handleSignIn() {
  const email = document.getElementById("auth-email").value.trim();
  const password = document.getElementById("auth-pass").value;
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) document.getElementById("auth-status").textContent = error.message;
}
