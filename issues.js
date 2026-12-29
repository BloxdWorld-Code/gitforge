let activeThread = null;

function openThread(type, item) {
  activeThread = { type, item };
  renderRepoView();
}

function closeThread() {
  activeThread = null;
  renderRepoView();
}

function computeLineDiff(oldText, newText) {
  const oldLines = (oldText || "").split("\n");
  const newLines = (newText || "").split("\n");
  const max = Math.max(oldLines.length, newLines.length);
  const out = [];
  for (let i = 0; i < max; i++) {
    if (oldLines[i] === newLines[i]) {
      if (oldLines[i] !== undefined) out.push(`<div class="diff-ctx">  ${escapeHtml(oldLines[i])}</div>`);
    } else {
      if (oldLines[i] !== undefined) out.push(`<div class="diff-del">- ${escapeHtml(oldLines[i])}</div>`);
      if (newLines[i] !== undefined) out.push(`<div class="diff-add">+ ${escapeHtml(newLines[i])}</div>`);
    }
  }
  return out.join("");
}

async function renderThreadDetail(comments, isOwner) {
  const { type, item } = activeThread;
  const threadComments = comments.filter((c) => c.parent_type === type && c.parent_id === item.id);

  let diffHtml = "";
  if (type === "pr") {
    const [{ data: targetFiles }, { data: sourceFiles }] = await Promise.all([
      sb.from("repo_files").select("*").eq("repo_id", item.target_repo_id).eq("branch", item.target_branch || "main"),
      sb.from("repo_files").select("*").eq("repo_id", item.source_repo_id).eq("branch", item.source_branch || "main")
    ]);
    const targetMap = Object.fromEntries((targetFiles || []).map((f) => [f.path, f.content]));
    const changed = (sourceFiles || []).filter((sf) => targetMap[sf.path] !== sf.content);

    diffHtml = `
      <div class="gh-card">
        <div class="gh-card-header">🔍 Files Changed (${changed.length})</div>
        ${changed.length === 0 ? `<div class="gh-card-body gh-muted">No file differences detected.</div>` : ""}
        ${changed
          .map(
            (sf) => `
          <div style="border-bottom:1px solid var(--border-default);">
            <div style="padding:6px 12px; background:var(--bg-subtle); font-family:monospace; font-size:12px; font-weight:600;">📄 ${sf.path}</div>
            <div style="overflow-x:auto; padding:6px 0;">${computeLineDiff(targetMap[sf.path], sf.content)}</div>
          </div>`
          )
          .join("")}
      </div>
    `;
  }

  return `
    <div style="margin-bottom:12px;">
      <button onclick="closeThread()" class="gh-btn gh-btn-sm">← Back to list</button>
    </div>

    <div class="gh-card">
      <div class="gh-card-header">
        <div>
          <span class="${item.status === "open" ? "gh-pill-open" : "gh-pill-closed"}">${item.status.toUpperCase()}</span>
          <strong style="margin-left:8px; font-size:16px;">${item.title}</strong>
        </div>
        <div style="display:flex; gap:6px;">
          ${
            type === "pr" && isOwner && item.status === "open"
              ? `<button onclick="mergePullRequest('${item.id}', '${item.source_repo_id}', '${item.source_branch || "main"}', '${item.target_branch || "main"}', '${item.source_slug}')" class="gh-btn gh-btn-primary gh-btn-sm">🔀 Merge Pull Request</button>`
              : ""
          }
          ${
            type === "issue"
              ? `<button onclick="toggleIssue('${item.id}', '${item.status}')" class="gh-btn gh-btn-sm">${item.status === "open" ? "Close issue" : "Reopen"}</button>`
              : ""
          }
        </div>
      </div>
      <div class="gh-card-body">
        <div class="gh-muted" style="font-size:12px; margin-bottom:6px;">Opened by <strong>@${item.author_username}</strong></div>
        <p>${item.body || "No description provided."}</p>
      </div>
    </div>

    ${diffHtml}

    <div class="gh-card">
      <div class="gh-card-header">💬 Comments (${threadComments.length})</div>
      ${threadComments
        .map(
          (c) => `
        <div class="gh-row-item" style="display:block;">
          <div class="gh-muted" style="font-size:12px; margin-bottom:4px;"><strong>@${c.author_username}</strong> commented</div>
          <div>${escapeHtml(c.body)}</div>
        </div>`
        )
        .join("")}
      <div class="gh-card-body">
        <textarea id="thread-comment-body" rows="2" class="gh-textarea" placeholder="Write a comment..."></textarea>
        <button onclick="postComment('${type}', '${item.id}')" class="gh-btn gh-btn-primary gh-btn-sm">Comment</button>
      </div>
    </div>
  `;
}
function renderIssuesTab(issues) {
  return `
    <div class="gh-card">
      <div class="gh-card-header">New Issue</div>
      <div class="gh-card-body">
        <input id="issue-title" class="gh-input" placeholder="Issue title" />
        <textarea id="issue-body" rows="2" class="gh-textarea" placeholder="Describe the issue..."></textarea>
        <button onclick="createIssue()" class="gh-btn gh-btn-primary">Submit new issue</button>
      </div>
    </div>
    <div class="gh-card">
      ${issues.length === 0 ? `<div class="gh-card-body gh-muted">No issues yet.</div>` : ""}
      ${issues
        .map(
          (i) => `
        <div class="gh-row-item">
          <div>
            <span class="${i.status === "open" ? "gh-pill-open" : "gh-pill-closed"}">${i.status.toUpperCase()}</span>
            <a href="#" onclick='event.preventDefault(); openThread("issue", ${JSON.stringify(i).replace(/'/g, "&apos;")});' style="font-weight:600; margin-left:6px;">${i.title}</a>
            <div class="gh-muted" style="font-size:12px;">Opened by @${i.author_username}</div>
          </div>
          <button onclick="toggleIssue('${i.id}', '${i.status}')" class="gh-btn gh-btn-sm">${i.status === "open" ? "Close" : "Reopen"}</button>
        </div>`
        )
        .join("")}
    </div>
  `;
}

