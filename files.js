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

function openFolder(folderPath) {
  appState.currentFolder = folderPath;
  activeFile = null;
  renderRepoView();
}

function detectLanguage(path) {
  if (path.endsWith(".js")) return "javascript";
  if (path.endsWith(".py")) return "python";
  if (path.endsWith(".css")) return "css";
  if (path.endsWith(".json")) return "json";
  return "markup";
}

function renderCodeTab(files, branches, isOwner) {
  const repo = appState.currentRepo;
  const readme = files.find((f) => f.path.toLowerCase() === "readme.md");

  if (activeFile) {
    const file = files.find((f) => f.id === activeFile);
    if (!file) {
      activeFile = null;
      return renderCodeTab(files, branches, isOwner);
    }
    const lang = detectLanguage(file.path);
    const highlighted =
      window.Prism && Prism.languages[lang]
        ? Prism.highlight(file.content || "", Prism.languages[lang], lang)
        : escapeHtml(file.content || "");

    return `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
        <div>
          <a href="#" onclick="event.preventDefault(); closeFileView();"><strong>${repo.name}</strong></a> / <strong>${file.path}</strong>
        </div>
        <button onclick="closeFileView()" class="gh-btn gh-btn-sm">← Back to files</button>
      </div>

      <div class="gh-card">
        <div class="gh-card-header">
          <span class="gh-muted">${(file.content || "").split("\n").length} lines • ${lang.toUpperCase()}</span>
          <div style="display:flex; gap:6px;">
            ${
              !isEditingFile
                ? `<button onclick="navigator.clipboard.writeText(document.getElementById('raw-${file.id}').textContent); alert('Copied!');" class="gh-btn gh-btn-sm">Copy raw</button>
                   ${isOwner ? `<button onclick="openFileView('${file.id}', true)" class="gh-btn gh-btn-sm">✏️ Edit</button>` : ""}
                   ${isOwner ? `<button onclick="deleteFile('${file.id}', '${file.path}')" class="gh-btn gh-btn-danger gh-btn-sm">Delete</button>` : ""}`
                : `<button onclick="openFileView('${file.id}', false)" class="gh-btn gh-btn-sm">Cancel</button>`
            }
          </div>
        </div>
        <pre id="raw-${file.id}" class="hidden">${escapeHtml(file.content)}</pre>
        ${
          isEditingFile
            ? `<textarea id="code-${file.id}" rows="16" class="gh-code-editor">${escapeHtml(file.content)}</textarea>
               <div style="padding:12px; background:var(--bg-subtle); border-top:1px solid var(--border-default);">
                 <input id="msg-${file.id}" class="gh-input" placeholder="Commit message: Update ${file.path}" />
                 <button onclick="commitFile('${file.id}', '${file.path}')" class="gh-btn gh-btn-primary">Commit changes</button>
               </div>`
            : `<pre style="margin:0; padding:16px; overflow-x:auto; font-size:13px;"><code class="language-${lang}">${highlighted}</code></pre>`
        }
      </div>
    `;
  }

  const prefix = appState.currentFolder ? appState.currentFolder + "/" : "";
  const foldersSet = new Set();
  const visibleFiles = [];

  for (const f of files) {
    if (!f.path.startsWith(prefix)) continue;
    const remainder = f.path.slice(prefix.length);
    if (remainder.includes("/")) {
      foldersSet.add(remainder.split("/")[0]);
    } else {
      visibleFiles.push(f);
    }
  }

  return `
    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:12px; flex-wrap:wrap;">
      <div style="display:flex; gap:6px; align-items:center;">
        <select onchange="appState.currentBranch=this.value; appState.currentFolder=''; renderRepoView();" class="gh-input" style="margin:0; width:auto; padding:4px 8px;">
          ${branches.map((b) => `<option value="${b.name}" ${b.name === appState.currentBranch ? "selected" : ""}>🌿 ${b.name}</option>`).join("")}
        </select>
        ${isOwner ? `<button onclick="createBranch()" class="gh-btn gh-btn-sm">+ Branch</button>` : ""}
        <button onclick="downloadRepoZip()" class="gh-btn gh-btn-sm">📦 Download ZIP</button>
      </div>

      ${
        isOwner
          ? `<div style="display:flex; gap:6px; align-items:center;">
              <input id="new-file-name" class="gh-input" style="margin:0; width:170px;" placeholder="${prefix}app.js" />
              <button onclick="createNewFile()" class="gh-btn gh-btn-primary gh-btn-sm">+ File</button>
              <label class="gh-btn gh-btn-sm" style="cursor:pointer;">
                ⬆️ Upload <input type="file" multiple class="hidden" onchange="uploadLocalFiles(this.files)" />
              </label>
            </div>`
          : ""
      }
    </div>
    ${
      appState.currentFolder
        ? `<div style="margin-bottom:8px; font-size:13px;">
            <a href="#" onclick="event.preventDefault(); openFolder('');">${repo.name}</a> / <strong>${appState.currentFolder}</strong>
          </div>`
        : ""
    }

    <div class="gh-card">
      <div class="gh-card-header">
        <span><strong>${repo.owner_username}</strong> • branch <code>${appState.currentBranch}</code></span>
        <span class="gh-muted">${files.length} total files</span>
      </div>

      ${
        appState.currentFolder
          ? `<div class="gh-row-item"><a href="#" onclick="event.preventDefault(); openFolder('${appState.currentFolder.split("/").slice(0, -1).join("/")}');">📁 ..</a></div>`
          : ""
      }

      ${Array.from(foldersSet)
        .sort()
        .map(
          (folder) => `
          <div class="gh-row-item">
            <a href="#" onclick="event.preventDefault(); openFolder('${prefix + folder}');" style="font-weight:600;">📁 ${folder}/</a>
            <span class="gh-muted" style="font-size:12px;">Folder</span>
          </div>`
        )
        .join("")}

      ${visibleFiles
        .map(
          (f) => `
          <div class="gh-row-item">
            <a href="#" onclick="event.preventDefault(); openFileView('${f.id}', false);" style="color:var(--fg-default);">📄 ${f.path.slice(prefix.length)}</a>
            <div style="display:flex; gap:8px; align-items:center;">
              <span class="gh-muted" style="font-size:12px;">${new Blob([f.content || ""]).size} B</span>
              ${isOwner ? `<button onclick="openFileView('${f.id}', true)" class="gh-btn gh-btn-sm">✏️</button>` : ""}
            </div>
          </div>`
        )
        .join("")}
    </div>

    ${
      readme && !appState.currentFolder
        ? `<div class="gh-card">
            <div class="gh-card-header">📖 README.md</div>
            <div class="gh-card-body markdown-body">${marked.parse(readme.content || "")}</div>
          </div>`
        : ""
    }
  `;
}

