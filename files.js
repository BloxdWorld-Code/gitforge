let activeFile = null;
let isEditingFile = false;

function openFileView(fileId, editMode = false) {
  activeFile = fileId;
  isEditingFile = editMode;
  renderRepoView();
}

function closeFileView() {
  activeFile = null;
  isEditingFile = false;
  renderRepoView();
}

function renderCodeTab(files, isOwner) {
  const repo = appState.currentRepo;
  const readme = files.find((f) => f.path.toLowerCase() === "readme.md");

  // =========================================================
  // VIEW A: SINGLE FILE VIEWER / EDITOR (After clicking a file)
  // =========================================================
  if (activeFile) {
    const file = files.find((f) => f.id === activeFile);
    if (!file) {
      activeFile = null;
      return renderCodeTab(files, isOwner);
    }

    const lines = (file.content || "").split("\n");
    const lineNumbersHtml = lines.map((_, idx) => `<div>${idx + 1}</div>`).join("");

    return `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; flex-wrap:wrap; gap:8px;">
        <div style="font-size:14px;">
          <a href="#" onclick="event.preventDefault(); closeFileView();" style="font-weight:600;">${repo.name}</a>
          <span class="gh-muted"> / </span>
          <strong>${file.path}</strong>
        </div>
        <button onclick="closeFileView()" class="gh-btn gh-btn-sm">← Back to files</button>
      </div>

      <div class="gh-card">
        <div class="gh-card-header">
          <span class="gh-muted" style="font-weight:400;">
            ${lines.length} lines &nbsp;•&nbsp; ${new Blob([file.content || ""]).size} bytes
          </span>
          <div style="display:flex; gap:6px; align-items:center;">
            ${
              !isEditingFile
                ? `<button onclick="copyFileContent('${file.id}')" class="gh-btn gh-btn-sm">Copy raw</button>
                   ${isOwner ? `<button onclick="openFileView('${file.id}', true)" class="gh-btn gh-btn-sm">✏️ Edit file</button>` : ""}
                   ${isOwner ? `<button onclick="deleteFile('${file.id}', '${file.path}')" class="gh-btn gh-btn-danger gh-btn-sm">Delete</button>` : ""}`
                : `<button onclick="openFileView('${file.id}', false)" class="gh-btn gh-btn-sm">Cancel</button>`
            }
          </div>
        </div>

        ${
          isEditingFile
            ? `
              <textarea id="code-${file.id}" rows="16" class="gh-code-editor">${escapeHtml(file.content)}</textarea>
              <div style="padding:14px; background:var(--bg-subtle); border-top:1px solid var(--border-default);">
                <div style="font-weight:600; font-size:13px; margin-bottom:8px;">Commit changes</div>
                <input id="msg-${file.id}" class="gh-input" placeholder="Update ${file.path}" />
                <div style="display:flex; gap:8px;">
                  <button onclick="commitFile('${file.id}', '${file.path}')" class="gh-btn gh-btn-primary">Commit changes</button>
                  <button onclick="openFileView('${file.id}', false)" class="gh-btn">Cancel</button>
                </div>
              </div>
            `
            : `
              <div style="display:flex; overflow-x:auto; background:var(--bg-canvas); font-family:ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size:13px; line-height:1.55;">
                <div style="padding:14px 12px; text-align:right; color:var(--fg-muted); user-select:none; border-right:1px solid var(--border-muted); background:var(--bg-subtle);">
                  ${lineNumbersHtml}
                </div>
                <pre id="raw-${file.id}" style="margin:0; padding:14px 16px; white-space:pre; flex:1; color:var(--fg-default);">${escapeHtml(file.content)}</pre>
              </div>
            `
        }
      </div>
    `;
  }

  // =========================================================
  // VIEW B: DEFAULT GITHUB REPO FILE LIST (Closed files!)
  // =========================================================
  return `
    ${
      isOwner
        ? `<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:12px; flex-wrap:wrap;">
            <span class="gh-muted" style="font-size:12px;">Click any file below to view or edit its code.</span>
            <div style="display:flex; gap:8px;">
              <input id="new-file-name" class="gh-input" style="margin-bottom:0; width:220px;" placeholder="src/index.js" />
              <button onclick="createNewFile()" class="gh-btn gh-btn-primary gh-btn-sm">+ Add file</button>
            </div>
          </div>`
        : ""
    }

    <!-- GitHub File Table -->
    <div class="gh-card" style="margin-bottom:18px;">
      <div class="gh-card-header">
        <span><strong>${repo.owner_username}</strong> <span class="gh-muted" style="font-weight:400;">— repository files</span></span>
        <span class="gh-muted" style="font-size:12px;">${files.length} ${files.length === 1 ? "file" : "files"}</span>
      </div>

      ${files.length === 0 ? `<div class="gh-card-body gh-muted">This repository is empty. Add a file above!</div>` : ""}

      ${files
        .map(
          (f) => `
          <div class="gh-row-item" style="padding:9px 16px;">
            <div style="display:flex; align-items:center; gap:10px;">
              <span style="color:var(--fg-muted);">📄</span>
              <a href="#" onclick="event.preventDefault(); openFileView('${f.id}', false);" style="font-weight:500; color:var(--fg-default);">
                ${f.path}
              </a>
            </div>
            <div style="display:flex; align-items:center; gap:10px;">
              <span class="gh-muted" style="font-size:12px;">${new Blob([f.content || ""]).size} B</span>
              ${
                isOwner
                  ? `<button onclick="openFileView('${f.id}', true)" class="gh-btn gh-btn-sm" title="Edit file">✏️</button>`
                  : ""
              }
            </div>
          </div>`
        )
        .join("")}
    </div>

    <!-- Rendered README.md Below File Tree -->
    ${
      readme
        ? `<div class="gh-card">
            <div class="gh-card-header">
              <span>📖 README.md</span>
              ${isOwner ? `<button onclick="openFileView('${readme.id}', true)" class="gh-btn gh-btn-sm">✏️ Edit</button>` : ""}
            </div>
            <div class="gh-card-body markdown-body">${marked.parse(readme.content || "")}</div>
          </div>`
        : ""
    }
  `;
}

function escapeHtml(str) {
  return (str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function copyFileContent(fileId) {
  const el = document.getElementById(`raw-${fileId}`);
  if (!el) return;
  navigator.clipboard.writeText(el.textContent);
  alert("Copied file contents to clipboard!");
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
  const { data: created, error } = await sb
    .from("repo_files")
    .insert({
      repo_id: appState.currentRepo.id,
      path,
      content: "// Write your code here\n"
    })
    .select()
    .single();

  if (error) return alert(error.message);

  await sb.from("commits").insert({
    repo_id: appState.currentRepo.id,
    author_username: appState.currentProfile.username,
    message: `Create ${path}`,
    file_path: path
  });

  // Immediately open the newly created file in Edit mode just like GitHub!
  activeFile = created.id;
  isEditingFile = true;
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

  // Return to read-only file view after committing
  isEditingFile = false;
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
  activeFile = null;
  isEditingFile = false;
  renderRepoView();
}
