function approvalGroup(event) {
  if (proposalPublished(event)) return "published";
  if ([event.event_approval, event.budget_approval, event.fee_approval].includes("Rejected")) return "changes";
  return "review";
}

async function renderAdminApprovals() {
  const conflictNotices = (await api("/notifications").catch(() => []))
    .filter(item => ["capacity", "venue", "schedule"].includes(item.kind));
  const counts = {
    all: events.length,
    review: events.filter(event => approvalGroup(event) === "review").length,
    changes: events.filter(event => approvalGroup(event) === "changes").length,
    published: events.filter(event => approvalGroup(event) === "published").length
  };
  const filters = [
    ["all", "All Proposals"],
    ["review", "Awaiting Review"],
    ["changes", "Changes Requested"],
    ["published", "Published"]
  ];
  const stages = [
    ["Event Review", "event_approval"],
    ["Budget Review", "budget_approval"],
    ["Entry Fee", "fee_approval"]
  ];

  const cards = events.map(event => {
    const group = approvalGroup(event);
    const status = group === "published" ? "Published" : group === "changes" ? "Changes Requested" : "In Review";
    const eventConflicts = conflictNotices.filter(item => item.eventId === event.id);
    return `<article class="panel approval-work-item ${eventConflicts.length ? "has-conflict" : ""}" id="proposal-${event.id}" tabindex="-1" data-approval-card data-approval-group="${group}">
      <div class="approval-work-head">
        <div>
          <div class="approval-event-meta"><span class="tag">${esc(event.category)}</span><span>Proposal #${event.id}</span><span>Assigned to ${esc(event.assigned_admin_name||'this HOD / Admin')}</span></div>
          <h3>${esc(event.title)}</h3>
          <p>${esc(event.day)} · ${formatTime(event.start_time)}–${formatTime(event.end_time)} · ${esc(event.venue)}</p>
        </div>
        <span class="approval-status approval-status--${group}">${status}</span>
      </div>
      ${eventConflicts.map(item => `<div class="approval-conflict-inline"><strong>${esc(item.title)}</strong><span>${esc(item.detail)}</span></div>`).join("")}
      <div class="approval-facts" aria-label="Proposal details">
        <div><span>Proposed Budget</span><strong>₹${Number(event.budget || 0).toLocaleString('en-IN')}</strong></div>
        <div><span>Entry Fee</span><strong>${event.price ? `₹${Number(event.price).toLocaleString('en-IN')}` : "Free"}</strong></div>
        <div><span>Capacity</span><strong>${Number(event.capacity).toLocaleString('en-IN')} seats</strong></div>
      </div>
      <div class="approval-stages" aria-label="Approval progress">${stages.map(([label, key]) => {
        const stage = event[key] || "Pending";
        return `<div class="approval-stage" data-state="${stage.toLowerCase()}">
          <span class="approval-stage-dot" aria-hidden="true"></span>
          <span class="approval-stage-copy"><strong>${label}</strong><small>${stage === "Rejected" ? "Changes Requested" : stage}</small></span>
        </div>`;
      }).join("")}</div>
      ${event.review_note ? `<p class="approval-review-note"><strong>Last note:</strong> ${esc(event.review_note)}</p>` : ""}
      ${eventDiscussion(event)}
      <details class="approval-controls">
        <summary><span>Review Proposal</span><small>Event · Budget · Entry Fee</small></summary>
        <form class="approval-form" data-review-event="${event.id}" data-revision="${event.revision}">
          <div class="approval-decision-grid">${stages.map(([label, key]) => `<label>${label}
            <select name="${key}" aria-label="${label} decision for ${esc(event.title)}">
              ${["Pending", "Approved", "Rejected"].map(option => `<option ${event[key] === option ? "selected" : ""}>${option}</option>`).join("")}
            </select>
          </label>`).join("")}</div>
          <label class="approval-feedback">Feedback for Organizer <span>(Required when requesting changes)</span>
            <textarea name="note" maxlength="1000" rows="3" placeholder="Explain the change needed or share a review note">${esc(event.review_note || "")}</textarea>
          </label>
          <p class="error" role="alert"></p>
          <button class="primary" type="submit">Save Review</button>
        </form>
      </details>
      <details class="approval-history" data-review-history data-event-id="${event.id}">
        <summary><span>Approval History</span><small>View past admin decisions</small></summary>
        <div class="approval-history-body" aria-live="polite"><p class="small">Open to load this event’s review history.</p></div>
      </details>
    </article>`;
  }).join("");

  return `<div class="approval-center">
    ${conflictNotices.length ? `<section class="approval-conflict-panel" aria-label="Active event conflicts">
      <span class="approval-conflict-mark" aria-hidden="true">!</span><div class="approval-conflict-copy"><strong>${conflictNotices.length} Schedule & Venue Alert${conflictNotices.length === 1 ? "" : "s"}</strong>
      <p>Review the highlighted proposals for overlapping schedules, venue bookings or capacity limits.</p></div>
      <ul>${conflictNotices.slice(0, 5).map(item => `<li><button type="button" data-conflict-focus="${item.eventId || ""}">${esc(item.title)} · ${esc(item.detail)}</button></li>`).join("")}</ul>
    </section>` : ""}
    <section class="approval-intro">
      <div class="approval-intro-copy"><span class="approval-kicker">EVENT GOVERNANCE</span>
        <h2>Event Approvals</h2>
        <p>Review each organizer proposal across event details, budget and entry fee. All three decisions must be approved before publication.</p>
      </div>
      <div class="approval-total"><strong>${counts.all}</strong><span>Total Proposals</span></div>
    </section>
    <div class="approval-metrics" role="group" aria-label="Filter event proposals">${filters.map(([key, label], index) => `<button type="button" class="approval-metric ${index === 0 ? "is-active" : ""}" data-approval-filter="${key}" aria-pressed="${index === 0}">
      <span>${label}</span><strong>${counts[key]}</strong>
    </button>`).join("")}</div>
    <div class="approval-tools"><h3>Proposal Queue</h3><span id="approvalResultCount" class="approval-filter-note" aria-live="polite">Showing ${counts.all} proposals</span></div>
    <div class="approval-list">${cards || `<section class="panel approval-empty"><h3>No Proposals Yet</h3><p>Organizer proposals will appear here when submitted.</p></section>`}
      <section id="approvalFilterEmpty" class="panel approval-empty" hidden><h3>No Matching Proposals</h3><p>Choose another status to view more proposals.</p></section>
    </div>
  </div>`;
}

