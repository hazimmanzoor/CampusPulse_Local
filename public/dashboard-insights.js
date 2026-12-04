function eventStillAhead(event, clock) {
  return event.day > clock.day || (event.day === clock.day && event.end_time > clock.time);
}

function dashboardDonut(parts, center, caption, formatCount = String) {
  const total = parts.reduce((sum, part) => sum + part.count, 0);
  let angle = 0;
  const stops = parts.filter(part => part.count > 0).map(part => {
    const end = angle + 360 * part.count / total;
    const stop = `var(--series-${part.color}) ${angle}deg ${end}deg`;
    angle = end;
    return stop;
  });
  return `<div class="insight-chart">
    <div class="insight-ring" aria-hidden="true" style="--ring-fill:${stops.length ? `conic-gradient(${stops.join(',')})` : 'var(--line)'}">
      <span><strong>${esc(center)}</strong><small>${esc(caption)}</small></span>
    </div>
    <ul class="insight-legend">${parts.map(part => `<li><i aria-hidden="true" style="--series:var(--series-${part.color})"></i><span>${esc(part.label)}</span><strong>${esc(formatCount(part.count))}</strong></li>`).join('')}</ul>
  </div>`;
}

function renderOccupancy(event) {
  const capacity = Math.max(Number(event.capacity) || 0, 0);
  const booked = Math.max(Number(event.registered_count) || 0, 0);
  const available = Math.max(capacity - booked, 0);
  const occupancy = capacity ? Math.round(booked / capacity * 100) + '%' : '—';
  return `<section class="occupancy-chart">
    <h3>Ticket Occupancy</h3>
    ${dashboardDonut([
      { label: 'Booked', count: booked, color: 'accent' },
      { label: 'Available', count: available, color: 'open' }
    ], occupancy, 'booked')}
  </section>`;
}

function renderRegistrationDemand(demand, emptyMessage) {
  if (!demand.length) return `<p class="small">${emptyMessage}</p>`;
  const maxCapacity = Math.max(1, ...demand.map(event => Math.max(event.capacity || 0, event.registered_count || 0)));
  return `<ul class="demand-bars">${demand.map(event => `<li>
    <div><span>${esc(event.title)}</span><strong>${event.registered_count || 0} / ${event.capacity} seats</strong></div>
    <div class="demand-scale" aria-hidden="true">
      <i style="width:${100 * event.capacity / maxCapacity}%"></i>
      <b style="width:${100 * (event.registered_count || 0) / maxCapacity}%"></b>
    </div>
  </li>`).join('')}</ul><p class="demand-key"><span>Booked</span><span>Capacity</span></p>`;
}

function renderApprovalPipeline(items) {
  const stages = [
    ['Event Review', 'event_approval'],
    ['Budget Review', 'budget_approval'],
    ['Entry Fee Review', 'fee_approval']
  ];
  const total = Math.max(1, items.length);
  return `<div class="approval-pipeline">${stages.map(([label, key]) => {
    const approved = items.filter(event => event[key] === 'Approved').length;
    const pending = items.filter(event => event[key] === 'Pending').length;
    const rejected = items.filter(event => event[key] === 'Rejected').length;
    return `<div class="approval-pipeline-row">
      <div class="approval-pipeline-label"><strong>${label}</strong><span>${approved} approved · ${pending} pending · ${rejected} changes requested</span></div>
      <div class="approval-pipeline-track" role="img" aria-label="${label}: ${approved} approved, ${pending} pending, ${rejected} changes requested">
        <i class="approval-pipeline-approved" style="width:${100 * approved / total}%"></i>
        <i class="approval-pipeline-pending" style="width:${100 * pending / total}%"></i>
        <i class="approval-pipeline-rejected" style="width:${100 * rejected / total}%"></i>
      </div>
    </div>`;
  }).join('')}</div><ul class="approval-pipeline-legend"><li><i class="approval-pipeline-approved"></i>Approved</li><li><i class="approval-pipeline-pending"></i>Pending</li><li><i class="approval-pipeline-rejected"></i>Changes Requested</li></ul>`;
}

