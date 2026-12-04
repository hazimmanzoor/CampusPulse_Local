const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const item = (label, count, color) => ({ label, count, color });
const bars = (title, groups) => ({ type: 'bars', title, groups });
const donut = (title, groups, center, caption, unit = 'count') => ({
  type: 'donut', title, groups, center, caption, unit
});
const counted = (count, singular, plural = singular + 's') => count + ' ' + (count === 1 ? singular : plural);
const minutes = time => Number(time?.slice(0, 2)) * 60 + Number(time?.slice(3, 5));

function eventFacts(db, user, event) {
  const isWorker = user.role === 'worker';
  const isStudent = user.role === 'student';
  const shifts = isWorker ? db.prepare('SELECT * FROM shifts WHERE event_id=? AND worker_id=?').all(event.id, user.id) : [];
  const sumPay = rows => rows.reduce((total, shift) => total + shift.hours * shift.rate, 0);
  const approved = sumPay(shifts.filter(shift => shift.approved && shift.paid));
  const received = sumPay(shifts.filter(shift => shift.paid_at && shift.paid));
  const { registered, checked } = db.prepare(`SELECT count(*) AS registered,
    count(CASE WHEN checked_in=1 THEN 1 END) AS checked FROM registrations WHERE event_id=?`).get(event.id);
  const committed = db.prepare(`SELECT coalesce(sum(hours*rate),0) AS total FROM shifts
    WHERE event_id=? AND approved=1 AND paid=1`).get(event.id).total;
  const duties = isStudent ? [] : db.prepare('SELECT title,status FROM assignments WHERE event_id=? AND released_at IS NULL'+(isWorker?' AND worker_id=?':''))
    .all(...(isWorker ? [event.id, user.id] : [event.id]));
  return { shifts, approved, received, registered, checked, committed, duties, duration: minutes(event.end_time) - minutes(event.start_time) };
}

function eventInsights(db, user, event, agent, facts) {
  if (!event) return null;
  const { capacity, budget, price } = event;
  const { approved, received, registered, checked, committed, duties, duration } = facts;
  const personalScope = user.role === 'worker' || user.role === 'student';
  const available = Math.max(0, capacity - registered);
  let summary, charts = [];
  switch (agent) {
  case 'venue':
    summary = `${event.venue} has ${counted(registered, 'booking')} against ${counted(capacity, 'approved seat')}. ${counted(available, 'seat')} ${available === 1 ? 'is' : 'are'} available.`;
    charts = [donut('Venue occupancy', [
      item('Booked', registered, 'accent'), item('Available', available, 'open')
    ], capacity ? Math.round(100 * registered / capacity) + '%' : '—', 'booked')];
    break;
  case 'budget': {
    const fee = price ? money.format(price) : 'free';
    const remaining = Math.max(0, budget - committed);
    const due = Math.max(0, approved - received);
    if (user.role === 'student') {
      summary = `Entry to ${event.title} is ${fee}. Department budget and worker-pay details are private.`;
      break;
    }
    summary = user.role === 'worker'
      ? `Your approved pay is ${money.format(approved)}, with ${money.format(received)} recorded as paid. The event budget is ${money.format(budget)} and entry is ${fee}.`
      : `The approved budget is ${money.format(budget)}, with ${money.format(committed)} committed to approved worker pay. Entry is ${fee}.`;
    charts = [user.role === 'worker'
      ? donut('My approved shift pay', [item('Recorded as paid', received, 'teal'), item('Outstanding', due, 'warm')], money.format(approved), 'approved', 'currency')
      : donut('Budget and worker pay', [item('Committed to worker pay', committed, 'accent'), item('Left before other expenses', remaining, 'open')], money.format(budget), 'approved', 'currency')];
    break;
  }
  case 'schedule':
    summary = `The approved schedule is ${event.day}, ${event.start_time}–${event.end_time} IST. ${counted(duties.length, 'duty', 'duties')} ${duties.length === 1 ? 'is' : 'are'} recorded ${personalScope ? 'for your account' : 'for this event'}.`;
    if (Number.isFinite(duration) && duration > 0) {
      charts.push({ type: 'timeline', title: 'Approved time window', day: event.day,
        start: event.start_time, end: event.end_time, from: minutes(event.start_time), to: minutes(event.end_time), duration });
    }
      charts.push(bars(user.role === 'worker' ? 'My duty progress' : 'Event duty progress', [
      item('Pending', duties.filter(duty => duty.status === 'Pending').length, 'open'),
      item('In progress', duties.filter(duty => duty.status === 'In Progress').length, 'accent'),
      item('Completed', duties.filter(duty => duty.status === 'Completed').length, 'teal')
    ]));
    break;
  case 'participant':
    summary = `${counted(registered, 'ticket')} ${registered === 1 ? 'is' : 'are'} booked and ${checked} ${checked === 1 ? 'has' : 'have'} checked in. The event has ${counted(capacity, 'approved seat')}.`;
    charts = [bars('Registration and entry', [
      item('Approved seats', capacity, 'open'), item('Tickets booked', registered, 'accent'), item('Checked in', checked, 'teal')
    ])];
    break;
  case 'communication': {
    const counts = db.prepare('SELECT status, count(*) AS total FROM queries WHERE event_id=?' + (personalScope ? ' AND user_id=?' : '') + ' GROUP BY status')
      .all(...(personalScope ? [event.id, user.id] : [event.id]));
    const statuses = new Map(counts.map(row => [row.status, row.total]));
    const total = counts.reduce((sum, row) => sum + row.total, 0);
    summary = `${total} support ${total === 1 ? 'request is' : 'requests are'} recorded ${personalScope ? 'from your account' : 'for the event'}. The chart shows the current status breakdown.`;
    charts = [bars(personalScope ? 'My support requests' : 'Event support requests', [
      item('Pending', statuses.get('Pending') ?? 0, 'open'), item('Answered', statuses.get('Answered') ?? 0, 'teal'),
      item('Escalated', statuses.get('Escalated') ?? 0, 'warm'), item('Closed', statuses.get('Closed') ?? 0, 'neutral')
    ])];
    break;
  }
  }
  return { event: event.title, revision: event.revision, summary, charts };
}

const inlineTopics = {
  venue: { occupancy: ['location', 'capacity', 'capacitychange'] },
  budget: { worker: ['earnings', 'received', 'due'], organizer: ['total', 'balance', 'budgetpay', 'overrun'] },
  schedule: { time: ['date', 'start', 'end', 'duration', 'summary', 'timeformat'], duties: ['status', 'duties'] },
  participant: { entry: ['count', 'capacity', 'full', 'capacityCount', 'checkedIn'] },
  communication: { support: ['query', 'reply', 'escalate'] }
};

function chartForAnswer(user, agent, intent, insights) {
  if (!insights || !intent?.startsWith(agent + '.')) return null;
  const topic = intent.slice(agent.length + 1);
  if (topic === 'visuals') return insights.charts[0];
  const topics = inlineTopics[agent];
  if (agent === 'budget' && user.role === 'student') return null;
  if (agent === 'budget' && !topics[user.role === 'worker' ? 'worker' : 'organizer'].includes(topic)) return null;
  if (agent === 'schedule' && topics.duties.includes(topic)) return insights.charts.find(chart => chart.type === 'bars');
  if (Object.values(topics).some(group => group.includes(topic))) return insights.charts[0];
  return null;
}

module.exports = { eventFacts, eventInsights, chartForAnswer };

