// Vanilla-JS port of the React build's dashboard/AdminDashboard.jsx.
// Each tab is fetched and rendered fresh whenever it's activated, matching
// the React version's "only the mounted tab fetches" behavior. Pagination
// state for Papers/Users/Audit Log lives in the closures below.

const adminUser = requireRole(["admin"]);

if (adminUser) {
  const TABS = ["Stats", "Analytics", "Submissions", "Papers", "Journals", "Board", "FAQ", "Events", "Notices", "Users", "Messages", "Site Content", "Audit Log"];
  const navEl = document.getElementById("admin-tab-nav");
  const contentEl = document.getElementById("admin-tab-content");
  let currentTab = "Stats";

  const SUBMISSION_STATUS_LABEL = { new: "New", reviewed: "Reviewed", published: "Published", rejected: "Rejected" };

  function renderTabNav() {
    navEl.innerHTML = TABS.map(
      (t) => `<li class="nav-item"><button class="nav-link ${t === currentTab ? "active bg-navy" : ""}" data-tab="${esc(t)}">${esc(t)}</button></li>`
    ).join("");
    navEl.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.getAttribute("data-tab")));
    });
  }

  function switchTab(tab) {
    currentTab = tab;
    renderTabNav();
    renderCurrentTab();
  }

  function renderCurrentTab() {
    contentEl.innerHTML = `<p class="page-loading">Loading…</p>`;
    switch (currentTab) {
      case "Stats": return renderStatsTab();
      case "Analytics": return renderAnalyticsTab();
      case "Submissions": return renderSubmissionsTab(1);
      case "Papers": return renderPapersTab(1);
      case "Journals": return renderJournalsTab();
      case "Board": return renderBoardTab();
      case "FAQ": return renderFaqTab();
      case "Events": return renderEventsTab();
      case "Notices": return renderNoticesTab();
      case "Users": return renderUsersTab(1);
      case "Messages": return renderMessagesTab();
      case "Site Content": return renderSiteContentTab();
      case "Audit Log": return renderAuditLogTab(1);
    }
  }

  // ---------------- STATS ----------------
  function renderStatsTab() {
    api
      .get("/admin/stats")
      .then((stats) => {
        contentEl.innerHTML = `
          <div class="row g-4">
            <div class="col-md-4"><div class="card-siahssr p-4 text-center"><h2 class="brand-font">${stats.total_papers}</h2><p class="text-muted mb-0">Total Papers</p></div></div>
            <div class="col-md-4"><div class="card-siahssr p-4 text-center"><h2 class="brand-font">${stats.total_published}</h2><p class="text-muted mb-0">Published</p></div></div>
            <div class="col-md-4"><div class="card-siahssr p-4 text-center"><h2 class="brand-font">${stats.total_users}</h2><p class="text-muted mb-0">Total Users</p></div></div>
            <div class="col-md-6">
              <div class="card-siahssr p-4">
                <h6 class="fw-bold">By Status</h6>
                ${stats.statusBreakdown.map((s) => `<div class="d-flex justify-content-between border-bottom py-1">${statusBadgeHtml(s.status)}<span>${s.count}</span></div>`).join("")}
              </div>
            </div>
            <div class="col-md-6">
              <div class="card-siahssr p-4">
                <h6 class="fw-bold">By Journal</h6>
                ${stats.byJournal.map((j) => `<div class="d-flex justify-content-between border-bottom py-1"><span>${esc(j.name)}</span><span>${j.paper_count}</span></div>`).join("")}
              </div>
            </div>
          </div>`;
      })
      .catch(() => {
        contentEl.innerHTML = `<p class="text-danger">Failed to load stats.</p>`;
      });
  }

  // ---------------- ANALYTICS ----------------
  function renderAnalyticsTab() {
    api
      .get("/admin/analytics")
      .then((data) => {
        contentEl.innerHTML = `
          <div class="row g-4">
            <div class="col-md-6"><div class="card-siahssr p-4"><h6 class="fw-bold mb-3">Submissions per Month (last 12 months)</h6><div id="chart-submissions"></div></div></div>
            <div class="col-md-6"><div class="card-siahssr p-4"><h6 class="fw-bold mb-3">Published per Month (last 12 months)</h6><div id="chart-published"></div></div></div>
            <div class="col-md-6"><div class="card-siahssr p-4"><h6 class="fw-bold mb-3">Status Breakdown</h6><div id="chart-status"></div></div></div>
            <div class="col-md-6">
              <div class="card-siahssr p-4">
                <h6 class="fw-bold mb-3">By Journal (total / published)</h6>
                ${data.byJournal.map((j) => `<div class="d-flex justify-content-between border-bottom py-1"><span>${esc(j.short_name)}</span><span>${j.total} total · ${j.published || 0} published</span></div>`).join("")}
              </div>
              ${
                data.topReviewers && data.topReviewers.length > 0
                  ? `<div class="card-siahssr p-4 mt-4"><h6 class="fw-bold mb-3">Most Active Reviewers</h6>${data.topReviewers
                      .map((r) => `<div class="d-flex justify-content-between border-bottom py-1"><span>${esc(r.name)}</span><span>${r.reviewed_count}</span></div>`)
                      .join("")}</div>`
                  : ""
              }
            </div>
          </div>`;
        document.getElementById("chart-submissions").innerHTML = renderBarChart(data.monthlySubmissions, "month", "count");
        document.getElementById("chart-published").innerHTML = renderLineChart(data.monthlyPublished, "month", "count");
        document.getElementById("chart-status").innerHTML = renderDonutChart(data.statusBreakdown, "status", "count");
      })
      .catch(() => {
        contentEl.innerHTML = `<p class="text-danger">Failed to load analytics.</p>`;
      });
  }

  // ---------------- SUBMISSIONS (public pay-then-submit paper flow) ----------------
  function renderSubmissionsTab(page, statusFilter = "") {
    Promise.all([api.get("/admin/submissions", { page, status: statusFilter || undefined }), api.get("/journals")])
      .then(([subsRes, journals]) => {
        const journalOptions = (selectedId) =>
          journals.map((j) => `<option value="${j.id}" ${String(j.id) === String(selectedId) ? "selected" : ""}>${esc(j.name)} (${esc(j.short_name)})</option>`).join("");

        const rows = subsRes.rows
          .map((s) => {
            const canPublish = s.status !== "published";
            return `
          <tr>
            <td>
              <div class="fw-semibold">${esc(s.title)}</div>
              <div class="small text-muted">${esc(s.author_name)} · ${esc(s.email)}</div>
            </td>
            <td class="small">${esc(s.journal_name || "—")}</td>
            <td class="small" style="font-family:monospace;">${esc(s.payment_reference)}</td>
            <td>
              <select class="form-select form-select-sm" data-sub-status="${s.id}">
                ${Object.entries(SUBMISSION_STATUS_LABEL)
                  .map(([val, label]) => `<option value="${val}" ${val === s.status ? "selected" : ""}>${label}</option>`)
                  .join("")}
              </select>
            </td>
            <td class="small text-muted">${formatDateTime(s.created_at)}</td>
            <td class="d-flex flex-wrap gap-1">
              <a class="btn btn-sm btn-outline-navy" href="/api/admin/submissions/${s.id}/download" target="_blank" rel="noreferrer">Download</a>
              ${canPublish ? `<button class="btn btn-sm btn-navy" data-toggle-publish="${s.id}">Publish</button>` : ""}
              <button class="btn btn-sm btn-outline-danger" data-delete-sub="${s.id}">Delete</button>
            </td>
          </tr>
          <tr class="d-none" id="publish-row-${s.id}">
            <td colspan="6">
              <form class="card-siahssr p-3 mb-2" data-publish-form="${s.id}">
                <div class="row g-2">
                  <div class="col-md-6">
                    <label class="form-label small text-muted">Journal</label>
                    <select class="form-select form-select-sm" name="journal_id" required>${journalOptions(s.journal_id)}</select>
                  </div>
                  <div class="col-md-2"><label class="form-label small text-muted">Volume</label><input class="form-control form-control-sm" name="volume" /></div>
                  <div class="col-md-2"><label class="form-label small text-muted">Issue</label><input class="form-control form-control-sm" name="issue" /></div>
                  <div class="col-md-2"><label class="form-label small text-muted">DOI</label><input class="form-control form-control-sm" name="doi" /></div>
                  <div class="col-12"><label class="form-label small text-muted">Abstract</label><textarea class="form-control form-control-sm" name="abstract" rows="3" required></textarea></div>
                  <div class="col-12"><label class="form-label small text-muted">Keywords (comma separated)</label><input class="form-control form-control-sm" name="keywords" /></div>
                  <div class="col-12 d-flex gap-2 mt-1">
                    <button class="btn btn-sm btn-navy" type="submit">Publish as Paper</button>
                    <button class="btn btn-sm btn-outline-navy" type="button" data-cancel-publish="${s.id}">Cancel</button>
                  </div>
                </div>
              </form>
            </td>
          </tr>`;
          })
          .join("");

        contentEl.innerHTML = `
          <div class="d-flex justify-content-between align-items-center mb-2 flex-wrap gap-2">
            <select class="form-select form-select-sm" style="max-width:220px;" id="submissions-status-filter">
              <option value="">All statuses</option>
              ${Object.entries(SUBMISSION_STATUS_LABEL).map(([val, label]) => `<option value="${val}" ${val === statusFilter ? "selected" : ""}>${label}</option>`).join("")}
            </select>
          </div>
          ${subsRes.rows.length === 0 ? `<p class="text-muted">No submissions yet.</p>` : ""}
          <div class="table-responsive">
            <table class="table align-middle">
              <thead><tr><th>Paper</th><th>Journal</th><th>Payment Ref</th><th>Status</th><th>Submitted</th><th>Actions</th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
          <div id="submissions-pagination"></div>`;

        renderPagination(document.getElementById("submissions-pagination"), subsRes.page, subsRes.pages, (p) => renderSubmissionsTab(p, statusFilter));

        document.getElementById("submissions-status-filter").addEventListener("change", (e) => renderSubmissionsTab(1, e.target.value));

        contentEl.querySelectorAll("[data-sub-status]").forEach((sel) => {
          sel.addEventListener("change", async (e) => {
            await api.patch(`/admin/submissions/${sel.getAttribute("data-sub-status")}`, { status: e.target.value });
            renderSubmissionsTab(page, statusFilter);
          });
        });
        contentEl.querySelectorAll("[data-toggle-publish]").forEach((btn) => {
          btn.addEventListener("click", () => {
            document.getElementById(`publish-row-${btn.getAttribute("data-toggle-publish")}`).classList.toggle("d-none");
          });
        });
        contentEl.querySelectorAll("[data-cancel-publish]").forEach((btn) => {
          btn.addEventListener("click", () => {
            document.getElementById(`publish-row-${btn.getAttribute("data-cancel-publish")}`).classList.add("d-none");
          });
        });
        contentEl.querySelectorAll("[data-publish-form]").forEach((form) => {
          form.addEventListener("submit", async (e) => {
            e.preventDefault();
            const id = form.getAttribute("data-publish-form");
            const fd = new FormData(form);
            try {
              await api.post(`/admin/submissions/${id}/publish`, Object.fromEntries(fd.entries()));
              renderSubmissionsTab(page, statusFilter);
            } catch (err) {
              alert(err.data?.error || "Failed to publish");
            }
          });
        });
        contentEl.querySelectorAll("[data-delete-sub]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            if (!confirmDestructive("Delete this submission permanently?")) return;
            await api.del(`/admin/submissions/${btn.getAttribute("data-delete-sub")}`);
            renderSubmissionsTab(page, statusFilter);
          });
        });
      })
      .catch(() => {
        contentEl.innerHTML = `<p class="text-danger">Failed to load submissions.</p>`;
      });
  }

  // ---------------- PAPERS ----------------
  function paperEditFormHtml(p, journals, idPrefix) {
    const journalOptions = journals
      .map((j) => `<option value="${j.id}" ${String(j.id) === String(p.journal_id) ? "selected" : ""}>${esc(j.name)} (${esc(j.short_name)})</option>`)
      .join("");
    const statuses = ["submitted", "under_review", "accepted", "rejected", "published", "withdrawn"];
    return `
      <div class="row g-2">
        <div class="col-12"><label class="form-label small text-muted">Title</label><input class="form-control form-control-sm" name="title" value="${esc(p.title || "")}" required /></div>
        <div class="col-md-6"><label class="form-label small text-muted">Author Name</label><input class="form-control form-control-sm" name="author_name" value="${esc(p.author_name || "")}" ${idPrefix === "add" ? "required" : ""} /></div>
        <div class="col-md-6"><label class="form-label small text-muted">Author Designation</label><input class="form-control form-control-sm" name="author_designation" value="${esc(p.author_designation || "")}" /></div>
        <div class="col-md-6"><label class="form-label small text-muted">Institute / Address</label><input class="form-control form-control-sm" name="author_institute" value="${esc(p.author_institute || "")}" /></div>
        <div class="col-md-3"><label class="form-label small text-muted">Author Email</label><input class="form-control form-control-sm" name="author_email" value="${esc(p.author_email || "")}" /></div>
        <div class="col-md-3"><label class="form-label small text-muted">Author Contact</label><input class="form-control form-control-sm" name="author_contact" value="${esc(p.author_contact || "")}" /></div>
        <div class="col-12"><label class="form-label small text-muted">Abstract</label><textarea class="form-control form-control-sm" name="abstract" rows="3">${esc(p.abstract || "")}</textarea></div>
        <div class="col-12"><label class="form-label small text-muted">Keywords</label><input class="form-control form-control-sm" name="keywords" value="${esc(p.keywords || "")}" /></div>
        <div class="col-md-4"><label class="form-label small text-muted">Journal</label><select class="form-select form-select-sm" name="journal_id" required>${journalOptions}</select></div>
        <div class="col-md-2"><label class="form-label small text-muted">Volume</label><input class="form-control form-control-sm" name="volume" value="${esc(p.volume || "")}" /></div>
        <div class="col-md-2"><label class="form-label small text-muted">Issue</label><input class="form-control form-control-sm" name="issue" value="${esc(p.issue || "")}" /></div>
        <div class="col-md-4"><label class="form-label small text-muted">DOI</label><input class="form-control form-control-sm" name="doi" value="${esc(p.doi || "")}" /></div>
        <div class="col-md-4"><label class="form-label small text-muted">Status</label>
          <select class="form-select form-select-sm" name="status">${statuses.map((s) => `<option value="${s}" ${s === p.status ? "selected" : ""}>${STATUS_LABELS[s] || s}</option>`).join("")}</select>
        </div>
        ${idPrefix === "add" ? `<div class="col-md-8"><label class="form-label small text-muted">Article file (.docx or .pdf, optional)</label><input type="file" accept=".docx,.pdf" class="form-control form-control-sm" name="file" /></div>` : ""}
        <div class="col-12 d-flex gap-2 mt-1">
          <button class="btn btn-sm btn-navy" type="submit">${idPrefix === "add" ? "Add Paper" : "Save Changes"}</button>
          ${idPrefix !== "add" ? `<button class="btn btn-sm btn-outline-navy" type="button" data-cancel-edit="${p.id}">Cancel</button>` : ""}
        </div>
      </div>`;
  }

  function renderPapersTab(page) {
    Promise.all([api.get("/admin/papers", { page }), api.get("/journals")])
      .then(([papersRes, journals]) => {
        const rows = papersRes.rows
          .map(
            (p) => `
          <tr>
            <td class="fw-semibold">${esc(p.title)}</td>
            <td>${esc(p.author_name)}</td>
            <td>${esc(p.journal_name)}</td>
            <td>${statusBadgeHtml(p.status)}</td>
            <td class="d-flex flex-wrap gap-1">
              <a class="btn btn-sm btn-outline-navy" href="/api/papers/${p.id}/download" target="_blank" rel="noreferrer">Download</a>
              <button class="btn btn-sm btn-outline-navy" data-toggle-edit="${p.id}">Edit</button>
              ${p.status !== "published" ? `<button class="btn btn-sm btn-navy" data-publish="${p.id}">Publish</button>` : ""}
              <button class="btn btn-sm btn-outline-danger" data-delete-paper="${p.id}">Delete</button>
            </td>
          </tr>
          <tr class="d-none" id="edit-row-${p.id}">
            <td colspan="5"><form class="card-siahssr p-3 mb-2" data-edit-form="${p.id}">${paperEditFormHtml(p, journals, "edit")}</form></td>
          </tr>`
          )
          .join("");

        contentEl.innerHTML = `
          <div class="d-flex justify-content-between align-items-center mb-2">
            <button class="btn btn-sm btn-navy" id="toggle-add-paper"><i class="bi bi-plus-lg me-1"></i>Add Paper</button>
            <a class="btn btn-sm btn-outline-navy" href="/api/admin/export/papers.csv" target="_blank" rel="noreferrer"><i class="bi bi-download me-1"></i>Export CSV</a>
          </div>
          <form class="card-siahssr p-3 mb-3 d-none" id="add-paper-form">${paperEditFormHtml({}, journals, "add")}</form>
          <div class="table-responsive">
            <table class="table align-middle">
              <thead><tr><th>Title</th><th>Author</th><th>Journal</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
          <div id="papers-pagination"></div>`;

        renderPagination(document.getElementById("papers-pagination"), papersRes.page, papersRes.pages, renderPapersTab);

        document.getElementById("toggle-add-paper").addEventListener("click", () => {
          document.getElementById("add-paper-form").classList.toggle("d-none");
        });
        document.getElementById("add-paper-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const form = e.target;
          if (form.dataset.busy === "1") return; // ignore repeated clicks while uploading
          form.dataset.busy = "1";
          const btn = form.querySelector('button[type="submit"]');
          const label = btn.textContent;
          btn.disabled = true;
          btn.textContent = "Uploading… please wait";
          try {
            await api.post("/admin/papers", new FormData(form));
            renderPapersTab(page);
          } catch (err) {
            alert(err.data?.error || "Failed to add paper");
            form.dataset.busy = "0";
            btn.disabled = false;
            btn.textContent = label;
          }
        });

        contentEl.querySelectorAll("[data-toggle-edit]").forEach((btn) => {
          btn.addEventListener("click", () => {
            document.getElementById(`edit-row-${btn.getAttribute("data-toggle-edit")}`).classList.toggle("d-none");
          });
        });
        contentEl.querySelectorAll("[data-cancel-edit]").forEach((btn) => {
          btn.addEventListener("click", () => {
            document.getElementById(`edit-row-${btn.getAttribute("data-cancel-edit")}`).classList.add("d-none");
          });
        });
        contentEl.querySelectorAll("[data-edit-form]").forEach((form) => {
          form.addEventListener("submit", async (e) => {
            e.preventDefault();
            const id = form.getAttribute("data-edit-form");
            const fd = new FormData(form);
            try {
              await api.put(`/admin/papers/${id}`, Object.fromEntries(fd.entries()));
              renderPapersTab(page);
            } catch (err) {
              alert(err.data?.error || "Failed to update paper");
            }
          });
        });
        contentEl.querySelectorAll("[data-publish]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const volume = prompt("Volume number:") || "";
            const issue = prompt("Issue number:") || "";
            const doi = prompt("DOI (optional):") || "";
            await api.patch(`/admin/papers/${btn.getAttribute("data-publish")}/publish`, { volume, issue, doi });
            renderPapersTab(page);
          });
        });
        contentEl.querySelectorAll("[data-delete-paper]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            if (!confirmDestructive("Delete this paper permanently?")) return;
            await api.del(`/admin/papers/${btn.getAttribute("data-delete-paper")}`);
            renderPapersTab(page);
          });
        });
      })
      .catch(() => {
        contentEl.innerHTML = `<p class="text-danger">Failed to load papers.</p>`;
      });
  }

  // ---------------- JOURNALS ----------------
  const FALLBACK_LOGO = { IJDSSR: "/logo-ijdssr.png", JMRH: "/logo-jmrh.svg" };

  function renderJournalsTab() {
    api
      .get("/journals")
      .then((journals) => {
        contentEl.innerHTML = `
          <div class="card-siahssr p-4 mb-4">
            <h6 class="fw-bold mb-3">Add Journal</h6>
            <form id="journal-form" class="row g-2">
              <div class="col-md-6"><input class="form-control" name="name" placeholder="Full name" required /></div>
              <div class="col-md-2"><input class="form-control" name="short_name" placeholder="Short name" required /></div>
              <div class="col-md-4"><input class="form-control" name="description" placeholder="Description" /></div>
              <div class="col-12"><button class="btn btn-navy" type="submit">Add Journal</button></div>
            </form>
          </div>
          <div id="journals-list"></div>`;

        document.getElementById("journals-list").innerHTML = journals
          .map(
            (j) => `
          <div class="card-siahssr p-3 mb-3 d-flex flex-row align-items-center gap-3">
            <div class="journal-logo-frame-xs">
              <img src="${esc(j.logo_path ? fileUrl(j.logo_path) : FALLBACK_LOGO[j.short_name] || "/logo-site.png")}" alt="" />
            </div>
            <div class="flex-grow-1">
              <div class="fw-bold">${esc(j.name)}</div>
              <div class="small text-muted">${esc(j.short_name)} · Vol ${esc(j.current_volume)}, Issue ${esc(j.current_issue)}</div>
            </div>
            <label class="btn btn-sm btn-outline-navy mb-0">
              Change Logo
              <input type="file" accept="image/*" hidden data-logo="${j.id}" />
            </label>
          </div>`
          )
          .join("");

        document.getElementById("journal-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          await api.post("/journals", Object.fromEntries(fd.entries()));
          e.target.reset();
          renderJournalsTab();
        });

        contentEl.querySelectorAll("[data-logo]").forEach((input) => {
          input.addEventListener("change", async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            const fd = new FormData();
            fd.append("logo", file);
            await api.post(`/journals/${input.getAttribute("data-logo")}/logo`, fd);
            renderJournalsTab();
          });
        });
      })
      .catch(() => {
        contentEl.innerHTML = `<p class="text-danger">Failed to load journals.</p>`;
      });
  }

  // ---------------- EDITORIAL BOARD ----------------
  function renderBoardTab() {
    api
      .get("/board")
      .then((members) => {
        contentEl.innerHTML = `
          <div class="card-siahssr p-4 mb-4">
            <h6 class="fw-bold mb-3" id="board-form-title">Add Board Member</h6>
            <form id="board-form" class="row g-2">
              <input type="hidden" name="journal_id" value="" />
              <div class="col-md-4"><input class="form-control" name="name" placeholder="Name" required /></div>
              <div class="col-md-4"><input class="form-control" name="designation" placeholder="Designation" /></div>
              <div class="col-md-4"><input class="form-control" name="affiliation" placeholder="Affiliation" /></div>
              <div class="col-md-4"><input class="form-control" name="country" placeholder="Country (e.g. Malaysia)" /></div>
              <div class="col-md-4"><input type="email" class="form-control" name="email" placeholder="Email" /></div>
              <div class="col-md-4"><input class="form-control" name="expertise" placeholder="Expertise" /></div>
              <div class="col-md-8"><textarea class="form-control" name="bio" rows="2" placeholder="Short bio"></textarea></div>
              <div class="col-md-4"><input type="number" class="form-control" name="sort_order" placeholder="Display order (0 = first)" /></div>
              <div class="col-md-6"><input type="file" accept="image/*" class="form-control" name="photo" /><div class="form-text" id="board-photo-hint"></div></div>
              <div class="col-12 d-flex gap-2">
                <button class="btn btn-navy" type="submit" id="board-submit-btn">Add Member</button>
                <button class="btn btn-outline-secondary d-none" type="button" id="board-cancel-btn">Cancel edit</button>
              </div>
            </form>
          </div>
          <div id="board-list"></div>`;

        document.getElementById("board-list").innerHTML = members
          .map(
            (m) => `
          <div class="card-siahssr p-3 mb-2 d-flex flex-row align-items-center gap-3">
            <div class="flex-grow-1">
              <div class="fw-bold">${esc(m.name)}</div>
              <div class="small text-muted">${esc(m.designation)} — ${esc(m.affiliation)}${m.country ? ` — ${esc(m.country)}` : ""}</div>
            </div>
            <button class="btn btn-sm btn-outline-primary" data-edit-member="${m.id}">Edit</button>
            <button class="btn btn-sm btn-outline-danger" data-remove-member="${m.id}">Remove</button>
          </div>`
          )
          .join("");

        const form = document.getElementById("board-form");
        const titleEl = document.getElementById("board-form-title");
        const submitBtn = document.getElementById("board-submit-btn");
        const cancelBtn = document.getElementById("board-cancel-btn");
        const photoHint = document.getElementById("board-photo-hint");
        let editingId = null;

        function resetForm() {
          editingId = null;
          form.reset();
          form.elements.journal_id.value = "";
          titleEl.textContent = "Add Board Member";
          submitBtn.textContent = "Add Member";
          cancelBtn.classList.add("d-none");
          photoHint.textContent = "";
        }

        function startEdit(m) {
          editingId = m.id;
          form.reset();
          ["name", "designation", "affiliation", "country", "email", "expertise", "bio"].forEach((f) => {
            form.elements[f].value = m[f] || "";
          });
          form.elements.sort_order.value = m.sort_order ?? "";
          form.elements.journal_id.value = m.journal_id || "";
          titleEl.textContent = `Edit Board Member — ${m.name}`;
          submitBtn.textContent = "Save Changes";
          cancelBtn.classList.remove("d-none");
          photoHint.textContent = m.photo_path ? "Leave empty to keep the current photo." : "";
          form.scrollIntoView({ behavior: "smooth", block: "start" });
        }

        form.addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(form);
          try {
            if (editingId) await api.put(`/board/${editingId}`, fd);
            else await api.post("/board", fd);
            renderBoardTab();
          } catch (err) {
            alert((err && err.message) || "Could not save the board member");
          }
        });
        cancelBtn.addEventListener("click", resetForm);

        contentEl.querySelectorAll("[data-edit-member]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const m = members.find((x) => String(x.id) === btn.getAttribute("data-edit-member"));
            if (m) startEdit(m);
          });
        });
        contentEl.querySelectorAll("[data-remove-member]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            if (!confirm("Remove this board member?")) return;
            await api.del(`/board/${btn.getAttribute("data-remove-member")}`);
            renderBoardTab();
          });
        });
      })
      .catch(() => {
        contentEl.innerHTML = `<p class="text-danger">Failed to load board members.</p>`;
      });
  }

  // ---------------- FAQ ----------------
  function renderFaqTab() {
    api
      .get("/faq")
      .then((faqs) => {
        contentEl.innerHTML = `
          <form id="faq-form" class="card-siahssr p-4 mb-4 row g-2">
            <div class="col-md-6"><input class="form-control" name="question" placeholder="Question" required /></div>
            <div class="col-md-6"><input class="form-control" name="category" placeholder="Category" value="general" /></div>
            <div class="col-12"><textarea class="form-control" name="answer" placeholder="Answer" required></textarea></div>
            <div class="col-12"><button class="btn btn-navy" type="submit">Add FAQ</button></div>
          </form>
          <div id="faq-list"></div>`;

        document.getElementById("faq-list").innerHTML = faqs
          .map(
            (f) => `
          <div class="card-siahssr p-3 mb-2">
            <div class="d-flex justify-content-between">
              <strong>${esc(f.question)}</strong>
              <button class="btn btn-sm btn-outline-danger" data-remove-faq="${f.id}">Delete</button>
            </div>
            <p class="small text-muted mb-0">${esc(f.answer)}</p>
          </div>`
          )
          .join("");

        document.getElementById("faq-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          await api.post("/faq", Object.fromEntries(fd.entries()));
          renderFaqTab();
        });
        contentEl.querySelectorAll("[data-remove-faq]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            await api.del(`/faq/${btn.getAttribute("data-remove-faq")}`);
            renderFaqTab();
          });
        });
      })
      .catch(() => {
        contentEl.innerHTML = `<p class="text-danger">Failed to load FAQs.</p>`;
      });
  }

  // ---------------- EVENTS & NEWS ----------------
  function renderEventsTab() {
    api
      .get("/admin/events")
      .then((events) => {
        contentEl.innerHTML = `
          <form id="event-form" class="card-siahssr p-4 mb-4 row g-2">
            <div class="col-md-6"><input class="form-control" name="title" placeholder="Title" required /></div>
            <div class="col-md-3">
              <select class="form-select" name="event_type">
                <option value="conference">Conference</option>
                <option value="workshop">Workshop</option>
                <option value="training">Training Programme</option>
                <option value="seminar">Seminar</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div class="col-md-3"><input type="date" class="form-control" name="event_date" /></div>
            <div class="col-md-6"><input class="form-control" name="location" placeholder="Location" /></div>
            <div class="col-12"><textarea class="form-control" name="description" placeholder="Description"></textarea></div>
            <div class="col-12"><button class="btn btn-navy" type="submit">Add Event</button></div>
          </form>
          <div id="events-list"></div>`;

        document.getElementById("events-list").innerHTML = events
          .map(
            (e) => `
          <div class="card-siahssr p-3 mb-2 d-flex flex-row justify-content-between align-items-center">
            <div>
              <div class="fw-bold">${esc(e.title)} <span class="badge bg-navy ms-1">${esc(e.event_type)}</span></div>
              <div class="small text-muted">${e.event_date ? formatDate(e.event_date) : "No date set"}${e.location ? ` · ${esc(e.location)}` : ""}</div>
            </div>
            <button class="btn btn-sm btn-outline-danger" data-remove-event="${e.id}">Delete</button>
          </div>`
          )
          .join("");

        document.getElementById("event-form").addEventListener("submit", async (ev) => {
          ev.preventDefault();
          const fd = new FormData(ev.target);
          await api.post("/admin/events", Object.fromEntries(fd.entries()));
          ev.target.reset();
          renderEventsTab();
        });
        contentEl.querySelectorAll("[data-remove-event]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            if (!confirmDestructive("Delete this event?")) return;
            await api.del(`/admin/events/${btn.getAttribute("data-remove-event")}`);
            renderEventsTab();
          });
        });
      })
      .catch(() => {
        contentEl.innerHTML = `<p class="text-danger">Failed to load events.</p>`;
      });
  }

  // ---------------- NOTICES (homepage notice board) ----------------
  function renderNoticesTab() {
    api
      .get("/admin/notices")
      .then((notices) => {
        contentEl.innerHTML = `
          <form id="notice-form" class="card-siahssr p-4 mb-4 row g-2">
            <div class="col-md-8"><input class="form-control" name="title" placeholder="Notice title" required /></div>
            <div class="col-md-4"><input type="file" accept=".jpg,.jpeg,.png,.webp,.gif" class="form-control" name="image" required /></div>
            <div class="col-12 form-text">Image files only (JPG, PNG, WEBP, GIF), up to 150MB. Shown on the homepage sidebar, newest first.</div>
            <div class="col-12"><button class="btn btn-navy" type="submit">Post Notice</button></div>
          </form>
          <div class="row g-3" id="notices-admin-list"></div>`;

        document.getElementById("notices-admin-list").innerHTML = notices
          .map(
            (n) => `
          <div class="col-md-4 col-sm-6">
            <div class="card-siahssr p-2 h-100 d-flex flex-column">
              <img src="${esc(n.image_path)}" alt="${esc(n.title)}" class="notice-card-img mb-2" style="border-radius:6px;" />
              <div class="fw-semibold small flex-grow-1">${esc(n.title)}</div>
              <div class="small text-muted mb-2">${formatDateTime(n.created_at)}</div>
              <button class="btn btn-sm btn-outline-danger" data-remove-notice="${n.id}">Delete</button>
            </div>
          </div>`
          )
          .join("");

        document.getElementById("notice-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          if (!fd.get("title") || !fd.get("image") || fd.get("image").size === 0) return;
          await api.post("/admin/notices", fd);
          renderNoticesTab();
        });
        contentEl.querySelectorAll("[data-remove-notice]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            if (!confirmDestructive("Delete this notice?")) return;
            await api.del(`/admin/notices/${btn.getAttribute("data-remove-notice")}`);
            renderNoticesTab();
          });
        });
      })
      .catch(() => {
        contentEl.innerHTML = `<p class="text-danger">Failed to load notices.</p>`;
      });
  }

  // ---------------- USERS ----------------
  function renderUsersTab(page) {
    api
      .get("/admin/users", { page })
      .then((data) => {
        const rows = data.rows
          .map(
            (u) => `
          <tr>
            <td>${esc(u.name)}</td>
            <td>${esc(u.email)}</td>
            <td class="small text-muted">${esc(u.orcid || "—")}</td>
            <td>
              <select class="form-select form-select-sm" data-role="${u.id}">
                <option value="author" ${u.role === "author" ? "selected" : ""}>Author</option>
                <option value="reviewer" ${u.role === "reviewer" ? "selected" : ""}>Reviewer</option>
                <option value="admin" ${u.role === "admin" ? "selected" : ""}>Admin</option>
              </select>
            </td>
            <td class="small text-muted">${u.last_login ? formatDateTime(u.last_login) : "Never"}</td>
            <td><button class="btn btn-sm btn-outline-danger" data-delete-user="${u.id}" data-name="${esc(u.name)}">Delete</button></td>
          </tr>`
          )
          .join("");

        contentEl.innerHTML = `
          <div class="card-siahssr p-3 mb-3">
            <h6 class="fw-bold mb-2">Add a login</h6>
            <p class="small text-muted mb-3">Public sign-up is off — this site is admin-login-only — so new dashboard logins are created here.</p>
            <form id="add-user-form" class="row g-2">
              <div class="col-md-4"><input class="form-control form-control-sm" name="name" placeholder="Name" required /></div>
              <div class="col-md-4"><input type="email" class="form-control form-control-sm" name="email" placeholder="Email" required /></div>
              <div class="col-md-3"><input type="password" class="form-control form-control-sm" name="password" placeholder="Password" required minlength="6" /></div>
              <div class="col-md-1"><button class="btn btn-navy btn-sm w-100" type="submit">Add</button></div>
            </form>
          </div>
          <div class="d-flex justify-content-end mb-2">
            <a class="btn btn-sm btn-outline-navy" href="/api/admin/export/users.csv" target="_blank" rel="noreferrer"><i class="bi bi-download me-1"></i>Export CSV</a>
          </div>
          <div class="table-responsive">
            <table class="table align-middle">
              <thead><tr><th>Name</th><th>Email</th><th>ORCID</th><th>Role</th><th>Last Login</th><th></th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
          <div id="users-pagination"></div>`;

        renderPagination(document.getElementById("users-pagination"), data.page, data.pages, renderUsersTab);

        document.getElementById("add-user-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            await api.post("/admin/users", Object.fromEntries(fd.entries()));
            e.target.reset();
            renderUsersTab(1);
          } catch (err) {
            alert(err.data?.error || "Failed to add user");
          }
        });

        contentEl.querySelectorAll("[data-role]").forEach((sel) => {
          sel.addEventListener("change", async (e) => {
            await api.patch(`/admin/users/${sel.getAttribute("data-role")}/role`, { role: e.target.value });
            renderUsersTab(page);
          });
        });
        contentEl.querySelectorAll("[data-delete-user]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const name = btn.getAttribute("data-name");
            if (!confirmDestructive(`Delete user "${name}"? This also deletes their papers.`)) return;
            await api.del(`/admin/users/${btn.getAttribute("data-delete-user")}`);
            renderUsersTab(page);
          });
        });
      })
      .catch(() => {
        contentEl.innerHTML = `<p class="text-danger">Failed to load users.</p>`;
      });
  }

  // ---------------- CONTACT MESSAGES ----------------
  function renderMessagesTab() {
    api
      .get("/admin/contact-messages")
      .then((messages) => {
        contentEl.innerHTML = `
          <div class="d-flex justify-content-end mb-2">
            <a class="btn btn-sm btn-outline-navy" href="/api/admin/export/contact-messages.csv" target="_blank" rel="noreferrer"><i class="bi bi-download me-1"></i>Export CSV</a>
          </div>
          ${messages.length === 0 ? `<p class="text-muted">No messages yet.</p>` : ""}
          <div id="messages-list"></div>`;

        document.getElementById("messages-list").innerHTML = messages
          .map(
            (m) => `
          <div class="card-siahssr p-3 mb-2" style="opacity:${m.is_read ? 0.7 : 1};">
            <div class="d-flex justify-content-between flex-wrap">
              <div>
                <strong>${esc(m.subject || "(no subject)")}</strong>
                <span class="small text-muted ms-2">${esc(m.name)} &lt;${esc(m.email)}&gt;</span>
              </div>
              <div class="d-flex gap-1">
                <button class="btn btn-sm btn-outline-navy" data-toggle-read="${m.id}" data-read="${m.is_read ? 1 : 0}">${m.is_read ? "Mark Unread" : "Mark Read"}</button>
                <button class="btn btn-sm btn-outline-danger" data-remove-message="${m.id}">Delete</button>
              </div>
            </div>
            <p class="small mb-0 mt-2">${esc(m.message)}</p>
            <p class="small text-muted mb-0 mt-1">${formatDateTime(m.created_at)}</p>
          </div>`
          )
          .join("");

        contentEl.querySelectorAll("[data-toggle-read]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const isRead = btn.getAttribute("data-read") === "1";
            await api.patch(`/admin/contact-messages/${btn.getAttribute("data-toggle-read")}/read`, { is_read: !isRead });
            renderMessagesTab();
          });
        });
        contentEl.querySelectorAll("[data-remove-message]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            if (!confirmDestructive("Delete this message?")) return;
            await api.del(`/admin/contact-messages/${btn.getAttribute("data-remove-message")}`);
            renderMessagesTab();
          });
        });
      })
      .catch(() => {
        contentEl.innerHTML = `<p class="text-danger">Failed to load messages.</p>`;
      });
  }

  // ---------------- AUDIT LOG ----------------
  function renderAuditLogTab(page) {
    api
      .get("/admin/audit-log", { page })
      .then((data) => {
        const rows = data.rows
          .map(
            (l) => `
          <tr>
            <td class="small">${formatDateTime(l.created_at)}</td>
            <td class="small">${esc(l.admin_name || "—")}</td>
            <td class="small">${esc(l.action)}</td>
            <td class="small text-muted" style="max-width:320px;word-break:break-word;">${esc(l.details)}</td>
          </tr>`
          )
          .join("");

        contentEl.innerHTML = `
          <div class="table-responsive">
            <table class="table align-middle table-sm">
              <thead><tr><th>When</th><th>Admin</th><th>Action</th><th>Details</th></tr></thead>
              <tbody>${rows || `<tr><td colspan="4" class="text-muted">No actions logged yet.</td></tr>`}</tbody>
            </table>
          </div>
          <div id="audit-pagination"></div>`;

        renderPagination(document.getElementById("audit-pagination"), data.page, data.pages, renderAuditLogTab);
      })
      .catch(() => {
        contentEl.innerHTML = `<p class="text-danger">Failed to load the audit log.</p>`;
      });
  }

  // ---------------- SITE CONTENT ----------------
  function renderSiteContentTab() {
    const SETTINGS_KEYS = ["hero_title", "tagline", "vision_text", "guidelines_text", "contact_phone_1", "contact_phone_2", "contact_email", "contact_website", "contact_address"];
    const SECTION_LABELS = { core_value: "Core Values", objective: "Objectives", mission: "Mission" };

    Promise.all([api.get("/admin/settings"), api.get("/admin/about-items"), api.get("/admin/announcements"), api.get("/admin/documents")])
      .then(([settings, aboutItems, announcements, documents]) => {
        function itemsFor(section) {
          return aboutItems.filter((i) => i.section === section);
        }

        const settingsFieldsHtml = SETTINGS_KEYS.map((key) => {
          const isTextarea = key === "vision_text" || key === "guidelines_text";
          const value = esc(settings[key] || "");
          const control = isTextarea
            ? `<textarea class="form-control form-control-sm" rows="3" data-setting="${key}">${value}</textarea>`
            : `<input class="form-control form-control-sm" data-setting="${key}" value="${value}" />`;
          return `<div class="mb-2"><label class="form-label small text-muted">${esc(key.replace(/_/g, " "))}</label>${control}</div>`;
        }).join("");

        const sectionsHtml = ["core_value", "objective", "mission"]
          .map(
            (section) => `
          <div class="card-siahssr p-4 mb-4" data-section-card="${section}">
            <h6 class="fw-bold mb-3">${SECTION_LABELS[section]}</h6>
            <div class="d-flex gap-2 mb-3">
              <input class="form-control" data-new-item="${section}" placeholder="New ${SECTION_LABELS[section].toLowerCase().slice(0, -1)}…" />
              <button class="btn btn-navy" data-add-item="${section}">Add</button>
            </div>
            <div style="max-height:180px;overflow-y:auto;" data-item-list="${section}">
              ${itemsFor(section)
                .map((o) => `<div class="d-flex justify-content-between border-bottom py-1"><span class="small">${esc(o.text)}</span><button class="btn btn-sm btn-outline-danger" data-remove-item="${o.id}">×</button></div>`)
                .join("")}
            </div>
          </div>`
          )
          .join("");

        contentEl.innerHTML = `
          <div class="row g-4">
            <div class="col-md-6">
              <div class="card-siahssr p-4">
                <h6 class="fw-bold mb-3">Navbar Logo</h6>
                <input type="file" accept="image/*" class="form-control" id="site-logo-input" />
              </div>

              <form id="settings-form" class="card-siahssr p-4 mt-4">
                <h6 class="fw-bold mb-3">Homepage, Vision &amp; Contact Text</h6>
                ${settingsFieldsHtml}
                <button class="btn btn-navy mt-2" type="submit">Save Settings</button>
              </form>

              <div class="card-siahssr p-4 mt-4">
                <h6 class="fw-bold mb-3">Institute Documents</h6>
                <form id="document-form" class="mb-3">
                  <input class="form-control form-control-sm mb-2" name="title" placeholder="Document title" />
                  <input type="file" accept=".docx" class="form-control form-control-sm mb-2" name="file" />
                  <div class="form-text small mb-2">Word (.docx) files only</div>
                  <input type="hidden" name="category" value="institute" />
                  <button class="btn btn-sm btn-navy" type="submit">Upload Document</button>
                </form>
                <div id="documents-list">
                  ${documents.map((d) => `<div class="d-flex justify-content-between border-bottom py-1"><span class="small">${esc(d.title)}</span><button class="btn btn-sm btn-outline-danger" data-remove-doc="${d.id}">×</button></div>`).join("")}
                </div>
              </div>
            </div>

            <div class="col-md-6">
              ${sectionsHtml}
              <div class="card-siahssr p-4">
                <h6 class="fw-bold mb-3">Announcements</h6>
                <form id="announcement-form" class="mb-3">
                  <input class="form-control mb-2" name="title" placeholder="Title" />
                  <textarea class="form-control mb-2" name="content" placeholder="Content"></textarea>
                  <button class="btn btn-navy" type="submit">Add Announcement</button>
                </form>
                <div id="announcements-list">
                  ${announcements.map((a) => `<div class="d-flex justify-content-between border-bottom py-1"><span class="small fw-semibold">${esc(a.title)}</span><button class="btn btn-sm btn-outline-danger" data-remove-announcement="${a.id}">×</button></div>`).join("")}
                </div>
              </div>
            </div>
          </div>`;

        document.getElementById("site-logo-input").addEventListener("change", async (e) => {
          const file = e.target.files[0];
          if (!file) return;
          const fd = new FormData();
          fd.append("logo", file);
          await api.post("/admin/settings/logo", fd);
        });

        document.getElementById("settings-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const payload = {};
          contentEl.querySelectorAll("[data-setting]").forEach((el) => (payload[el.getAttribute("data-setting")] = el.value));
          await api.put("/admin/settings", payload);
          alert("Settings saved");
        });

        contentEl.querySelectorAll("[data-add-item]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const section = btn.getAttribute("data-add-item");
            const input = contentEl.querySelector(`[data-new-item="${section}"]`);
            const text = input.value;
            if (!text || !text.trim()) return;
            const count = itemsFor(section).length;
            await api.post("/admin/about-items", { section, text, sort_order: count });
            renderSiteContentTab();
          });
        });
        contentEl.querySelectorAll("[data-remove-item]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            await api.del(`/admin/about-items/${btn.getAttribute("data-remove-item")}`);
            renderSiteContentTab();
          });
        });

        document.getElementById("announcement-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const payload = Object.fromEntries(fd.entries());
          if (!payload.title || !payload.title.trim()) return;
          await api.post("/admin/announcements", payload);
          renderSiteContentTab();
        });
        contentEl.querySelectorAll("[data-remove-announcement]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            await api.del(`/admin/announcements/${btn.getAttribute("data-remove-announcement")}`);
            renderSiteContentTab();
          });
        });

        document.getElementById("document-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          if (!fd.get("title") || !fd.get("file") || fd.get("file").size === 0) return;
          await api.post("/admin/documents", fd);
          renderSiteContentTab();
        });
        contentEl.querySelectorAll("[data-remove-doc]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            await api.del(`/admin/documents/${btn.getAttribute("data-remove-doc")}`);
            renderSiteContentTab();
          });
        });
      })
      .catch(() => {
        contentEl.innerHTML = `<p class="text-danger">Failed to load site content.</p>`;
      });
  }

  renderTabNav();
  renderCurrentTab();
}