function renderDashboardInsights(data) {
  if (me.role === 'student') {
    return `<section class="panel student-ticket-insight">
      <h3>My Ticket Status</h3>
      ${dashboardDonut([
        { label: 'Valid tickets', count: data.valid, color: 'accent' },
        { label: 'Checked in', count: data.used, color: 'teal' }
      ], data.registrations, 'tickets')}
    </section>`;
  }
  if (me.role === 'organizer') {
    const published = events.filter(proposalPublished);
    const awaiting = events.filter(event => !proposalPublished(event) &&
      !['event_approval', 'budget_approval', 'fee_approval'].some(key => event[key] === 'Rejected'));
    const changes = events.filter(event => ['event_approval', 'budget_approval', 'fee_approval']
      .some(key => event[key] === 'Rejected'));
    const demand = [...published].sort((a, b) => (b.registered_count || 0) - (a.registered_count || 0)).slice(0, 6);
    return `<div class="insights-grid organizer-insights">
      <section class="panel">
        <h3>Event Review Status</h3>
        <p class="small">Approval progress for your event proposals.</p>
        ${dashboardDonut([
          { label: 'Published', count: published.length, color: 'teal' },
          { label: 'Awaiting Review', count: awaiting.length, color: 'warm' },
          { label: 'Changes Requested', count: changes.length, color: 'neutral' }
        ], published.length, 'published')}
      </section>
      <section class="panel">
        <h3>Ticket Check-In</h3>
        <p class="small">Registration and entry totals across your events.</p>
        ${dashboardDonut([
          { label: 'Valid Tickets', count: data.valid, color: 'accent' },
          { label: 'Checked In', count: data.used, color: 'teal' }
        ], data.registrations, 'registrations')}
      </section>
      <section class="panel organizer-demand-panel">
        <h3>Registration Demand</h3>
        <p class="small">Bookings compared with capacity for published events.</p>
        ${renderRegistrationDemand(demand, 'Publish an event to see registration demand.')}
      </section>
    </div>`;
  }
  if (me.role !== 'admin') return '';

  const published = events.filter(proposalPublished);
  const upcoming = published.filter(event => eventStillAhead(event, data.campusClock));
  const ended = published.length - upcoming.length;
  const inReview = events.filter(event => !proposalPublished(event) &&
    !['event_approval', 'budget_approval', 'fee_approval'].some(key => event[key] === 'Rejected')).length;
  const changes = events.length - published.length - inReview;
  const demand = [...upcoming].sort((a, b) => b.registered_count - a.registered_count).slice(0, 6);
  return `<div class="insights-grid">
    <section class="panel">
      <h3>Events Remaining</h3>
      <p class="small">All event records by schedule and approval status.</p>
      ${dashboardDonut([
        { label: 'Upcoming or in progress', count: upcoming.length, color: 'accent' },
        { label: 'Published and ended', count: ended, color: 'teal' },
        { label: 'Awaiting approval', count: inReview, color: 'warm' },
        { label: 'Changes requested', count: changes, color: 'neutral' }
      ], upcoming.length, 'remaining')}
    </section>
    <section class="panel">
      <h3>Registration Demand</h3>
      <p class="small">Up to six upcoming or in-progress events with the most bookings.</p>
      ${renderRegistrationDemand(demand, 'Publish an upcoming event to see registration demand.')}
    </section>
    <section class="panel approval-pipeline-panel">
      <h3>Approval Pipeline</h3>
      <p class="small">Progress across all event, budget and entry fee reviews.</p>
      ${renderApprovalPipeline(events)}
    </section>
    <details id="venueLimits" class="panel venue-limits">
      <summary>Manage venue seat limits</summary>
      <p class="small">Set a limit for each venue to flag proposed events that ask for too many seats. Use the venue name shown on the event.</p>
      <form id="venueLimitForm">
        <label>Venue<input name="venue" list="knownVenues" maxlength="160" required></label>
        <datalist id="knownVenues">${[...new Set(events.map(event => event.venue))].sort().map(venue => `<option value="${esc(venue)}"></option>`).join('')}</datalist>
        <label>Maximum seats<input name="capacity" type="number" min="1" step="1" required></label>
        <button class="primary">Save limit</button>
      </form>
      <p id="venueLimitStatus" class="small" role="status"></p>
      <ul id="venueLimitList"></ul>
    </details>
  </div>`;
}

function bindVenueLimits() {
  const panel = $('venueLimits');
  if (!panel) return;
  const form = $('venueLimitForm');
  const list = $('venueLimitList');
  const status = $('venueLimitStatus');
  let limits = [];
  let busy = false;

  async function update(venue, capacity) {
    if (busy) return;
    busy = true;
    form.querySelector('button').disabled = true;
    try {
      if (venue !== undefined) {
        await api('/venue-limits', 'PUT', { venue, capacity });
        form.reset();
        status.textContent = capacity === null ? 'Venue limit removed.' : 'Venue limit saved.';
        refreshNotifications();
      }
      limits = await api('/venue-limits');
      list.innerHTML = limits.map((limit, index) => `<li><span><strong>${esc(limit.venue)}</strong> · ${limit.capacity} seats</span>
        <button type="button" class="secondary" aria-label="Remove limit for ${esc(limit.venue)}" data-remove-limit="${index}">Remove</button></li>`).join('');
      if (!limits.length && venue === undefined) status.textContent = 'No venue limits have been entered.';
    } catch (error) {
      status.textContent = error.message;
    } finally {
      busy = false;
      form.querySelector('button').disabled = false;
    }
  }

  panel.addEventListener('toggle', () => {
    if (panel.open) update();
  });
  form.onsubmit = event => {
    event.preventDefault();
    const values = new FormData(form);
    update(values.get('venue'), Number(values.get('capacity')));
  };
  list.onclick = event => {
    const button = event.target.closest('[data-remove-limit]');
    if (button) update(limits[Number(button.dataset.removeLimit)].venue, null);
  };
}