function bindApprovalFilters() {
  const buttons = [...document.querySelectorAll("[data-approval-filter]")];
  if (!buttons.length) return;
  const cards = [...document.querySelectorAll("[data-approval-card]")];
  const empty = $("approvalFilterEmpty");
  const resultCount = $("approvalResultCount");
  buttons.forEach(button => button.addEventListener("click", () => {
    const filter = button.dataset.approvalFilter;
    buttons.forEach(option => {
      const active = option === button;
      option.classList.toggle("is-active", active);
      option.setAttribute("aria-pressed", String(active));
    });
    let visible = 0;
    cards.forEach(card => {
      card.hidden = filter !== "all" && card.dataset.approvalGroup !== filter;
      if (!card.hidden) visible += 1;
    });
    if (empty) empty.hidden = visible > 0;
    if (resultCount) resultCount.textContent = `Showing ${visible} of ${cards.length} proposals`;
  }));

  document.querySelectorAll("[data-review-history]").forEach(details => {
    let loaded = false;
    details.addEventListener("toggle", async () => {
      if (!details.open || loaded) return;
      const body = details.querySelector(".approval-history-body");
      body.innerHTML = '<p class="small">Loading review history…</p>';
      try {
        const rows = await api(`/events/${details.dataset.eventId}/reviews`);
        body.innerHTML = rows.length ? rows.map(row => {
          const decisions = [["Event", row.event_approval], ["Budget", row.budget_approval], ["Entry Fee", row.fee_approval]]
            .map(([label, value]) => `<span>${label}: <b>${esc(value)}</b></span>`).join("");
          const date = row.created_at ? new Date(`${String(row.created_at).replace(" ", "T")}Z`).toLocaleString() : "Date unavailable";
          return `<article class="approval-history-entry"><div><strong>Revision ${Number(row.revision)}</strong><span>${esc(row.reviewer)} · ${esc(date)}</span></div><div class="approval-history-decisions">${decisions}</div>
            <p>Budget ₹${Number(row.budget || 0).toLocaleString("en-IN")} · Entry fee ${row.price ? `₹${Number(row.price).toLocaleString("en-IN")}` : "Free"}</p>
            ${row.note ? `<blockquote>${esc(row.note)}</blockquote>` : ""}</article>`;
        }).join("") : '<p class="small">No admin reviews recorded yet.</p>';
        loaded = true;
      } catch (error) {
        body.innerHTML = `<p class="error" role="alert">${esc(error.message)}</p>`;
      }
    });
  });

  document.querySelectorAll("[data-conflict-focus]").forEach(button => button.addEventListener("click", () => {
    const card = $(`proposal-${button.dataset.conflictFocus}`);
    card?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "center" });
    card?.focus({ preventScroll: true });
  }));
}

const bindApprovalCenter = bindWorkflow;
bindWorkflow = function () {
  bindApprovalCenter();
  bindApprovalFilters();
};