function renderPullRequestsTab(prs, branches) {
  const repo = appState.currentRepo;
  return `
    <div class="gh-card">
      <div class="gh-card-header">Open a Pull Request (Branch or Fork)</div>
      <div class="gh-card-body">
        <input id="pr-title" class="gh-input" placeholder="Pull request title" />
        <textarea id="pr-body" rows="2" class="gh-textarea" placeholder="Describe your changes..."></textarea>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          ${
            repo.forked_from_id
              ? `<button onclick="createForkPR()" class="gh-btn gh-btn-primary">🔀 PR to upstream (${repo.forked_from_slug})</button>`
              : ""
          }
          ${
            branches.length > 1
              ? `<select id="pr-src-branch" class="gh-input" style="width:auto; margin:0;">
                  ${branches.filter((b) => b.name !== "main").map((b) => `<option value="${b.name}">${b.name} → main</option>`).join("")}
                </select>
                <button onclick="createBranchPR()" class="gh-btn">🔀 PR branch into main</button>`
              : ""
          }
        </div>
      </div>
    </div>

    <div class="gh-card">
      ${prs.length === 0 ? `<div class="gh-card-body gh-muted">No pull requests yet.</div>` : ""}
      ${prs
        .map(
          (pr) => `
        <div class="gh-row-item">
          <div>
            <span class="${pr.status === "open" ? "gh-pill-open" : "gh-pill-closed"}">${pr.status.toUpperCase()}</span>
            <a href="#" onclick='event.preventDefault(); openThread("pr", ${JSON.stringify(pr).replace(/'/g, "&apos;")});' style="font-weight:600; margin-left:6px;">${pr.title}</a>
            <div class="gh-muted" style="font-size:12px;">@${pr.author_username} • ${pr.source_slug} (${pr.source_branch || "main"} → ${pr.target_branch || "main"})</div>
          </div>
        </div>`
        )
        .join("")}
    </div>
  `;
}

async function postComment(parentType, parentId) {
  const body = document.getElementById("thread-comment-body").value.trim();
  if (!body) return;
  await sb.from("comments").insert({
    parent_type: parentType,
    parent_id: parentId,
    repo_id: appState.currentRepo.id,
    author_username: appState.currentProfile.username,
    body
  });
  await notifyUser(activeThread.item.author_username, `commented on "${activeThread.item.title}"`, `#repos/${appState.currentRepo.owner_username}/${appState.currentRepo.name}`);
  renderRepoView();
}

async function createIssue() {
  const title = document.getElementById("issue-title").value.trim();
  const body = document.getElementById("issue-body").value.trim();
  if (!title) return;
  await sb.from("issues").insert({ repo_id: appState.currentRepo.id, author_username: appState.currentProfile.username, title, body });
  await notifyUser(appState.currentRepo.owner_username, `opened issue "${title}"`, `#repos/${appState.currentRepo.owner_username}/${appState.currentRepo.name}`);
  renderRepoView();
}

async function toggleIssue(id, status) {
  const next = status === "open" ? "closed" : "open";
  await sb.from("issues").update({ status: next }).eq("id", id);
  if (activeThread && activeThread.item.id === id) activeThread.item.status = next;
  renderRepoView();
}

async function createForkPR() {
  const repo = appState.currentRepo;
  const title = document.getElementById("pr-title").value.trim();
  const body = document.getElementById("pr-body").value.trim();
  if (!title) return;
  await sb.from("pull_requests").insert({
    target_repo_id: repo.forked_from_id,
    source_repo_id: repo.id,
    source_slug: `${repo.owner_username}/${repo.name}`,
    source_branch: appState.currentBranch,
    target_branch: "main",
    author_username: appState.currentProfile.username,
    title,
    body
  });
  alert("Pull request sent to " + repo.forked_from_slug);
  renderRepoView();
}

async function createBranchPR() {
  const repo = appState.currentRepo;
  const srcBranch = document.getElementById("pr-src-branch").value;
  const title = document.getElementById("pr-title").value.trim() || `Merge ${srcBranch} into main`;
  const body = document.getElementById("pr-body").value.trim();
  await sb.from("pull_requests").insert({
    target_repo_id: repo.id,
    source_repo_id: repo.id,
    source_slug: `${repo.owner_username}/${repo.name}`,
    source_branch: srcBranch,
    target_branch: "main",
    author_username: appState.currentProfile.username,
    title,
    body
  });
  renderRepoView();
}

async function mergePullRequest(prId, sourceRepoId, sourceBranch, targetBranch, sourceSlug) {
  const targetId = appState.currentRepo.id;
  const { data: sourceFiles } = await sb.from("repo_files").select("*").eq("repo_id", sourceRepoId).eq("branch", sourceBranch);
  for (const f of sourceFiles || []) {
    await sb.from("repo_files").upsert({ repo_id: targetId, branch: targetBranch, path: f.path, content: f.content }, { onConflict: "repo_id,branch,path" });
  }
  await sb.from("pull_requests").update({ status: "merged" }).eq("id", prId);
  await sb.from("commits").insert({ repo_id: targetId, author_username: appState.currentProfile.username, message: `Merge PR from ${sourceSlug}`, file_path: "*" });
  activeThread = null;
  renderRepoView();
}
