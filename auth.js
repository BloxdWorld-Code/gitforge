sb.auth.onAuthStateChange((_event, session) => {
  appState.currentUser = session?.user || null;
  document.getElementById("auth-view").classList.toggle("hidden", !!appState.currentUser);
  document.getElementById("app-view").classList.toggle("hidden", !appState.currentUser);

  if (appState.currentUser) {
    const handle = appState.currentUser.email.split("@")[0];
    document.getElementById("nav-user").innerHTML = `
      <span class="text-gray-300">@${handle}</span>
      <button onclick="sb.auth.signOut()" class="bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] px-3 py-1 rounded text-xs">Sign Out</button>
    `;
    loadAllRepos().then(() => renderWelcomeDashboard());
  }
});

async function handleSignUp() {
  const email = document.getElementById("auth-email").value.trim();
  const password = document.getElementById("auth-pass").value;
  const { error } = await sb.auth.signUp({ email, password });
  document.getElementById("auth-status").textContent = error
    ? error.message
    : "Account created! Click Sign In (or check your email if confirmation is enabled).";
}

async function handleSignIn() {
  const email = document.getElementById("auth-email").value.trim();
  const password = document.getElementById("auth-pass").value;
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) document.getElementById("auth-status").textContent = error.message;
}
