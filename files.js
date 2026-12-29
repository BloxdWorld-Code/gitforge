function renderCodeTab(files, isOwner) {
  const readme = files.find((f) => f.path.toLowerCase() === "readme.md");

  return `
    ${
      isOwner
        ? `<div style="display:flex; gap:8px; margin-bottom:14px;">
            <input id="new-file-name" class="gh-input" style="margin-bottom:0;" placeholder="src/app.js" />
            <button onclick="createNewFile()" class="gh-btn gh-btn-primary" style="white-space:nowrap;">+ Add file</button>
          </div>`
        : ""
    }

    ${files
      .map(
        (f) => `
      <div class="gh-card" style="margin-bottom:16px;">
        <div class="gh-card-header">
          <span style="font-family:monospace;">📄 ${f.path}</span>
          ${
            isOwner
              ? `<div style="display:flex; gap:6px; align-items:center;">
                  <input id="msg-${f.id}" class="gh-input" style="margin-bottom:0; width:180px; padding:4px 8px;" placeholder="Commit message..." />
                  <button onclick="commitFile('${f.id}', '${f.path}')" class="gh-btn gh-btn-primary gh-btn-sm">Commit</button>
                  <button onclick="deleteFile('${f.id}', '${f.path}')" class="gh-btn gh-btn-danger gh-btn-sm">Delete</button>
                </div>`
              : `<span class="gh-muted">Read-only</span>`
          }
        </div>
        <textarea id="code-${f.id}" ${isOwner ? "" : "readonly"} rows="8" class="gh-code-editor">${f.content}</textarea>
      </div>`
      )
      .join("")}

    ${
      readme
        ? `<div class="gh-card">
            <div class="gh-card-header">📖 README.md</div>
            <div class="gh-card-body markdown-body">${marked.parse(readme.content || "")}</div>
          </div>`
        : ""
    }
  `;
}

function renderCommitsTab(commits) {
  return `
    <div class="gh-card">
      ${commits
        .map(
          (c) => `
        <div class="gh-row-item">
          <div>
            <div style="font-weight:600;">${c.message}</div>
            <div class="gh-muted" style="font-size:12px;">@${c.author_username} modified <code>${c.file_path}</code></div>
          </div>
          <span class="gh-badge" style="font-family:monospace;">${c.id.slice(0, 7)}</span>
        </div>`
        )
        .join("")}
    </div>
  `;
}

async function createNewFile() {
  const path = document.getElementById("new-file-name").value.trim();
  if (!path) return;
  const { error } = await sb.from("repo_files").insert({
    repo_id: appState.currentRepo.id,
    path,
    content: "// New file on GitForge\n"
  });
  if (error) return alert(error.message);

  await sb.from("commits").insert({
    repo_id: appState.currentRepo.id,
    author_username: appState.currentProfile.username,
    message: `Create ${path}`,
    file_path: path
  });
  renderRepoView();
}

async function commitFile(fileId, path) {
  const content = document.getElementById(`code-${fileId}`).value;
  const message = document.getElementById(`msg-${fileId}`).value.trim() || `Update ${path}`;

  await sb.from("repo_files").update({ content, updated_at: new Date() }).eq("id", fileId);
  await sb.from("commits").insert({
    repo_id: appState.currentRepo.id,
    author_username: appState.currentProfile.username,
    message,
    file_path: path
  });
  renderRepoView();
}

async function deleteFile(fileId, path) {
  if (!confirm(`Delete ${path}?`)) return;
  await sb.from("repo_files").delete().eq("id", fileId);
  await sb.from("commits").insert({
    repo_id: appState.currentRepo.id,
    author_username: appState.currentProfile.username,
    message: `Delete ${path}`,
    file_path: path
  });
  renderRepoView();
}
