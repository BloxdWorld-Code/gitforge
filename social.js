async function renderNotificationsPage() {
  const uname = appState.currentProfile.username;
  const { data: items } = await sb.from("notifications").select("*").eq("recipient_username", uname).order("created_at", { ascending: false });
  await sb.from("notifications").update({ is_read: true }).eq("recipient_username", uname);
  await refreshNavbar();

  document.getElementById("workspace").innerHTML = `
    <div class="gh-card">
      <div class="gh-card-header">🔔 Notifications</div>
      ${(items || []).length === 0 ? `<div class="gh-card-body gh-muted">You're all caught up!</div>` : ""}
      ${(items || [])
        .map(
          (n) => `
        <div class="gh-row-item">
          <div><a href="#users/${n.actor_username}"><strong>@${n.actor_username}</strong></a> ${n.message}</div>
          <a href="${n.link}" class="gh-btn gh-btn-sm">View</a>
        </div>`
        )
        .join("")}
    </div>
  `;
}

async function renderGlobalSearchPage(query) {
  const q = decodeURIComponent(query || "").trim();
  if (!q) return renderWelcomeDashboard();

  const [{ data: repos }, { data: files }, { data: issues }, { data: users }] = await Promise.all([
    sb.from("repos").select("*").ilike("name", `%${q}%`),
    sb.from("repo_files").select("*, repos(owner_username, name)").ilike("content", `%${q}%`).limit(20),
    sb.from("issues").select("*, repos(owner_username, name)").ilike("title", `%${q}%`).limit(20),
    sb.from("profiles").select("*").ilike("username", `%${q}%`).limit(20)
  ]);

  document.getElementById("workspace").innerHTML = `
    <h2 style="margin-bottom:14px;">Search results for "<code>${escapeHtml(q)}</code>"</h2>

    <div class="gh-card">
      <div class="gh-card-header">📘 Repositories (${(repos || []).length})</div>
      ${(repos || []).map((r) => `<div class="gh-row-item"><a href="#repos/${r.owner_username}/${r.name}"><strong>${r.owner_username}/${r.name}</strong></a><span class="gh-muted">⭐ ${r.stars_count}</span></div>`).join("") || `<div class="gh-card-body gh-muted">None</div>`}
    </div>

    <div class="gh-card">
      <div class="gh-card-header">📄 Code Matches (${(files || []).length})</div>
      ${(files || []).map((f) => `<div class="gh-row-item"><div><a href="#repos/${f.repos?.owner_username}/${f.repos?.name}"><strong>${f.repos?.owner_username}/${f.repos?.name}</strong></a> / <code>${f.path}</code></div></div>`).join("") || `<div class="gh-card-body gh-muted">None</div>`}
    </div>

    <div class="gh-card">
      <div class="gh-card-header">🟢 Issues (${(issues || []).length})</div>
      ${(issues || []).map((i) => `<div class="gh-row-item"><a href="#repos/${i.repos?.owner_username}/${i.repos?.name}">${i.title}</a><span class="gh-badge">${i.status}</span></div>`).join("") || `<div class="gh-card-body gh-muted">None</div>`}
    </div>

    <div class="gh-card">
      <div class="gh-card-header">👤 Users (${(users || []).length})</div>
      ${(users || []).map((u) => `<div class="gh-row-item"><a href="#users/${u.username}">@${u.username}</a></div>`).join("") || `<div class="gh-card-body gh-muted">None</div>`}
    </div>
  `;
}

async function renderGistsPage() {
  const { data: gists } = await sb.from("gists").select("*").order("created_at", { ascending: false });
  document.getElementById("workspace").innerHTML = `
    <div class="gh-card">
      <div class="gh-card-header">📋 Create a New GitForge Gist</div>
      <div class="gh-card-body">
        <input id="gist-desc" class="gh-input" placeholder="Gist description..." />
        <input id="gist-file" class="gh-input" placeholder="snippet.js" />
        <textarea id="gist-code" rows="6" class="gh-code-editor" style="border:1px solid var(--border-default); border-radius:6px; margin-bottom:10px;" placeholder="Paste your code snippet..."></textarea>
        <button onclick="createGist()" class="gh-btn gh-btn-primary">Create public gist</button>
      </div>
    </div>

    ${(gists || [])
      .map(
        (g) => `
      <div class="gh-card">
        <div class="gh-card-header">
          <span><a href="#users/${g.owner_username}">@${g.owner_username}</a> / <strong>${g.filename}</strong></span>
          <span class="gh-muted">${g.description || ""}</span>
        </div>
        <pre style="padding:14px; overflow-x:auto; font-size:13px; margin:0;">${escapeHtml(g.content)}</pre>
      </div>`
      )
      .join("")}
  `;
}

async function createGist() {
  const description = document.getElementById("gist-desc").value.trim();
  const filename = document.getElementById("gist-file").value.trim() || "snippet.txt";
  const content = document.getElementById("gist-code").value;
  if (!content) return;
  await sb.from("gists").insert({
    owner_id: appState.currentUser.id,
    owner_username: appState.currentProfile.username,
    description,
    filename,
    content
  });
  renderGistsPage();
}
async function renderOrgsPage() {
  const { data: orgs } = await sb.from("organizations").select("*").order("created_at", { ascending: false });
  document.getElementById("workspace").innerHTML = `
    <div class="gh-card">
      <div class="gh-card-header">🏢 Create an Organization</div>
      <div class="gh-card-body">
        <input id="org-slug" class="gh-input" placeholder="org-handle (e.g., shahadah-team)" />
        <input id="org-title" class="gh-input" placeholder="Display Name" />
        <input id="org-desc" class="gh-input" placeholder="Organization bio..." />
        <button onclick="createOrg()" class="gh-btn gh-btn-primary">Create organization</button>
      </div>
    </div>

    <div class="gh-card">
      <div class="gh-card-header">All Organizations</div>
      ${(orgs || [])
        .map(
          (o) => `
        <div class="gh-row-item">
          <div>
            <a href="#orgs/${o.name}"><strong>🏢 ${o.display_name}</strong> (@${o.name})</a>
            <div class="gh-muted" style="font-size:12px;">${o.description || ""}</div>
          </div>
          <a href="#orgs/${o.name}" class="gh-btn gh-btn-sm">Open</a>
        </div>`
        )
        .join("")}
    </div>
  `;
}

async function createOrg() {
  const name = document.getElementById("org-slug").value.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "-");
  const display_name = document.getElementById("org-title").value.trim() || name;
  const description = document.getElementById("org-desc").value.trim();
  if (!name) return;

  const { error } = await sb.from("organizations").insert({ name, display_name, description, owner_id: appState.currentUser.id });
  if (error) return alert(error.message);
  await sb.from("org_members").insert({ org_name: name, username: appState.currentProfile.username, role: "owner" });
  await loadUserOrgs();
  navigateTo(`orgs/${name}`);
}

async function renderOrgDetail(orgName) {
  const [{ data: org }, { data: members }, { data: repos }] = await Promise.all([
    sb.from("organizations").select("*").eq("name", orgName).maybeSingle(),
    sb.from("org_members").select("*").eq("org_name", orgName),
    sb.from("repos").select("*").eq("org_name", orgName)
  ]);
  if (!org) return;

  document.getElementById("workspace").innerHTML = `
    <div class="gh-profile-header">
      <div class="gh-avatar">🏢</div>
      <div>
        <h2>${org.display_name} <span class="gh-muted">(@${org.name})</span></h2>
        <p class="gh-muted">${org.description || ""}</p>
        <div class="gh-muted" style="font-size:12px; margin-top:6px;">
          Members: ${(members || []).map((m) => `@${m.username}`).join(", ")}
        </div>
      </div>
    </div>

    <div class="gh-card">
      <div class="gh-card-header">Invite Member by @username</div>
      <div class="gh-card-body" style="display:flex; gap:8px;">
        <input id="invite-uname" class="gh-input" style="margin:0;" placeholder="username" />
        <button onclick="inviteOrgMember('${org.name}')" class="gh-btn gh-btn-primary">Invite</button>
      </div>
    </div>

    <div class="gh-grid-2">${(repos || []).map(renderRepoCard).join("")}</div>
  `;
}

async function inviteOrgMember(orgName) {
  const username = document.getElementById("invite-uname").value.trim().toLowerCase();
  if (!username) return;
  await sb.from("org_members").insert({ org_name: orgName, username, role: "member" });
  await notifyUser(username, `invited you to join organization @${orgName}`, `#orgs/${orgName}`);
  renderOrgDetail(orgName);
}

function renderContributionHeatmap(commits, issues) {
  const counts = {};
  for (const c of commits) {
    const day = c.created_at.slice(0, 10);
    counts[day] = (counts[day] || 0) + 1;
  }
  for (const i of issues) {
    const day = i.created_at.slice(0, 10);
    counts[day] = (counts[day] || 0) + 1;
  }

  const cells = [];
  const today = new Date();
  for (let d = 363; d >= 0; d--) {
    const dt = new Date(today);
    dt.setDate(today.getDate() - d);
    const key = dt.toISOString().slice(0, 10);
    const n = counts[key] || 0;
    const lvl = n === 0 ? "" : n === 1 ? "gh-heat-1" : n <= 3 ? "gh-heat-2" : n <= 5 ? "gh-heat-3" : "gh-heat-4";
    cells.push(`<div class="gh-heat-cell ${lvl}" title="${key}: ${n} contributions"></div>`);
  }
  return `<div class="gh-card"><div class="gh-card-header">🟩 Contribution Activity (Past Year)</div><div class="gh-card-body"><div class="gh-heatmap">${cells.join("")}</div></div></div>`;
}
