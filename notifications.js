const { createHash } = require('node:crypto');
const { isPublished } = require('./workflow');

const campusClock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});

function campusDateTime(now = new Date()) {
  const [day, time] = campusClock.format(now).split(' ');
  return { day, time };
}

function venueKey(name) {
  return String(name ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

function notice(kind, target, title, detail, fingerprint, eventId) {
  const id = createHash('sha256').update(JSON.stringify([kind, fingerprint])).digest('hex');
  const severity = ['capacity', 'venue', 'schedule'].includes(kind) ? 'danger'
    : kind === 'admin-query' ? 'success' : 'neutral';
  return { id, kind, target, title, detail, eventId, severity };
}

function scheduleNotices(events, limits, { day, time }) {
  const conflicts = [], concurrent = [];
  const active = events.filter(event =>
    (event.day > day || (event.day === day && event.end_time > time)) &&
    !['event_approval', 'budget_approval', 'fee_approval'].some(key => event[key] === 'Rejected')
  );
  const byDay = new Map();

  for (const event of active) {
    const venue = venueKey(event.venue);
    const limit = limits.get(venue);
    const schedule = [event.id, event.title, venue, event.day, event.start_time, event.end_time];
    if (limit !== undefined && event.capacity > limit) {
      conflicts.push(notice('capacity', 'approvals', 'Venue capacity exceeded',
        `${event.title} asks for ${event.capacity} seats at ${event.venue}, which has a limit of ${limit}.`,
        [schedule, event.capacity, limit], event.id));
    }
    if (event.registered_count > event.capacity) {
      conflicts.push(notice('capacity', 'approvals', 'Bookings exceed event capacity',
        `${event.title} has ${event.registered_count} tickets booked for ${event.capacity} seats.`,
        [event.id, event.title, event.capacity, event.registered_count], event.id));
    }
    const sameDay = byDay.get(event.day) || [];
    for (const other of sameDay) {
      if (event.start_time >= other.end_time || other.start_time >= event.end_time) continue;
      const sameVenue = venue === venueKey(other.venue);
      const overlap = `${event.day}, ${[event.start_time, other.start_time].sort()[1]}–${[event.end_time, other.end_time].sort()[0]}`;
      const eventId = isPublished(event) && !isPublished(other) ? other.id : event.id;
      (sameVenue ? conflicts : concurrent).push(notice(sameVenue ? 'venue' : 'schedule', 'approvals',
        sameVenue ? 'Venue double-booking' : 'Same-date schedule overlap',
        `${other.title} and ${event.title} overlap on ${overlap} ${sameVenue ? 'at ' + event.venue : 'at ' + other.venue + ' and ' + event.venue}.`,
        [schedule, other.id, other.title, venueKey(other.venue), other.start_time, other.end_time], eventId));
    }
    sameDay.push(event);
    byDay.set(event.day, sameDay);
  }

  return [...conflicts, ...concurrent];
}

function install(app, db, safe, requireLogin, allow, assignmentConflicts) {
  db.exec(`CREATE TABLE IF NOT EXISTS venue_limits (
    venue_key TEXT PRIMARY KEY, venue TEXT NOT NULL, capacity INTEGER NOT NULL CHECK(capacity > 0)
  );`);
  const listLimits = db.prepare('SELECT venue_key,venue,capacity FROM venue_limits ORDER BY venue');
  const saveLimit = db.prepare(`INSERT INTO venue_limits(venue_key,venue,capacity) VALUES(?,?,?)
    ON CONFLICT(venue_key) DO UPDATE SET venue=excluded.venue,capacity=excluded.capacity`);
  const clearLimit = db.prepare('DELETE FROM venue_limits WHERE venue_key=?');
  const scheduled = db.prepare(`SELECT e.*,
    (SELECT count(*) FROM registrations WHERE event_id=e.id) AS registered_count
    FROM events e WHERE e.day>=? ORDER BY e.day,e.start_time,e.id`);

  app.get('/api/venue-limits', requireLogin, allow('admin'), safe((req, res) =>
    res.json(listLimits.all().map(({ venue, capacity }) => ({ venue, capacity })))
  ));

  app.put('/api/venue-limits', requireLogin, allow('admin'), safe((req, res) => {
    const venue = String(req.body.venue ?? '').trim().replace(/\s+/g, ' ');
    const capacity = Number(req.body.capacity);
    if (!venue || venue.length > 160) throw Error('Enter a venue name up to 160 characters');
    if (req.body.capacity === null) clearLimit.run(venueKey(venue));
    else {
      if (!Number.isSafeInteger(capacity) || capacity < 1) throw Error('Enter a positive whole seat limit');
      saveLimit.run(venueKey(venue), venue, capacity);
    }
    res.json({ ok: true });
  }));

  app.get('/api/notifications', requireLogin, safe((req, res) => {
    const user = req.session.user;
    const notifications = [];
    if (user.role === 'admin') {
      const now = campusDateTime();
      const limits = new Map(listLimits.all().map(row => [row.venue_key, row.capacity]));
      const events = scheduled.all(now.day);
      const assignedEventIds = new Set(events.filter(event => event.assigned_admin_id === user.id).map(event => event.id));
      notifications.push(...scheduleNotices(events, limits, now).filter(item => assignedEventIds.has(item.eventId)));
      const proposals = db.prepare(`SELECT e.id,e.title,e.revision,o.name AS organizer FROM events e
        JOIN users o ON o.id=e.organizer_id WHERE e.assigned_admin_id=?
        AND (e.event_approval<>'Approved' OR e.budget_approval<>'Approved' OR e.fee_approval<>'Approved')
        ORDER BY e.id DESC LIMIT 12`).all(user.id);
      for (const proposal of proposals) {
        notifications.push(notice('event-proposal', 'approvals', 'Proposal assigned to you',
          `${proposal.organizer} · ${proposal.title}`, [proposal.id, proposal.revision], proposal.id));
      }
    }

    if (user.role === 'student') {
      const tickets = db.prepare(`SELECT r.id,e.title FROM registrations r JOIN events e ON e.id=r.event_id
        WHERE r.user_id=? ORDER BY r.id DESC LIMIT 12`).all(user.id);
      for (const ticket of tickets) {
        notifications.push(notice('ticket', 'tickets', 'Ticket booked', ticket.title, ticket.id));
      }
    }
    if (user.role === 'worker') {
      const choices = assignmentConflicts.list(user.id);
      if (choices.length) {
        const titles = choices.slice(0, 3).map(event => event.title).join(' · ');
        const extra = choices.length > 3 ? ' · ' + (choices.length - 3) + ' more' : '';
        notifications.push(notice('duty-conflict', 'assignments', 'Choose between overlapping duties',
          titles + extra, choices.map(event => event.token)));
      }
      const duties = db.prepare(`SELECT a.id,a.title,a.worker_decision,e.title AS event FROM assignments a JOIN events e ON e.id=a.event_id
        WHERE a.worker_id=? AND a.released_at IS NULL AND a.worker_decision<>'Declined' AND a.status<>'Completed' ORDER BY a.id DESC LIMIT 12`).all(user.id);
      for (const duty of duties) {
        notifications.push(notice('duty', 'assignments', duty.worker_decision === 'Pending' ? 'New work offer' : 'Assigned duty', `${duty.title} · ${duty.event}`, duty.id));
      }
    }
    if (user.role === 'organizer') {
      const releases = db.prepare(`SELECT a.id,a.released_at,u.name,e.title FROM assignments a
        JOIN users u ON u.id=a.worker_id JOIN events e ON e.id=a.event_id
        WHERE e.organizer_id=? AND a.released_at IS NOT NULL ORDER BY a.released_at DESC,a.id DESC LIMIT 8`).all(user.id);
      for (const release of releases) {
        notifications.push(notice('duty-released', 'assignments', 'Overlapping duty released',
          release.name + ' · ' + release.title, [release.id, release.released_at]));
      }
      const reviews = db.prepare(`SELECT e.id,e.title,r.id AS review FROM events e JOIN event_reviews r
        ON r.event_id=e.id AND r.revision=e.revision-1
        WHERE e.organizer_id=? ORDER BY r.id DESC LIMIT 12`).all(user.id);
      for (const review of reviews) {
        notifications.push(notice('review', 'events', 'Proposal reviewed', review.title, review.review, review.id));
      }
    }

    if (user.role === 'admin') {
      const pendingQueries = db.prepare(`SELECT q.id,q.question,q.status,e.title,u.name FROM queries q
        JOIN users u ON u.id=q.user_id LEFT JOIN events e ON e.id=q.event_id
        WHERE q.status IN ('Pending','Escalated') ORDER BY q.id DESC LIMIT 12`).all();
      for (const query of pendingQueries) {
        notifications.push(notice('admin-query', 'queries', 'New query for review',
          `${query.name} · ${query.title || 'Campus support'} · ${query.question}`,
          [query.id, query.status, query.question]));
      }
    }

    if (['admin', 'organizer'].includes(user.role)) {
      const messages = db.prepare(`SELECT m.id,m.message,m.event_id,e.title,u.name AS sender
        FROM event_messages m JOIN events e ON e.id=m.event_id JOIN users u ON u.id=m.sender_id
        WHERE m.recipient_id=? ORDER BY m.id DESC LIMIT 12`).all(user.id);
      for (const message of messages) {
        notifications.push(notice('event-message', user.role === 'admin' ? 'approvals' : 'events',
          'Event discussion update', `${message.sender} · ${message.title} · ${message.message}`,
          message.id, message.event_id));
      }
    }

    const queryScope = user.role === 'organizer'
      ? "e.organizer_id=? AND q.status IN ('Pending','Escalated')"
      : "q.user_id=? AND q.answer<>''";
    const queries = user.role === 'admin' ? [] : db.prepare(`SELECT q.id,q.question,q.answer,q.status,e.title FROM queries q
      JOIN events e ON e.id=q.event_id WHERE ${queryScope} ORDER BY q.id DESC LIMIT 12`).all(user.id);
    for (const query of queries) {
      const organizer = user.role === 'organizer';
      notifications.push(notice('query', 'queries', organizer ? 'Event support request' : 'Reply to your question',
        `${query.title} · ${organizer ? query.question : query.answer}`,
        [query.id, query.status, organizer ? query.question : query.answer]));
    }
    res.json(notifications);
  }));
}

module.exports = { install, campusDateTime, scheduleNotices };

