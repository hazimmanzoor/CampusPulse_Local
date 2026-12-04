/* Keep every role's sidebar in the same predictable feature order. */
const PORTAL_NAV_ORDER = Object.freeze([
  "overview",
  "events",
  "tickets",
  "rules",
  "queries",
  "team",
  "assignments",
  "registrations",
  "earnings",
  "passes",
  "agents",
  "calendar",
  "assistant",
  "approvals",
  "payroll"
]);

const PORTAL_NAV_LABELS = Object.freeze({
  overview: "Overview",
  events: "Events",
  tickets: "My Tickets",
  rules: "Student Rules",
  team: "People & Roles",
  assignments: "Assignments",
  registrations: "Event Registrations",
  earnings: "Earnings",
  queries: "Support",
  passes: "Student Passes",
  agents: "AI Specialists",
  calendar: "Calendar",
  assistant: "Campus Assistant",
  approvals: "Event Approvals",
  payroll: "Worker Payroll"
});

function orderPortalNavigation() {
  const nav = document.getElementById("nav");
  if (!nav) return;
  const rank = new Map(PORTAL_NAV_ORDER.map((key, index) => [key, index]));
  const buttons = Array.from(nav.querySelectorAll(":scope > button[data-nav]"));
  buttons.sort((a, b) => (rank.get(a.dataset.nav) ?? 999) - (rank.get(b.dataset.nav) ?? 999));
  buttons.forEach((button) => nav.appendChild(button));
  buttons.forEach((button) => {
    const key = button.dataset.nav;
    const icon = {
      overview: "⌂", events: "◷", tickets: "♧", team: "♙", assignments: "☑",
      registrations: "▤", earnings: "₹", passes: "◇", agents: "✦",
      rules: "⚑", calendar: "▦", assistant: "✧", queries: "✉",
      approvals: "✓", payroll: "₹"
    }[key] || "•";
    button.textContent = `${icon} ${PORTAL_NAV_LABELS[key] || key}`;
  });
}

const initWithOrderedNavigation = init;
init = async function () {
  await initWithOrderedNavigation();

  const extras = [
    ...(me.role === "organizer" || me.role === "worker" ? [["agents", "✦ AI Specialists"]] : []),
    ...(me.role === "student" ? [["rules", "⚑ Student Rules"]] : []),
    ["calendar", "▦ Calendar"],
    ["assistant", "✧ Campus Assistant"]
  ];
  for (const [key, label] of extras) {
    if (!document.querySelector(`[data-nav="${key}"]`)) {
      $("nav").insertAdjacentHTML("beforeend", `<button data-nav="${key}">${label}</button>`);
    }
  }
  orderPortalNavigation();

  if (me.role === "admin") {
    $("rolePill").textContent = "✦ Head of Department";
    $("greeting").textContent = `Welcome, ${me.name}! 👋`;
  }
};

const renderSpecialistHubBase = renderSpecialistHub;
renderSpecialistHub = async function () {
  const html = await renderSpecialistHubBase();
  const context = {
    organizer: {
      kicker: "ORGANIZER SUPPORT",
      intro: "Plan your approved events with practical guidance across all five specialist areas.",
      eventLabel: "Your approved event"
    },
    worker: {
      kicker: "WORKER SUPPORT",
      intro: "Prepare for assigned duties with clear event, schedule and communication guidance.",
      eventLabel: "Your assigned event"
    },
  }[me.role];
  if (!context) return html;
  return html
    .replace("NIE NEXUS · EVENT TEAM SUPPORT", `NIE NEXUS · ${context.kicker}`)
    .replace("Choose the right specialist and start a conversation. Each workspace keeps its own history.", context.intro)
    .replace("Event context<select", `${context.eventLabel}<select`);
};

const switchTabWithSpecialists = switchTab;
switchTab = async function (key) {
  if (key === "agents") {
    if (!['organizer', 'worker'].includes(me.role)) return;
    tab = key;
    document.querySelectorAll("[data-nav]").forEach((button) => button.classList.toggle("active", button.dataset.nav === key));
    $("content").innerHTML = '<div class="panel" role="status">Opening your specialist workspace…</div>';
    try {
      const html = await renderSpecialistHub();
      if (tab !== key) return;
      $("content").innerHTML = html;
      bindSpecialistHub();
    } catch (error) {
      if (tab === key) $("content").innerHTML = `<p class="error" role="alert">${esc(error.message)}</p>`;
    }
    return;
  }

  if (key === "rules" && me.role === "student") {
    tab = key;
    document.querySelectorAll("[data-nav]").forEach((button) => button.classList.toggle("active", button.dataset.nav === key));
    $("content").innerHTML = renderStudentRules();
    return;
  }

  // Keep the general campus helper separate from the five specialist chats.
  if (key === "assistant" && me.role === "worker") {
    tab = key;
    document.querySelectorAll("[data-nav]").forEach((button) => button.classList.toggle("active", button.dataset.nav === key));
    try {
      events = await api("/events");
      if (tab !== key) return;
      $("content").innerHTML = assistantView();
      bind();
      bindExtra();
    } catch (error) {
      $("content").innerHTML = `<p class="error" role="alert">${esc(error.message)}</p>`;
    }
    return;
  }

  return switchTabWithSpecialists(key);
};
