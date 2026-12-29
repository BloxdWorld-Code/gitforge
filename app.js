function navigateTo(route) {
  window.location.hash = route ? `#${route}` : "";
  handleRoute();
}

window.addEventListener("hashchange", () => {
  if (appState.currentUser) handleRoute();
});

async function handleRoute() {
  const hash = window.location.hash.replace(/^#\/?/, "");

  // Route 1: #repos/<username>/<repo-name>
  if (hash.startsWith("repos/")) {
    const parts = hash.split("/");
    if (parts[1] && parts[2]) {
      activeFile = null;
      isEditingFile = false;
      await openRepoBySlug(parts[1], parts[2]);
      return;
    }
  }

  // Route 2: #users/<username>
  if (hash.startsWith("users/")) {
    const username = hash.split("/")[1];
    if (username) {
      appState.currentRepo = null;
      activeFile = null;
      isEditingFile = false;
      await renderUserProfile(username);
      return;
    }
  }

  // Default Route: Home Feed
  appState.currentRepo = null;
  activeFile = null;
  isEditingFile = false;
  renderWelcomeDashboard();
}

function goHome() {
  navigateTo("");
}

function switchTab(tab) {
  appState.currentTab = tab;
  activeFile = null;
  isEditingFile = false;
  renderRepoView();
}

function renderRepoCard(r) {
  return `
    <div class="gh-repo-card">
      <div>
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
          <div>
            <a href="#users/${r.owner_username}" style="font-weight:500;">${r.owner_username}</a>
            <span style="color:var(--fg-muted);">/</span>
            <a href="#repos/${r.owner_username}/${r.name}" style="font-weight:700;">${r.name}</a>
          </div>
          <span class="gh-badge">${r.is_public ? "Public" : "Private"}</span>
        </div>
        ${
          r.forked_from_slug
            ? `<div class="gh-muted" style="font-size:11px; margin-top:2px;">Forked from <a href="#repos/${r.forked_from_slug}">${r.forked_from_slug}</a></div>`
            : ""
        }
        <p class="gh-muted" style="margin:10px 0 14px;">${r.description || "No description provided."}</p>
      </div>
      <div class="gh-muted" style="font-size:12px; display:flex; align-items:center; gap:14px;">
        <span><span class="gh-dot"></span>Code</span>
        <span>⭐ ${r.stars_count || 0}</span>
      </div>
    </div>
  `;
}

function renderWelcomeDashboard() {
  document.title = "GitForge — Dashboard";
  document.getElementById("workspace").innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; flex-wrap:wrap; gap:8px;">
      <h2 style="font-size:18px; font-weight:600;">Home</h2>
      <a href="#users/${appState.currentProfile.username}" class="gh-btn gh-btn-sm">View your profile (@${appState.currentProfile.username})</a>
    </div>
    <p class="gh-muted" style="margin-bottom:14px;">Explore repositories across GitForge or click any username/repo link to share direct URLs.</p>
    <div class="gh-grid-2">
      ${appState.allRepos.map(renderRepoCard).join("")}
    </div>
  `;
}

async function renderUserProfile(username) {
  document.title = `@${username} — GitForge`;
  const { data: profile } = await sb.from("profiles").select("*").eq("username", username).maybeSingle();
  const { data: userRepos } = await sb
    .from("repos")
    .select("*")
    .eq("owner_username", username)
    .order("created_at", { ascending: false });

  if (!profile) {
    document.getElementById("workspace").innerHTML = `
      <div class="gh-card"><div class="gh-card-body"><h2>404 — User not found</h2><p class="gh-muted">No user named <code>@${username}</code> exists.</p></div></div>
    `;
    return;
  }

  const repos = userRepos || [];
  const totalStars = repos.reduce((sum, r) => sum + (r.stars_count || 0), 0);

  document.getElementById("workspace").innerHTML = `
    <div class="gh-profile-header">
      <div class="gh-avatar">${username[0].toUpperCase()}</div>
      <div>
        <h1 style="font-size:22px; font-weight:700;">@${username}</h1>
        <p class="gh-muted" style="margin:4px 0 8px;">${profile.bio || "Building on GitForge"}</p>
        <div class="gh-muted" style="font-size:12px;">
          📘 <strong>${repos.length}</strong> repositories &nbsp;•&nbsp; ⭐ <strong>${totalStars}</strong> total stars
        </div>
      </div>
    </div>

    <h3 style="font-size:15px; font-weight:600; margin-bottom:10px;">Repositories</h3>
    <div class="gh-grid-2">
      ${repos.length === 0 ? `<p class="gh-muted">No public repositories yet.</p>` : repos.map(renderRepoCard).join("")}
    </div>
  `;
}

async function renderRepoView() {
  const repo = appState.currentRepo;
  if (!repo) return;
  document.title = `${repo.owner_username}/${repo.name} — GitForge`;
  const isOwner = appState.currentUser.id === repo.owner_id;

  const [{ data: files }, { data: issues }, { data: prs }, { data: commits }, { data: myStar }] = await Promise.all([
    sb.from("repo_files").select("*").eq("repo_id", repo.id).order("path"),
    sb.from("issues").select("*").eq("repo_id", repo.id).order("created_at", { ascending: false }),
    sb.from("pull_requests").select("*").eq("target_repo_id", repo.id).order("created_at", { ascending: false }),
    sb.from("commits").select("*").eq("repo_id", repo.id).order("created_at", { ascending: false }),
    sb.from("repo_stars").select("repo_id").eq("repo_id", repo.id).eq("user_id", appState.currentUser.id).maybeSingle()
  ]);

  const safeFiles = files || [];
  const safeIssues = issues || [];
  const safePrs = prs || [];
  const safeCommits = commits || [];
  const openIssues = safeIssues.filter((i) => i.status === "open").length;
  const openPrs = safePrs.filter((p) => p.status === "open").length;

  let bodyHtml = "";
  if (appState.currentTab === "code") bodyHtml = renderCodeTab(safeFiles, isOwner);
  if (appState.currentTab === "issues") bodyHtml = renderIssuesTab(safeIssues);
  if (appState.currentTab === "prs") bodyHtml = renderPullRequestsTab(safePrs, isOwner);
  if (appState.currentTab === "commits") bodyHtml = renderCommitsTab(safeCommits);

  document.getElementById("workspace").innerHTML = `
    <div class="gh-repo-top">
      <div class="gh-repo-title-row">
        <div>
          <div class="gh-repo-title">
            📘 <a href="#users/${repo.owner_username}">${repo.owner_username}</a>
            <span>/</span>
            <a href="#repos/${repo.owner_username}/${repo.name}" onclick="closeFileView()"><strong>${repo.name}</strong></a>
            <span class="gh-badge">${repo.is_public ? "Public" : "Private"}</span>
          </div>
          ${
            repo.forked_from_slug
              ? `<div class="gh-muted" style="font-size:12px; margin-top:2px;">forked from <a href="#repos/${repo.forked_from_slug}">${repo.forked_from_slug}</a></div>`
              : ""
          }
          <p class="gh-muted" style="margin-top:6px;">${repo.description || ""}</p>
        </div>

        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button onclick="toggleStarRepo()" class="gh-btn gh-btn-sm">
            ${myStar ? "★ Starred" : "☆ Star"} (${repo.stars_count || 0})
          </button>
          <button onclick="forkRepo()" class="gh-btn gh-btn-sm">🍴 Fork</button>
          ${isOwner ? `<button onclick="deleteRepo()" class="gh-btn gh-btn-danger gh-btn-sm">Delete</button>` : ""}
        </div>
      </div>

      <div class="gh-tabs">
        <button onclick="switchTab('code')" class="gh-tab ${appState.currentTab === "code" ? "active" : ""}">&lt;/&gt; Code (${safeFiles.length})</button>
        <button onclick="switchTab('issues')" class="gh-tab ${appState.currentTab === "issues" ? "active" : ""}">🟢 Issues (${openIssues})</button>
        <button onclick="switchTab('prs')" class="gh-tab ${appState.currentTab === "prs" ? "active" : ""}">🔀 Pull Requests (${openPrs})</button>
        <button onclick="switchTab('commits')" class="gh-tab ${appState.currentTab === "commits" ? "active" : ""}">🕒 Commits (${safeCommits.length})</button>
      </div>
    </div>
    ${bodyHtml}
  `;
}
