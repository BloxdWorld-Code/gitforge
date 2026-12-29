async function loadAllRepos() {
  const { data } = await sb.from("repos").select("*").order("created_at", { ascending: false });
  appState.allRepos = data || [];
  renderSidebarRepos(appState.allRepos);
}

function filterRepos() {
  const q = document.getElementById("search-input").value.toLowerCase();
  const filtered = appState.allRepos.filter(
    (r) => r.name.toLowerCase().includes(q) || r.owner_username.toLowerCase().includes(q)
  );
  renderSidebarRepos(filtered);
}

function renderSidebarRepos(repos) {
  const list = document.getElementById("repo-sidebar-list");
  list.innerHTML =
    repos.length === 0
      ? `<li class="gh-muted" style="padding:6px;">No repositories yet.</li>`
      : repos
          .map(
            (r) => `
        <li>
          <a href="#repos/${r.owner_username}/${r.name}">
            <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
              📘 ${r.owner_username}/<strong>${r.name}</strong>
            </span>
            <span>${r.is_public ? "" : "🔒"}</span>
          </a>
        </li>`
          )
          .join("");
}

async function createRepo() {
  const btn = document.getElementById("create-repo-btn");
  const ownerVal = document.getElementById("new-repo-owner").value;
  const isOrg = ownerVal.startsWith("org:");
  const ownerSlug = ownerVal.split(":")[1];
  const name = document.getElementById("new-repo-name").value.trim().replace(/[^a-zA-Z0-9._-]/g, "-");
  const description = document.getElementById("new-repo-desc").value.trim();
  const topics = document
    .getElementById("new-repo-topics")
    .value.split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  const is_public = document.getElementById("new-repo-public").checked;

  if (!name) return alert("Enter a repository name.");
  btn.disabled = true;

  const { data: repo, error } = await sb
    .from("repos")
    .insert({
      owner_id: appState.currentUser.id,
      owner_username: ownerSlug,
      org_name: isOrg ? ownerSlug : null,
      name,
      description,
      topics,
      is_public,
      default_branch: "main"
    })
    .select()
    .single();

  btn.disabled = false;
  if (error) return alert("Could not create repo: " + error.message);

  await sb.from("repo_branches").insert({ repo_id: repo.id, name: "main", created_by: appState.currentProfile.username });
  await sb.from("repo_files").insert({
    repo_id: repo.id,
    branch: "main",
    path: "README.md",
    content: `# ${name}\n\n${description || "Welcome to my GitForge repository!"}`
  });
  await sb.from("commits").insert({
    repo_id: repo.id,
    author_username: appState.currentProfile.username,
    message: "Initial commit",
    file_path: "README.md"
  });

  document.getElementById("new-repo-name").value = "";
  document.getElementById("new-repo-desc").value = "";
  document.getElementById("new-repo-topics").value = "";
  await loadAllRepos();
  navigateTo(`repos/${repo.owner_username}/${repo.name}`);
}

async function openRepoBySlug(username, repoName) {
  const { data: repo } = await sb
    .from("repos")
    .select("*")
    .eq("owner_username", username)
    .eq("name", repoName)
    .single();

  if (!repo) {
    document.getElementById("workspace").innerHTML = `<div class="gh-card"><div class="gh-card-body"><h2>404 — Repository not found</h2></div></div>`;
    return;
  }
  appState.currentRepo = repo;
  appState.currentBranch = repo.default_branch || "main";
  appState.currentFolder = "";
  activeFile = null;
  isEditingFile = false;
  renderRepoView();
}
async function toggleStarRepo() {
  const repo = appState.currentRepo;
  const userId = appState.currentUser.id;
  const { data: existing } = await sb.from("repo_stars").select("repo_id").eq("repo_id", repo.id).eq("user_id", userId).maybeSingle();

  if (existing) {
    await sb.from("repo_stars").delete().eq("repo_id", repo.id).eq("user_id", userId);
  } else {
    await sb.from("repo_stars").insert({ repo_id: repo.id, user_id: userId });
    await notifyUser(repo.owner_username, `starred ${repo.owner_username}/${repo.name}`, `#repos/${repo.owner_username}/${repo.name}`);
  }

  const { data: updated } = await sb.from("repos").select("*").eq("id", repo.id).single();
  if (updated) appState.currentRepo = updated;
  await loadAllRepos();
  renderRepoView();
}

async function forkRepo() {
  const source = appState.currentRepo;
  const forkName = prompt("Name for your forked repository:", `${source.name}-fork`);
  if (!forkName) return;
  const cleanName = forkName.trim().replace(/[^a-zA-Z0-9._-]/g, "-");

  const { data: forked, error } = await sb
    .from("repos")
    .insert({
      owner_id: appState.currentUser.id,
      owner_username: appState.currentProfile.username,
      name: cleanName,
      description: source.description,
      topics: source.topics || [],
      is_public: true,
      default_branch: "main",
      forked_from_id: source.id,
      forked_from_slug: `${source.owner_username}/${source.name}`
    })
    .select()
    .single();

  if (error) return alert("Fork failed: " + error.message);

  await sb.from("repo_branches").insert({ repo_id: forked.id, name: "main", created_by: appState.currentProfile.username });
  const { data: sourceFiles } = await sb.from("repo_files").select("*").eq("repo_id", source.id).eq("branch", appState.currentBranch);
  if (sourceFiles && sourceFiles.length > 0) {
    await sb.from("repo_files").insert(
      sourceFiles.map((f) => ({ repo_id: forked.id, branch: "main", path: f.path, content: f.content }))
    );
  }

  await sb.from("commits").insert({
    repo_id: forked.id,
    author_username: appState.currentProfile.username,
    message: `Forked from ${source.owner_username}/${source.name}`,
    file_path: "*"
  });
  await notifyUser(source.owner_username, `forked ${source.owner_username}/${source.name}`, `#repos/${forked.owner_username}/${forked.name}`);

  await loadAllRepos();
  navigateTo(`repos/${forked.owner_username}/${forked.name}`);
}

