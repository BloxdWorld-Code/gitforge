function renderIssuesTab(issues) {
  return `
    <div class="bg-[#161b22] border border-[#30363d] rounded-md p-4 mb-4">
      <h3 class="text-sm font-semibold text-white mb-2">Open a New Issue</h3>
      <input id="issue-title" placeholder="Issue title" class="w-full mb-2 p-2 text-sm rounded bg-[#0d1117] border border-[#30363d] text-white" />
      <textarea id="issue-body" rows="2" placeholder="Describe the bug or feature request..." class="w-full mb-2 p-2 text-sm rounded bg-[#0d1117] border border-[#30363d] text-white"></textarea>
      <button onclick="createIssue()" class="bg-[#238636] hover:bg-[#2ea043] text-white px-4 py-1.5 rounded-md text-sm font-semibold">Submit New Issue</button>
    </div>
    <div class="border border-[#30363d] rounded-md divide-y divide-[#30363d]">
      ${issues.length === 0 ? '<p class="p-4 text-sm text-gray-400">No issues yet.</p>' : ""}
      ${issues
        .map(
          (i) => `
        <div class="p-4 bg-[#0d1117] flex justify-between items-start gap-4">
          <div>
            <div class="flex items-center gap-2">
              <span class="text-xs px-2 py-0.5 rounded-full font-semibold ${
                i.status === "open"
                  ? "bg-green-900/50 text-green-400 border border-green-700"
                  : "bg-purple-900/50 text-purple-400 border border-purple-700"
              }">
                ${i.status.toUpperCase()}
              </span>
              <span class="font-semibold text-white">${i.title}</span>
            </div>
            ${i.body ? `<p class="text-xs text-gray-400 mt-1">${i.body}</p>` : ""}
            <p class="text-xs text-gray-500 mt-1">Opened by @${i.author_email.split("@")[0]}</p>
          </div>
          <button onclick="toggleIssue('${i.id}', '${i.status}')" class="text-xs bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] px-2.5 py-1 rounded">
            ${i.status === "open" ? "Close Issue" : "Reopen"}
          </button>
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
    author_email: appState.currentUser.email,
    title,
    body
  });
  renderRepoView();
}

async function toggleIssue(issueId, currentStatus) {
  const nextStatus = currentStatus === "open" ? "closed" : "open";
  await sb.from("issues").update({ status: nextStatus }).eq("id", issueId);
  renderRepoView();
}
