const engine = require('./specialist-engine');
const { eventFacts, eventInsights, chartForAnswer } = require('./specialist-metrics');

const SPECIALIST_ROLES = ['organizer', 'worker'];

function install(app, db, safe, requireLogin, allow) {
  db.exec(`CREATE TABLE IF NOT EXISTS specialist_messages(
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL,
    event_id INTEGER NOT NULL DEFAULT 0,
    revision INTEGER NOT NULL DEFAULT 0,
    agent TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('user','assistant')),
    content TEXT NOT NULL,
    intent TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS specialist_history_scope
    ON specialist_messages(user_id,event_id,revision,agent,id);`);

  const published = "e.event_approval='Approved' AND e.budget_approval='Approved' AND e.fee_approval='Approved'";

  // Every role sees only approved events relevant to their workspace.
  function eventsFor(user) {
    let scope;
    let params = [];
    if (user.role === 'admin') {
      scope = '1=1';
    } else if (user.role === 'organizer') {
      scope = 'e.organizer_id=?';
      params = [user.id];
    } else if (user.role === 'worker') {
      scope = 'EXISTS(SELECT 1 FROM assignments a WHERE a.event_id=e.id AND a.worker_id=? AND a.released_at IS NULL)';
      params = [user.id];
    } else {
      scope = 'EXISTS(SELECT 1 FROM registrations r WHERE r.event_id=e.id AND r.user_id=?)';
      params = [user.id];
    }
    return db.prepare(`SELECT e.* FROM events e WHERE ${published} AND ${scope} ORDER BY e.day,e.start_time`).all(...params);
  }

  function eventFor(user, id) {
    const numericId = Number(id || 0);
    if (!Number.isSafeInteger(numericId) || numericId < 0) throw Error('Choose a valid event');
    if (!numericId) return null;
    const event = eventsFor(user).find((candidate) => candidate.id === numericId);
    if (!event) {
      const error = Error('This event is not available to your account');
      error.status = 403;
      throw error;
    }
    return event;
  }

  function contextFor(event, facts, user) {
    const isWorker = user.role === 'worker';
    const isStudent = user.role === 'student';
    const eventPrompt = isStudent ? 'your registered event' : isWorker ? 'your assigned event' : 'this approved event';
    const privatePay = 'Private worker pay information is visible only to the assigned worker.';
    const privateBudget = 'Department budget information is available only to organizers and department heads.';
    const generic = {
      title: 'your event',
      description: 'No event is selected.',
      venue: `No event is selected. Choose ${isStudent ? 'a registered event' : isWorker ? 'an assigned event' : 'an approved event'} to see its venue.`,
      capacity: 'not recorded for a general conversation',
      day: 'not recorded for a general conversation',
      start: 'not recorded',
      end: 'not recorded',
      budget: isStudent ? privateBudget : 'not recorded',
      fee: 'not recorded',
      duration: 'Choose an event in your workspace to see its approved duration.',
      duties: isWorker ? 'Choose an assigned event to see your duties.' : 'Duty details are not available for this role.',
      registrations: 'Choose an event in your workspace to see its aggregate registration count.',
      checkins: 'Choose an event in your workspace to see its recorded entry count.',
      earnings: privatePay,
      received: privatePay,
      due: privatePay,
      rates: privatePay,
      payrollBalance: isStudent ? privateBudget : 'Choose an approved event to see its remaining worker-pay budget.'
    };
    if (!event) return generic;

    const money = (amount) => Number(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const { shifts: rows, approved, received, registered, checked, committed, duties, duration } = facts;
    const result = {
      ...generic,
      title: event.title,
      description: event.description || 'No description has been recorded.',
      venue: event.venue,
      capacity: event.capacity,
      day: event.day,
      start: event.start_time,
      end: event.end_time,
      fee: event.price ? `₹${money(event.price)}` : 'free',
      duration: `The approved event duration is ${Math.floor(duration / 60)} hours ${duration % 60} minutes (${event.start_time}–${event.end_time}).`,
      registrations: `${registered} registrations are recorded for ${event.title} against a capacity of ${event.capacity}.`,
      checkins: `${checked} tickets have been checked in for ${event.title}.`
    };

    if (isWorker) {
      Object.assign(result, {
        duties: duties.length ? duties.map((assignment) => `${assignment.title}: ${assignment.status}`).join('\n') : 'No duties are recorded for you on this event.',
        earnings: `Your approved paid-shift earnings for ${event.title} are ₹${money(approved)}.`,
        received: `Your organizer has recorded ₹${money(received)} in payments for your shifts on ${event.title}. A record does not itself transfer money.`,
        due: `Your outstanding approved shift pay for ${event.title} is ₹${money(Math.max(0, approved - received))}. Ask the assigned organizer about payment timing.`,
        rates: rows.length ? rows.map((shift) => `${shift.day}: ${shift.hours}h · ${shift.paid ? `₹${money(shift.rate)}/h` : 'volunteer'}`).join('\n') : 'No shifts or rates are recorded for you on this event.'
      });
    } else if (!isStudent) {
      Object.assign(result, {
        budget: `Approved event budget: ₹${money(event.budget)}.`,
        duties: duties.length ? duties.map((assignment) => `${assignment.title}: ${assignment.status}`).join('\n') : 'No duties are recorded for this event.',
        payrollBalance: `Approved event budget: ₹${money(event.budget)}. Approved worker-pay commitments: ₹${money(committed)}. Remaining within that limit: ₹${money(Math.max(0, event.budget - committed))}. Other expenses still need organizer review.`
      });
    } else {
      result.duties = 'Duty details are not available in the student workspace.';
    }
    return result;
  }

  const guard = (handler) => (req, res) => {
    try { handler(req, res); }
    catch (error) { res.status(error.status || 400).json({ error: error.message }); }
  };
  const specialistAccess = allow(...SPECIALIST_ROLES);

  app.get('/api/specialists/events', requireLogin, specialistAccess, safe((req, res) => {
    res.json(eventsFor(req.session.user).map((event) => ({ id: event.id, title: event.title, day: event.day, revision: event.revision })));
  }));

  app.get('/api/specialists/chats', requireLogin, specialistAccess, guard((req, res) => {
    const event = eventFor(req.session.user, req.query.event_id);
    const agent = String(req.query.agent || '');
    if (!engine.names[agent]) throw Error('Choose a valid specialist');
    res.json(db.prepare(`SELECT role,content,created_at,intent FROM specialist_messages
      WHERE user_id=? AND event_id=? AND revision=? AND agent=? ORDER BY id DESC LIMIT 80`)
      .all(req.session.user.id, event?.id || 0, event?.revision || 0, agent).reverse());
  }));

  app.get('/api/specialists/insights', requireLogin, specialistAccess, guard((req, res) => {
    const user = req.session.user;
    const agent = String(req.query.agent || '');
    if (!engine.names[agent]) throw Error('Choose a valid specialist');
    const event = eventFor(user, req.query.event_id);
    res.json(event ? eventInsights(db, user, event, agent, eventFacts(db, user, event)) : null);
  }));

  app.post('/api/specialists/chat', requireLogin, specialistAccess, guard((req, res) => {
    const agent = String(req.body.agent || '');
    const message = String(req.body.message || '').trim();
    if (!engine.names[agent]) throw Error('Choose a valid specialist');
    if (!message || message.length > 1200) throw Error('Please enter 1–1200 characters');
    const user = req.session.user;
    const event = eventFor(user, req.body.event_id);
    const scope = [user.id, event?.id || 0, event?.revision || 0, agent];
    const previous = db.prepare(`SELECT intent FROM specialist_messages WHERE user_id=? AND event_id=?
      AND revision=? AND agent=? AND role='assistant' ORDER BY id DESC LIMIT 1`).get(...scope);
    const previousFallback = db.prepare(`SELECT content FROM specialist_messages WHERE user_id=? AND event_id=?
      AND revision=? AND agent=? AND role='assistant' AND intent LIKE 'fallback.%' ORDER BY id DESC LIMIT 1`).get(...scope);
    const facts = event ? eventFacts(db, user, event) : null;
    const insights = event ? eventInsights(db, user, event, agent, facts) : null;
    const context = {
      ...contextFor(event, facts, user),
      visualSummary: insights?.summary || 'Choose an event from Event context to see data available to your workspace.'
    };
    const result = engine.respond(agent, message, context, previous?.intent, previousFallback?.content);
    const chart = chartForAnswer(user, agent, result.intent, insights);
    const insert = db.prepare(`INSERT INTO specialist_messages(user_id,event_id,revision,agent,role,content,intent)
      VALUES(?,?,?,?,?,?,?)`);
    db.exec('BEGIN IMMEDIATE');
    try {
      insert.run(user.id, event?.id || 0, event?.revision || 0, agent, 'user', message, null);
      insert.run(user.id, event?.id || 0, event?.revision || 0, agent, 'assistant', result.answer, result.intent || null);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    res.status(201).json({
      agent, chart, answer: result.answer, kind: result.kind, target: result.target || null,
      intent: result.intent || null, event_id: event?.id || 0, revision: event?.revision || 0,
      created_at: new Date().toISOString()
    });
  }));
}

module.exports = { install };