async function createBranch() {
  const name = prompt("New branch name (e.g., dev or feature-login):");
  if (!name) return;
  const clean = name.trim().replace(/[^a-zA-Z0-9._/-]/g, "-");
  const repo = appState.currentRepo;

  const { error } = await sb.from("repo_branches").insert({
    repo_id: repo.id,
    name: clean,
    created_by: appState.currentProfile.username
  });
  if (error) return alert(error.message);

  const { data: currentFiles } = await sb.from("repo_files").select("*").eq("repo_id", repo.id).eq("branch", appState.currentBranch);
  if (currentFiles && currentFiles.length > 0) {
    await sb.from("repo_files").insert(
      currentFiles.map((f) => ({ repo_id: repo.id, branch: clean, path: f.path, content: f.content }))
    );
  }
  appState.currentBranch = clean;
  renderRepoView();
}

function renderReleasesTab(releases, isOwner) {
  return `
    ${
      isOwner
        ? `<div class="gh-card">
            <div class="gh-card-header">Draft a new release</div>
            <div class="gh-card-body">
              <div style="display:flex; gap:8px;">
                <input id="rel-tag" class="gh-input" placeholder="v1.0.0" style="width:160px;" />
                <input id="rel-title" class="gh-input" placeholder="Release title" />
              </div>
              <textarea id="rel-notes" rows="2" class="gh-textarea" placeholder="Describe what's new in this release..."></textarea>
              <button onclick="publishRelease()" class="gh-btn gh-btn-primary">Publish release</button>
            </div>
          </div>`
        : ""
    }
    <div class="gh-card">
      ${releases.length === 0 ? `<div class="gh-card-body gh-muted">No releases published yet.</div>` : ""}
      ${releases
        .map(
          (r) => `
        <div class="gh-row-item">
          <div>
            <div><span class="gh-pill-open">🏷️ ${r.tag_name}</span> <strong style="margin-left:6px;">${r.title}</strong></div>
            <p class="gh-muted" style="margin-top:4px;">${r.notes || ""}</p>
            <div class="gh-muted" style="font-size:12px;">Published by @${r.author_username}</div>
          </div>
          <button onclick="downloadRepoZip()" class="gh-btn gh-btn-sm">📦 Source code (zip)</button>
        </div>`
        )
        .join("")}
    </div>
  `;
}

async function publishRelease() {
  const tag_name = document.getElementById("rel-tag").value.trim();
  const title = document.getElementById("rel-title").value.trim();
  const notes = document.getElementById("rel-notes").value.trim();
  if (!tag_name || !title) return alert("Enter a tag and release title.");
  await sb.from("releases").insert({
    repo_id: appState.currentRepo.id,
    tag_name,
    title,
    notes,
    author_username: appState.currentProfile.username
  });
  renderRepoView();
}

function renderSettingsTab(repo) {
  return `
    <div class="gh-card">
      <div class="gh-card-header">Repository Settings</div>
      <div class="gh-card-body">
        <label class="gh-label">Repository name</label>
        <input id="set-repo-name" class="gh-input" value="${repo.name}" />
        <label class="gh-label">Description</label>
        <input id="set-repo-desc" class="gh-input" value="${repo.description || ""}" />
        <label class="gh-label">Topics (comma separated)</label>
        <input id="set-repo-topics" class="gh-input" value="${(repo.topics || []).join(", ")}" />
        <label class="gh-checkbox">
          <input id="set-repo-public" type="checkbox" ${repo.is_public ? "checked" : ""} /> Public repository
        </label>
        <div style="display:flex; justify-content:space-between; margin-top:12px;">
          <button onclick="saveRepoSettings()" class="gh-btn gh-btn-primary">Save changes</button>
          <button onclick="deleteRepo()" class="gh-btn gh-btn-danger">Delete this repository</button>
        </div>
      </div>
    </div>
  `;
}

async function saveRepoSettings() {
  const repo = appState.currentRepo;
  const name = document.getElementById("set-repo-name").value.trim().replace(/[^a-zA-Z0-9._-]/g, "-");
  const description = document.getElementById("set-repo-desc").value.trim();
  const topics = document.getElementById("set-repo-topics").value.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean);
  const is_public = document.getElementById("set-repo-public").checked;

  const { error } = await sb.from("repos").update({ name, description, topics, is_public }).eq("id", repo.id);
  if (error) return alert(error.message);
  await loadAllRepos();
  navigateTo(`repos/${repo.owner_username}/${name}`);
}

async function deleteRepo() {
  if (!confirm(`Delete ${appState.currentRepo.name} permanently?`)) return;
  await sb.from("repos").delete().eq("id", appState.currentRepo.id);
  await loadAllRepos();
  navigateTo("");
}
