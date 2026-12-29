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
    <div class="bg-[#161b22] border border-[#30363d] rounded-lg p-6">
      <h2 class="text-xl font-bold text-white mb-2">Welcome to GitForge ⚒️</h2>
      <p class="text-sm text-gray-400 mb-6">Select any repository from the sidebar or create a new repository to start pushing code, tracking issues, and forking projects.</p>
      <div class="grid sm:grid-cols-2 gap-4">
        ${appState.allRepos
          .slice(0, 6)
          .map(
            (r) => `
          <div onclick="openRepoById('${r.id}')" class="p-4 bg-[#0d1117] border border-[#30363d] hover:border-blue-500 rounded-md cursor-pointer">
            <div class="flex justify-between items-center mb-1">
              <span class="text-blue-400 font-semibold text-sm">${r.owner_email.split("@")[0]}/${r.name}</span>
              <span class="text-xs border border-[#30363d] px-2 py-0.5 rounded-full text-gray-400">${r.is_public ? "Public" : "Private"}</span>
            </div>
            <p class="text-xs text-gray-400 line-clamp-2">${r.description || "No description provided."}</p>
            <div class="text-xs text-gray-500 mt-3">⭐ ${r.stars_count || 0}</div>
          </div>`
          )
          .join("")}
      </div>
    </div>
  `;
}

async function renderRepoView() {
  const repo = appState.currentRepo;
  const isOwner = appState.currentUser.id === repo.owner_id;
  const ownerHandle = repo.owner_email.split("@")[0];

  const [{ data: files }, { data: issues }, { data: commits }] = await Promise.all([
    sb.from("repo_files").select("*").eq("repo_id", repo.id).order("path"),
    sb.from("issues").select("*").eq("repo_id", repo.id).order("created_at", { ascending: false }),
    sb.from("commits").select("*").eq("repo_id", repo.id).order("created_at", { ascending: false })
  ]);

  const safeFiles = files || [];
  const safeIssues = issues || [];
  const safeCommits = commits || [];
  const openIssuesCount = safeIssues.filter((i) => i.status === "open").length;

  let tabContent = "";
  if (appState.currentTab === "code") tabContent = renderCodeTab(safeFiles, isOwner);
  if (appState.currentTab === "issues") tabContent = renderIssuesTab(safeIssues);
  if (appState.currentTab === "commits") tabContent = renderCommitsTab(safeCommits);

  document.getElementById("workspace").innerHTML = `
    <div class="bg-[#161b22] border border-[#30363d] rounded-lg p-5 mb-4">
      <div class="flex flex-wrap justify-between items-start gap-4">
        <div>
          <div class="flex items-center gap-2">
            <h1 class="text-xl font-bold text-blue-400">${ownerHandle} / <span class="text-white">${repo.name}</span></h1>
            <span class="text-xs border border-[#30363d] px-2 py-0.5 rounded-full text-gray-400">${repo.is_public ? "Public" : "Private"}</span>
          </div>
          ${repo.forked_from ? `<p class="text-xs text-gray-400 mt-0.5">forked from ${repo.forked_from}</p>` : ""}
          <p class="text-sm text-gray-300 mt-2">${repo.description || ""}</p>
        </div>

        <div class="flex items-center gap-2 text-xs">
          <button onclick="starRepo()" class="bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] px-3 py-1.5 rounded-md font-semibold">
            ⭐ Star <span class="ml-1 bg-[#30363d] px-1.5 py-0.5 rounded-full">${repo.stars_count || 0}</span>
          </button>
          <button onclick="forkRepo()" class="bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] px-3 py-1.5 rounded-md font-semibold">
            🍴 Fork
          </button>
          ${isOwner ? `<button onclick="deleteRepo()" class="bg-red-950/60 hover:bg-red-900 border border-red-800 text-red-300 px-3 py-1.5 rounded-md font-semibold">Delete</button>` : ""}
        </div>
      </div>

      <div class="flex gap-4 border-t border-[#30363d] mt-5 pt-3 text-sm">
        <button onclick="switchTab('code')" class="pb-1 ${appState.currentTab === "code" ? "border-b-2 border-orange-500 text-white font-semibold" : "text-gray-400 hover:text-white"}">
          &lt;/&gt; Code (${safeFiles.length})
        </button>
        <button onclick="switchTab('issues')" class="pb-1 ${appState.currentTab === "issues" ? "border-b-2 border-orange-500 text-white font-semibold" : "text-gray-400 hover:text-white"}">
          🟢 Issues (${openIssuesCount})
        </button>
        <button onclick="switchTab('commits')" class="pb-1 ${appState.currentTab === "commits" ? "border-b-2 border-orange-500 text-white font-semibold" : "text-gray-400 hover:text-white"}">
          🕒 Commits (${safeCommits.length})
        </button>
      </div>
    </div>

    ${tabContent}
  `;
}