let currentNotices = [];
let readNotices = new Set();
let noticeRequest = 0;

function displayNotifications(error = '') {
  const unread = currentNotices.filter(item => !readNotices.has(item.id)).length;
  $('notificationCount').hidden = !unread;
  $('notificationCount').textContent = unread > 99 ? '99+' : unread;
  $('notificationBell').setAttribute('aria-label', unread ? `Notifications, ${unread} unread` : 'Notifications');
  $('readNotifications').disabled = !unread;
  const list = $('notificationList');
  $('notificationStatus').textContent = error || (currentNotices.length
    ? `${unread} unread`
    : me.role === 'admin' ? 'No active schedule or capacity alerts.' : 'You’re all caught up.');
  $('notificationStatus').classList.toggle('error', Boolean(error));
  list.innerHTML = currentNotices.map((item, index) => `<li><button type="button" data-notice="${index}" class="notice-item notice-item--${item.severity || 'neutral'} ${!readNotices.has(item.id) ? 'unread' : ''}">
    <span class="notice-dot" aria-hidden="true"></span><span><strong>${esc(item.title)}</strong><small>${esc(item.detail)}</small></span><span aria-hidden="true">↗</span>
  </button></li>`).join('');
}

async function refreshNotifications() {
  if (!$('notificationBell')) return;
  const request = ++noticeRequest;
  try {
    const items = await api('/notifications');
    if (request !== noticeRequest) return;
    if (JSON.stringify(items) !== JSON.stringify(currentNotices) || $('notificationStatus').dataset.loaded !== 'true') {
      currentNotices = items;
      displayNotifications();
    }
    $('notificationStatus').dataset.loaded = 'true';
  } catch {
    if (request !== noticeRequest) return;
    displayNotifications('Could not refresh notifications. Try opening the bell again.');
    $('notificationStatus').dataset.loaded = 'false';
  }
}

function mountNotificationBell() {
  const key = `nexus-read-notifications-${me.id}-${me.role}`;
  try { readNotices = new Set(JSON.parse(localStorage.getItem(key) || '[]')); }
  catch { readNotices = new Set(); }

  document.querySelector('#app .userchip').insertAdjacentHTML('beforeend', `
    <button id="notificationBell" class="notification-bell" type="button" popovertarget="notificationPopup" aria-label="Notifications">
      <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/></svg>
      <span id="notificationCount" hidden aria-hidden="true"></span>
    </button>
    <section id="notificationPopup" class="notification-popup" popover aria-labelledby="notificationHeading">
      <div class="notification-head"><h2 id="notificationHeading">Notifications</h2><button type="button" class="secondary" id="readNotifications" disabled>Mark all read</button></div>
      <p id="notificationStatus" class="small" role="status">Loading notifications…</p><ul id="notificationList"></ul>
    </section>`);
  const popup = $('notificationPopup');
  function markRead(ids) {
    for (const id of ids) readNotices.add(id);
    const active = currentNotices.filter(item => readNotices.has(item.id)).map(item => item.id);
    try { localStorage.setItem(key, JSON.stringify(active)); } catch {}
    displayNotifications();
  }
  popup.addEventListener('beforetoggle', event => {
    if (event.newState !== 'open') return;
    const rect = $('notificationBell').getBoundingClientRect();
    popup.style.setProperty('--popup-top', Math.min(rect.bottom + 8, window.innerHeight / 2) + 'px');
    popup.style.setProperty('--popup-right', Math.max(12, window.innerWidth - rect.right) + 'px');
    refreshNotifications();
  });
  $('readNotifications').onclick = () => markRead(currentNotices.map(item => item.id));
  $('notificationList').onclick = async event => {
    const button = event.target.closest('[data-notice]');
    if (!button) return;
    const item = currentNotices[Number(button.dataset.notice)];
    markRead([item.id]);
    popup.hidePopover();
    await switchTab(item.target);
    if (item.eventId && me.role === 'admin') {
      const card = $(`proposal-${item.eventId}`);
      card?.focus({ preventScroll: true });
      card?.scrollIntoView({ block: 'center' });
    }
  };
  refreshNotifications();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshNotifications();
  });
  setInterval(() => {
    if (!document.hidden) refreshNotifications();
  }, 20000);
}

const beforeInsightSwitch = switchTab;
switchTab = async function (next) {
  await beforeInsightSwitch(next);
  if (next === 'overview' && tab === next && me.role === 'admin') bindVenueLimits();
  refreshNotifications();
};

const beforeInsightInit = init;
init = async function () {
  await beforeInsightInit();
  if (!$('notificationBell')) {
    $('app').insertAdjacentHTML('afterbegin', '<div class="atmosphere-scene coffee-scene" aria-hidden="true"><div class="coffee-backdrop"></div><div class="coffee-steam"><i></i><i></i><i></i></div></div>');
    mountNotificationBell();
  }
};

