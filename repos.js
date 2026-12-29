async function loadAllRepos() {
  const { data, error } = await sb.from("repos").select("*").order("created_at", { ascending: false });
  if (error) console.error("Error loading repos:", error);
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
  if (repos.length === 0) {
    list.innerHTML = `<li class="gh-muted" style="padding:6px;">No repositories yet.</li>`;
    return;
  }
  list.innerHTML = repos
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
  const rawName = document.getElementById("new-repo-name").value.trim();
  const name = rawName.replace(/[^a-zA-Z0-9._-]/g, "-");
  const description = document.getElementById("new-repo-desc").value.trim();
  const is_public = document.getElementById("new-repo-public").checked;

  if (!name) return alert("Please enter a repository name.");
  if (!appState.currentUser || !appState.currentProfile) return alert("Please wait until signed in.");

  btn.disabled = true;
  btn.textContent = "Creating...";

  const { data: repo, error } = await sb
    .from("repos")
    .insert({
      owner_id: appState.currentUser.id,
      owner_username: appState.currentProfile.username,
      name,
      description,
      is_public
    })
    .select()
    .single();

  btn.disabled = false;
  btn.textContent = "Create repository";

  if (error) {
    alert("Could not create repo: " + error.message);
    return;
  }

  await sb.from("repo_files").insert({
    repo_id: repo.id,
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
  await loadAllRepos();
  navigateTo(`repos/${repo.owner_username}/${repo.name}`);
}

async function openRepoBySlug(username, repoName) {
  const { data: repo, error } = await sb
    .from("repos")
    .select("*")
    .eq("owner_username", username)
    .eq("name", repoName)
    .single();

  if (error || !repo) {
    document.getElementById("workspace").innerHTML = `
      <div class="gh-card"><div class="gh-card-body"><h2>404 — Repository not found</h2><p class="gh-muted">Could not find <code>${username}/${repoName}</code>.</p></div></div>
    `;
    return;
  }
  appState.currentRepo = repo;
  renderRepoView();
}

async function starRepo() {
  const newStars = (appState.currentRepo.stars_count || 0) + 1;
  await sb.from("repos").update({ stars_count: newStars }).eq("id", appState.currentRepo.id);
  appState.currentRepo.stars_count = newStars;
  await loadAllRepos();
  renderRepoView();
}

async function forkRepo() {
  const source = appState.currentRepo;
  const forkName = `${source.name}-fork`;
  const { data: forked, error } = await sb
    .from("repos")
    .insert({
      owner_id: appState.currentUser.id,
      owner_username: appState.currentProfile.username,
      name: forkName,
      description: source.description,
      is_public: true,
      forked_from_id: source.id,
      forked_from_slug: `${source.owner_username}/${source.name}`
    })
    .select()
    .single();

  if (error) return alert("Fork failed: " + error.message);

  const { data: sourceFiles } = await sb.from("repo_files").select("*").eq("repo_id", source.id);
  if (sourceFiles && sourceFiles.length > 0) {
    await sb.from("repo_files").insert(
      sourceFiles.map((f) => ({ repo_id: forked.id, path: f.path, content: f.content }))
    );
  }

  await sb.from("commits").insert({
    repo_id: forked.id,
    author_username: appState.currentProfile.username,
    message: `Forked from ${source.owner_username}/${source.name}`,
    file_path: "*"
  });

  await loadAllRepos();
  navigateTo(`repos/${forked.owner_username}/${forked.name}`);
}

async function deleteRepo() {
  if (!confirm(`Delete ${appState.currentRepo.name} permanently?`)) return;
  await sb.from("repos").delete().eq("id", appState.currentRepo.id);
  await loadAllRepos();
  navigateTo("");
}
