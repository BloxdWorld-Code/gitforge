const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = window.GITFORGE_CONFIG;
window.sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

window.appState = {
  currentUser: null,
  currentProfile: null,
  userOrgs: [],
  allRepos: [],
  currentRepo: null,
  currentBranch: "main",
  currentFolder: "",
  currentTab: "code"
};

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("gitforge-theme", theme);
  const btn = document.getElementById("theme-toggle-btn");
  const prism = document.getElementById("prism-theme");
  if (btn) btn.textContent = theme === "dark" ? "☀️ Light" : "🌙 Dark";
  if (prism) {
    prism.href =
      theme === "dark"
        ? "https://cdn.jsdelivr.net/npm/prismjs@1.29.0/themes/prism-tomorrow.min.css"
        : "https://cdn.jsdelivr.net/npm/prismjs@1.29.0/themes/prism.min.css";
        
       
  }
}

function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme") || "light";
  applyTheme(current === "light" ? "dark" : "light");
}

applyTheme(localStorage.getItem("gitforge-theme") || "light");

async function notifyUser(recipientUsername, message, link) {
  if (!recipientUsername || recipientUsername === appState.currentProfile?.username) return;
  await sb.from("notifications").insert({
    recipient_username: recipientUsername,
    actor_username: appState.currentProfile.username,
    message,
    link
  });
}
