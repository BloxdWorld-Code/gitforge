function renderIssuesTab(issues) {
  return `
    <div class="gh-card" style="margin-bottom:16px;">
      <div class="gh-card-header">New Issue</div>
      <div class="gh-card-body">
        <input id="issue-title" class="gh-input" placeholder="Issue title" />
        <textarea id="issue-body" rows="2" class="gh-textarea" placeholder="Leave a comment..."></textarea>
        <button onclick="createIssue()" class="gh-btn gh-btn-primary">Submit new issue</button>
      </div>
    </div>

    <div class="gh-card">
      ${issues.length === 0 ? `<div class="gh-card-body gh-muted">No issues open yet.</div>` : ""}
      ${issues
        .map(
          (i) => `
        <div class="gh-row-item">
          <div>
            <span class="${i.status === "open" ? "gh-pill-open" : "gh-pill-closed"}">${i.status.toUpperCase()}</span>
            <strong style="margin-left:6px;">${i.title}</strong>
            ${i.body ? `<p class="gh-muted" style="margin-top:4px;">${i.body}</p>` : ""}
            <div class="gh-muted" style="font-size:12px; margin-top:4px;">Opened by @${i.author_username}</div>
          </div>
          <button onclick="toggleIssue('${i.id}', '${i.status}')" class="gh-btn gh-btn-sm">
            ${i.status === "open" ? "Close issue" : "Reopen"}
          </button>
        </div>`
        )
        .join("")}
    </div>
  `;
}

function renderPullRequestsTab(prs, isOwner) {
  const repo = appState.currentRepo;
  return `
    ${
      repo.forked_from_id
        ? `<div class="gh-card" style="margin-bottom:16px;">
            <div class="gh-card-header">Open Pull Request to ${repo.forked_from_slug}</div>
            <div class="gh-card-body">
              <input id="pr-title" class="gh-input" placeholder="Pull request title (e.g., Fix README typo)" />
              <textarea id="pr-body" rows="2" class="gh-textarea" placeholder="Describe your changes..."></textarea>
              <button onclick="createPullRequest()" class="gh-btn gh-btn-primary">Create pull request</button>
            </div>
          </div>`
        : ""
    }

    <div class="gh-card">
      ${prs.length === 0 ? `<div class="gh-card-body gh-muted">No pull requests yet. Fork a repository to open a PR!</div>` : ""}
      ${prs
        .map(
          (pr) => `
        <div class="gh-row-item">
          <div>
            <span class="${pr.status === "open" ? "gh-pill-open" : "gh-pill-closed"}">${pr.status.toUpperCase()}</span>
            <strong style="margin-left:6px;">${pr.title}</strong>
            <div class="gh-muted" style="font-size:12px; margin-top:4px;">@${pr.author_username} wants to merge from <code>${pr.source_slug}</code></div>
          </div>
          ${
            isOwner && pr.status === "open"
              ? `<button onclick="mergePullRequest('${pr.id}', '${pr.source_repo_id}', '${pr.source_slug}')" class="gh-btn gh-btn-primary gh-btn-sm">Merge PR</button>`
              : ""
          }
        </div>`
        )
        .join("")}
    </div>
  `;
}

async function createIssue() {
  const title = document.getElementById("issue-title").value.trim();
  const body = document.getElementById("issue-body").value.trim();
  if (!title) return;
  await sb.from("issues").insert({
    repo_id: appState.currentRepo.id,
    author_username: appState.currentProfile.username,
    title,
    body
  });
  renderRepoView();
}

async function toggleIssue(id, status) {
  await sb.from("issues").update({ status: status === "open" ? "closed" : "open" }).eq("id", id);
  renderRepoView();
}

async function createPullRequest() {
  const repo = appState.currentRepo;
  const title = document.getElementById("pr-title").value.trim();
  const body = document.getElementById("pr-body").value.trim();
  if (!title) return;

  await sb.from("pull_requests").insert({
    target_repo_id: repo.forked_from_id,
    source_repo_id: repo.id,
    source_slug: `${repo.owner_username}/${repo.name}`,
    author_username: appState.currentProfile.username,
    title,
    body
  });
  alert("Pull request opened on " + repo.forked_from_slug + "!");
  renderRepoView();
}

async function mergePullRequest(prId, sourceRepoId, sourceSlug) {
  const targetId = appState.currentRepo.id;
  const { data: sourceFiles } = await sb.from("repo_files").select("*").eq("repo_id", sourceRepoId);

  for (const f of sourceFiles || []) {
    await sb.from("repo_files").upsert({ repo_id: targetId, path: f.path, content: f.content }, { onConflict: "repo_id,path" });
  }

  await sb.from("pull_requests").update({ status: "merged" }).eq("id", prId);
  await sb.from("commits").insert({
    repo_id: targetId,
    author_username: appState.currentProfile.username,
    message: `Merge pull request from ${sourceSlug}`,
    file_path: "*"
  });
  renderRepoView();
}
