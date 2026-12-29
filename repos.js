function renderCodeTab(files, isOwner) {
  const readme = files.find((f) => f.path.toLowerCase() === "readme.md");

  return `
    ${
      isOwner
        ? `<div class="flex gap-2 mb-4">
            <input id="new-file-name" placeholder="src/index.js" class="bg-[#0d1117] border border-[#30363d] rounded-md px-3 py-1.5 text-sm text-white flex-1" />
            <button onclick="createNewFile()" class="bg-[#238636] hover:bg-[#2ea043] text-white px-4 py-1.5 rounded-md text-sm font-semibold">+ Create File</button>
          </div>`
        : ""
    }

    <div class="space-y-4 mb-6">
      ${files
        .map(
          (f) => `
        <div class="border border-[#30363d] rounded-md overflow-hidden">
          <div class="bg-[#161b22] px-4 py-2 border-b border-[#30363d] flex flex-wrap justify-between items-center gap-2 text-xs font-mono">
            <span class="text-white font-semibold">📄 ${f.path}</span>
            ${
              isOwner
                ? `<div class="flex items-center gap-2">
                    <input id="msg-${f.id}" placeholder="Commit message..." class="bg-[#0d1117] border border-[#30363d] px-2 py-1 rounded text-xs text-white" />
                    <button onclick="commitFile('${f.id}', '${f.path}')" class="bg-[#238636] hover:bg-[#2ea043] text-white px-2.5 py-1 rounded font-sans font-semibold">Commit</button>
                    <button onclick="deleteFile('${f.id}', '${f.path}')" class="text-red-400 hover:underline font-sans">Delete</button>
                  </div>`
                : '<span class="text-gray-500">Read-only</span>'
            }
          </div>
          <textarea id="code-${f.id}" ${isOwner ? "" : "readonly"} rows="8" class="w-full bg-[#0d1117] p-4 font-mono text-sm text-gray-200 focus:outline-none">${f.content}</textarea>
        </div>`
        )
        .join("")}
    </div>

    ${
      readme
        ? `<div class="border border-[#30363d] rounded-md overflow-hidden">
            <div class="bg-[#161b22] px-4 py-2 border-b border-[#30363d] text-xs font-semibold text-white">📖 README.md Preview</div>
            <div class="p-6 bg-[#0d1117] markdown-body text-sm">${marked.parse(readme.content || "")}</div>
          </div>`
        : ""
    }
  `;
}

function renderCommitsTab(commits) {
  return `
    <div class="border border-[#30363d] rounded-md divide-y divide-[#30363d]">
      ${commits
        .map(
          (c) => `
        <div class="p-3 bg-[#0d1117] flex justify-between items-center text-sm">
          <div>
            <div class="font-semibold text-white">${c.message}</div>
            <div class="text-xs text-gray-400">@${c.author_email.split("@")[0]} modified <code class="text-blue-400">${c.file_path}</code></div>
          </div>
          <span class="text-xs font-mono bg-[#161b22] border border-[#30363d] px-2 py-1 rounded text-gray-400">${c.id.slice(0, 7)}</span>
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
    content: "// New file created on GitForge\n"
  });
  if (error) return alert(error.message);

  await sb.from("commits").insert({
    repo_id: appState.currentRepo.id,
    author_email: appState.currentUser.email,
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
    author_email: appState.currentUser.email,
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
    author_email: appState.currentUser.email,
    message: `Delete ${path}`,
    file_path: path
  });
  renderRepoView();
}
