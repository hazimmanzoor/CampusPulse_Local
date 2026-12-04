const { createHash } = require('node:crypto');

function createAssignmentConflicts(db, clock) {
  const columns = db.prepare('PRAGMA table_info(assignments)').all();
  if (!columns.some(column => column.name === 'released_at')) {
    db.exec('ALTER TABLE assignments ADD COLUMN released_at TEXT');
  }
  if (!columns.some(column => column.name === 'worker_decision')) {
    // Existing assignments remain accepted; newly created assignments are offers.
    db.exec("ALTER TABLE assignments ADD COLUMN worker_decision TEXT NOT NULL DEFAULT 'Accepted'");
  }
  db.exec('CREATE INDEX IF NOT EXISTS assignment_worker_event ON assignments(worker_id,event_id)');

  const scheduled = db.prepare(`SELECT DISTINCT e.id,e.title,e.day,e.start_time,e.end_time
    FROM assignments a JOIN events e ON e.id=a.event_id
    WHERE a.worker_id=? AND a.released_at IS NULL AND a.status<>'Completed' AND a.worker_decision<>'Declined'
      AND e.event_approval='Approved' AND e.budget_approval='Approved' AND e.fee_approval='Approved'
      AND (e.day>? OR (e.day=? AND e.end_time>?))
    ORDER BY e.day,e.start_time,e.id`);
  const release = db.prepare(`UPDATE assignments SET released_at=CURRENT_TIMESTAMP
    ,worker_decision=CASE WHEN worker_decision='Pending' THEN 'Declined' ELSE worker_decision END
    WHERE worker_id=? AND event_id=? AND released_at IS NULL AND status<>'Completed'`);
  const acceptOffers = db.prepare(`UPDATE assignments SET worker_decision='Accepted'
    WHERE worker_id=? AND event_id=? AND released_at IS NULL AND worker_decision='Pending'`);

  function list(workerId) {
    const { day, time } = clock();
    const events = scheduled.all(workerId,day,day,time);
    const overlaps = new Map();
    for (const [index, first] of events.entries()) {
      for (let next=index+1; next<events.length; next++) {
        const second = events[next];
        if (second.day !== first.day || second.start_time >= first.end_time) break;
        if (second.end_time <= first.start_time) continue;
        if (!overlaps.has(first.id)) overlaps.set(first.id, []);
        if (!overlaps.has(second.id)) overlaps.set(second.id, []);
        overlaps.get(first.id).push(second);
        overlaps.get(second.id).push(first);
      }
    }
    return events.filter(event => overlaps.has(event.id)).map(event => {
      const alternatives = overlaps.get(event.id);
      const token = createHash('sha256').update(JSON.stringify([event, alternatives])).digest('hex');
      return { ...event, alternatives, token };
    });
  }

  function choose(workerId, eventId, token) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const selected = list(workerId).find(event => event.id===eventId && event.token===token);
      if (!selected) {
        db.exec('ROLLBACK');
        return null;
      }
      const released = [];
      acceptOffers.run(workerId, selected.id);
      for (const alternative of selected.alternatives) {
        release.run(workerId,alternative.id);
        released.push(alternative.title);
      }
      db.exec('COMMIT');
      return { event: selected.title, released };
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  return { list, choose };
}

module.exports = { createAssignmentConflicts };