function escapeHtml(str) {
  return (str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

async function uploadLocalFiles(fileList) {
  const repo = appState.currentRepo;
  const prefix = appState.currentFolder ? appState.currentFolder + "/" : "";

  for (const file of fileList) {
    const text = await file.text();
    const path = prefix + file.name;
    await sb.from("repo_files").upsert({ repo_id: repo.id, branch: appState.currentBranch, path, content: text }, { onConflict: "repo_id,branch,path" });
    await sb.from("commits").insert({ repo_id: repo.id, author_username: appState.currentProfile.username, message: `Upload ${path}`, file_path: path });
  }
  renderRepoView();
}

async function downloadRepoZip() {
  const repo = appState.currentRepo;
  const { data: files } = await sb.from("repo_files").select("*").eq("repo_id", repo.id).eq("branch", appState.currentBranch);
  const zip = new JSZip();
  for (const f of files || []) zip.file(f.path, f.content || "");
  const blob = await zip.generateAsync({ type: "blob" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${repo.name}-${appState.currentBranch}.zip`;
  a.click();
}

function renderCommitsTab(commits) {
  return `<div class="gh-card">${commits
    .map(
      (c) => `<div class="gh-row-item"><div><strong>${c.message}</strong><div class="gh-muted" style="font-size:12px;">@${c.author_username} • <code>${c.file_path}</code></div></div><span class="gh-badge">${c.id.slice(0, 7)}</span></div>`
    )
    .join("")}</div>`;
}

async function createNewFile() {
  const path = document.getElementById("new-file-name").value.trim();
  if (!path) return;
  const { data: created, error } = await sb
    .from("repo_files")
    .insert({ repo_id: appState.currentRepo.id, branch: appState.currentBranch, path, content: "// Write code here\n" })
    .select()
    .single();
  if (error) return alert(error.message);
  await sb.from("commits").insert({ repo_id: appState.currentRepo.id, author_username: appState.currentProfile.username, message: `Create ${path}`, file_path: path });
  activeFile = created.id;
  isEditingFile = true;
  renderRepoView();
}

async function commitFile(fileId, path) {
  const content = document.getElementById(`code-${fileId}`).value;
  const message = document.getElementById(`msg-${fileId}`).value.trim() || `Update ${path}`;
  await sb.from("repo_files").update({ content, updated_at: new Date() }).eq("id", fileId);
  await sb.from("commits").insert({ repo_id: appState.currentRepo.id, author_username: appState.currentProfile.username, message, file_path: path });
  isEditingFile = false;
  renderRepoView();
}

async function deleteFile(fileId, path) {
  if (!confirm(`Delete ${path}?`)) return;
  await sb.from("repo_files").delete().eq("id", fileId);
  await sb.from("commits").insert({ repo_id: appState.currentRepo.id, author_username: appState.currentProfile.username, message: `Delete ${path}`, file_path: path });
  activeFile = null;
  renderRepoView();
}
