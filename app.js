function goHome() {
  appState.currentRepo = null;
  renderWelcomeDashboard();
}

function switchTab(tab) {
  appState.currentTab = tab;
  renderRepoView();
}

function renderWelcomeDashboard() {
  document.getElementById("workspace").innerHTML = `
    <div class="gh-card">
      <div class="gh-card-header">Home — Public &amp; Personal Repositories</div>
      <div class="gh-card-body">
        <p class="gh-muted">Welcome back, <strong>@${appState.currentProfile.username}</strong>. Create a repository on the left or explore projects below.</p>
        <div class="gh-grid-2">
          ${appState.allRepos
            .map(
              (r) => `
            <div onclick="openRepoById('${r.id}')" class="gh-repo-card">
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <strong style="color:var(--accent-fg);">${r.owner_username}/${r.name}</strong>
                <span class="gh-badge">${r.is_public ? "Public" : "Private"}</span>
              </div>
              <p class="gh-muted" style="margin:8px 0;">${r.description || "No description"}</p>
              <div class="gh-muted" style="font-size:12px;">⭐ ${r.stars_count || 0}</div>
            </div>`
            )
            .join("")}
        </div>
      </div>
    </div>
  `;
}

async function renderRepoView() {
  const repo = appState.currentRepo;
  const isOwner = appState.currentUser.id === repo.owner_id;

  const [{ data: files }, { data: issues }, { data: prs }, { data: commits }] = await Promise.all([
    sb.from("repo_files").select("*").eq("repo_id", repo.id).order("path"),
    sb.from("issues").select("*").eq("repo_id", repo.id).order("created_at", { ascending: false }),
    sb.from("pull_requests").select("*").eq("target_repo_id", repo.id).order("created_at", { ascending: false }),
    sb.from("commits").select("*").eq("repo_id", repo.id).order("created_at", { ascending: false })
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
            ${repo.owner_username} / <strong style="color:#fff;">${repo.name}</strong>
            <span class="gh-badge">${repo.is_public ? "Public" : "Private"}</span>
          </div>
          ${repo.forked_from_slug ? `<div class="gh-muted" style="font-size:12px;">forked from ${repo.forked_from_slug}</div>` : ""}
          <p class="gh-muted" style="margin-top:6px;">${repo.description || ""}</p>
        </div>

        <div style="display:flex; gap:8px;">
          <button onclick="starRepo()" class="gh-btn gh-btn-sm">⭐ Star (${repo.stars_count || 0})</button>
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
