function navigateTo(route) {
  window.location.hash = route ? `#${route}` : "";
  handleRoute();
}

window.addEventListener("hashchange", () => {
  if (appState.currentUser) handleRoute();
});

async function handleRoute() {
  const hash = window.location.hash.replace(/^#\/?/, "");

  if (hash === "notifications") return renderNotificationsPage();
  if (hash === "gists") return renderGistsPage();
  if (hash === "orgs") return renderOrgsPage();
  if (hash.startsWith("orgs/")) return renderOrgDetail(hash.split("/")[1]);
  if (hash.startsWith("search?q=")) return renderGlobalSearchPage(hash.split("search?q=")[1]);

  if (hash.startsWith("repos/")) {
    const parts = hash.split("/");
    if (parts[1] && parts[2]) {
      activeThread = null;
      await openRepoBySlug(parts[1], parts[2]);
      return;
    }
  }

  if (hash.startsWith("users/")) {
    const username = hash.split("/")[1];
    if (username) {
      appState.currentRepo = null;
      await renderUserProfile(username);
      return;
    }
  }

  appState.currentRepo = null;
  renderWelcomeDashboard();
}

function switchTab(tab) {
  appState.currentTab = tab;
  activeFile = null;
  isEditingFile = false;
  activeThread = null;
  renderRepoView();
}

function renderRepoCard(r) {
  const isPinned = (appState.currentProfile?.pinned_repo_ids || []).includes(r.id);
  return `
    <div class="gh-repo-card">
      <div>
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
          <div>
            <a href="#users/${r.owner_username}">${r.owner_username}</a> /
            <a href="#repos/${r.owner_username}/${r.name}"><strong>${r.name}</strong></a>
          </div>
          <span class="gh-badge">${r.is_public ? "Public" : "Private"}</span>
        </div>
        ${r.forked_from_slug ? `<div class="gh-muted" style="font-size:11px;">Forked from <a href="#repos/${r.forked_from_slug}">${r.forked_from_slug}</a></div>` : ""}
        <p class="gh-muted" style="margin:8px 0;">${r.description || "No description provided."}</p>
        <div style="display:flex; gap:4px; flex-wrap:wrap; margin-bottom:10px;">
          ${(r.topics || []).map((t) => `<span class="gh-topic-tag">${t}</span>`).join("")}
        </div>
      </div>
      <div class="gh-muted" style="font-size:12px; display:flex; justify-content:space-between; align-items:center;">
        <span>⭐ ${r.stars_count || 0}</span>
        ${
          r.owner_id === appState.currentUser.id
            ? `<button onclick="togglePinRepo('${r.id}')" class="gh-btn gh-btn-sm">${isPinned ? "📌 Unpin" : "📌 Pin"}</button>`
            : ""
        }
      </div>
    </div>
  `;
}

async function togglePinRepo(repoId) {
  const profile = appState.currentProfile;
  let pinned = [...(profile.pinned_repo_ids || [])];
  if (pinned.includes(repoId)) pinned = pinned.filter((id) => id !== repoId);
  else if (pinned.length < 6) pinned.push(repoId);
  else return alert("You can pin up to 6 repositories.");

  await sb.from("profiles").update({ pinned_repo_ids: pinned }).eq("id", profile.id);
  profile.pinned_repo_ids = pinned;
  handleRoute();
}

function renderWelcomeDashboard() {
  document.title = "GitForge — Home";
  document.getElementById("workspace").innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
      <h2 style="font-size:18px;">Home</h2>
      <a href="#users/${appState.currentProfile.username}" class="gh-btn gh-btn-sm">Your profile (@${appState.currentProfile.username})</a>
    </div>
    <div class="gh-grid-2">${appState.allRepos.map(renderRepoCard).join("")}</div>
  `;
}

async function renderUserProfile(username) {
  document.title = `@${username} — GitForge`;
  const [{ data: profile }, { data: userRepos }, { data: userCommits }, { data: userIssues }] = await Promise.all([
    sb.from("profiles").select("*").eq("username", username).maybeSingle(),
    sb.from("repos").select("*").eq("owner_username", username).order("created_at", { ascending: false }),
    sb.from("commits").select("created_at").eq("author_username", username),
    sb.from("issues").select("created_at").eq("author_username", username)
  ]);

  if (!profile) {
    document.getElementById("workspace").innerHTML = `<div class="gh-card"><div class="gh-card-body"><h2>404 — User not found</h2></div></div>`;
    return;
  }

  const repos = userRepos || [];
  const isMe = profile.id === appState.currentUser.id;
  const pinnedRepos = repos.filter((r) => (profile.pinned_repo_ids || []).includes(r.id));

  // Calculate personal repo quota & storage usage if viewing own profile
  let quotaHtml = "";
  if (isMe) {
    const repoIds = repos.map((r) => r.id);
    let totalBytes = 0;
    if (repoIds.length > 0) {
      const { data: myFiles } = await sb.from("repo_files").select("content").in("repo_id", repoIds);
      for (const f of myFiles || []) {
        totalBytes += new Blob([f.content || ""]).size;
      }
    }

    const repoPct = Math.min(100, Math.round((repos.length / 25) * 100));
    const maxBytes = 25 * 50 * 512 * 1024; // Theoretical account ceiling
    const usedKB = (totalBytes / 1024).toFixed(1);
    const barColor = repoPct >= 90 ? "#cf222e" : repoPct >= 70 ? "#d97706" : "#1f883d";

    quotaHtml = `
      <div class="gh-card">
        <div class="gh-card-header">
          <span>💾 Account Storage &amp; Quota</span>
          <span class="gh-muted" style="font-size:12px;">${usedKB} KB code stored</span>
        </div>
        <div class="gh-card-body">
          <div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:6px;">
            <span>Repositories used: <strong>${repos.length} / 25</strong> (${repoPct}%)</span>
            <span class="gh-muted">Limits: 50 files/repo • 512 KB/file</span>
          </div>
          <div style="width:100%; height:8px; background:var(--border-muted); border-radius:999px; overflow:hidden;">
            <div style="width:${repoPct}%; height:100%; background:${barColor}; transition:width 0.3s;"></div>
          </div>
        </div>
      </div>
    `;
  }

  document.getElementById("workspace").innerHTML = `
    <div class="gh-profile-header">
      <div class="gh-avatar">${username[0].toUpperCase()}</div>
      <div style="flex:1;">
        <h2>@${username}</h2>
        <p class="gh-muted">${profile.bio || "Building on GitForge"}</p>
        ${profile.website ? `<a href="${profile.website}" target="_blank" style="font-size:12px;">🔗 ${profile.website}</a>` : ""}
        ${
          isMe
            ? `<div style="margin-top:10px; display:flex; gap:6px; flex-wrap:wrap;">
                <input id="edit-bio" class="gh-input" style="margin:0; width:220px;" value="${profile.bio || ""}" placeholder="Edit bio..." />
                <input id="edit-site" class="gh-input" style="margin:0; width:200px;" value="${profile.website || ""}" placeholder="https://your-site.com" />
                <button onclick="saveUserProfile()" class="gh-btn gh-btn-sm">Save Profile</button>
              </div>`
            : ""
        }
      </div>
    </div>

    ${quotaHtml}

    ${renderContributionHeatmap(userCommits || [], userIssues || [])}

    ${
      pinnedRepos.length > 0
        ? `<h3 style="margin:14px 0 8px;">Pinned Repositories</h3><div class="gh-grid-2" style="margin-bottom:18px;">${pinnedRepos.map(renderRepoCard).join("")}</div>`
        : ""
    }

    <h3 style="margin:14px 0 8px;">All Repositories (${repos.length})</h3>
    <div class="gh-grid-2">${repos.map(renderRepoCard).join("")}</div>
  `;
}

async function saveUserProfile() {
  const bio = document.getElementById("edit-bio").value.trim();
  const website = document.getElementById("edit-site").value.trim();
  await sb.from("profiles").update({ bio, website }).eq("id", appState.currentUser.id);
  appState.currentProfile.bio = bio;
  appState.currentProfile.website = website;
  renderUserProfile(appState.currentProfile.username);
}
async function renderRepoView() {
  const repo = appState.currentRepo;
  if (!repo) return;
  document.title = `${repo.owner_username}/${repo.name} — GitForge`;
  const isOwner = appState.currentUser.id === repo.owner_id || appState.userOrgs.includes(repo.org_name);

  const [{ data: files }, { data: branches }, { data: issues }, { data: prs }, { data: comments }, { data: commits }, { data: releases }, { data: myStar }] =
    await Promise.all([
      sb.from("repo_files").select("*").eq("repo_id", repo.id).eq("branch", appState.currentBranch).order("path"),
      sb.from("repo_branches").select("*").eq("repo_id", repo.id).order("created_at"),
      sb.from("issues").select("*").eq("repo_id", repo.id).order("created_at", { ascending: false }),
      sb.from("pull_requests").select("*").eq("target_repo_id", repo.id).order("created_at", { ascending: false }),
      sb.from("comments").select("*").eq("repo_id", repo.id).order("created_at"),
      sb.from("commits").select("*").eq("repo_id", repo.id).order("created_at", { ascending: false }),
      sb.from("releases").select("*").eq("repo_id", repo.id).order("created_at", { ascending: false }),
      sb.from("repo_stars").select("repo_id").eq("repo_id", repo.id).eq("user_id", appState.currentUser.id).maybeSingle()
    ]);

  const safeFiles = files || [];
  const safeBranches = branches || [{ name: "main" }];
  const safeIssues = issues || [];
  const safePrs = prs || [];
  const safeComments = comments || [];
  const safeCommits = commits || [];
  const safeReleases = releases || [];

  let bodyHtml = "";
  if (activeThread) {
    bodyHtml = await renderThreadDetail(safeComments, isOwner);
  } else if (appState.currentTab === "code") {
    bodyHtml = renderCodeTab(safeFiles, safeBranches, isOwner);
  } else if (appState.currentTab === "issues") {
    bodyHtml = renderIssuesTab(safeIssues);
  } else if (appState.currentTab === "prs") {
    bodyHtml = renderPullRequestsTab(safePrs, safeBranches);
  } else if (appState.currentTab === "commits") {
    bodyHtml = renderCommitsTab(safeCommits);
  } else if (appState.currentTab === "releases") {
    bodyHtml = renderReleasesTab(safeReleases, isOwner);
  } else if (appState.currentTab === "settings" && isOwner) {
    bodyHtml = renderSettingsTab(repo);
  }

  document.getElementById("workspace").innerHTML = `
    <div class="gh-repo-top">
      <div class="gh-repo-title-row">
        <div>
          <div class="gh-repo-title">
            📘 <a href="#${repo.org_name ? "orgs" : "users"}/${repo.owner_username}">${repo.owner_username}</a> /
            <a href="#repos/${repo.owner_username}/${repo.name}" onclick="closeFileView(); closeThread();"><strong>${repo.name}</strong></a>
            <span class="gh-badge">${repo.is_public ? "Public" : "Private"}</span>
          </div>
          ${repo.forked_from_slug ? `<div class="gh-muted" style="font-size:12px;">forked from <a href="#repos/${repo.forked_from_slug}">${repo.forked_from_slug}</a></div>` : ""}
          <p class="gh-muted" style="margin-top:6px;">${repo.description || ""}</p>
          <div style="display:flex; gap:4px; flex-wrap:wrap; margin-top:6px;">
            ${(repo.topics || []).map((t) => `<span class="gh-topic-tag">${t}</span>`).join("")}
          </div>
        </div>

        <div style="display:flex; gap:8px;">
          <button onclick="toggleStarRepo()" class="gh-btn gh-btn-sm">${myStar ? "★ Starred" : "☆ Star"} (${repo.stars_count || 0})</button>
          <button onclick="forkRepo()" class="gh-btn gh-btn-sm">🍴 Fork</button>
        </div>
      </div>

      <div class="gh-tabs">
        <button onclick="switchTab('code')" class="gh-tab ${appState.currentTab === "code" ? "active" : ""}">&lt;/&gt; Code</button>
        <button onclick="switchTab('issues')" class="gh-tab ${appState.currentTab === "issues" ? "active" : ""}">🟢 Issues (${safeIssues.filter((i) => i.status === "open").length})</button>
        <button onclick="switchTab('prs')" class="gh-tab ${appState.currentTab === "prs" ? "active" : ""}">🔀 Pull Requests (${safePrs.filter((p) => p.status === "open").length})</button>
        <button onclick="switchTab('commits')" class="gh-tab ${appState.currentTab === "commits" ? "active" : ""}">🕒 Commits (${safeCommits.length})</button>
        <button onclick="switchTab('releases')" class="gh-tab ${appState.currentTab === "releases" ? "active" : ""}">🏷️ Releases (${safeReleases.length})</button>
        ${isOwner ? `<button onclick="switchTab('settings')" class="gh-tab ${appState.currentTab === "settings" ? "active" : ""}">⚙️ Settings</button>` : ""}
      </div>
    </div>
    ${bodyHtml}
  `;
}
