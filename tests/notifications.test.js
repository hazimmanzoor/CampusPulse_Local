const assert = require('node:assert/strict');
const test = require('node:test');
const { campusDateTime, scheduleNotices } = require('../notifications');

const now = { day: '2026-11-21', time: '10:30' };
const event = {
  id: 1, title: 'Campus talk', venue: 'Main Hall', day: now.day,
  start_time: '10:00', end_time: '12:00', capacity: 100, registered_count: 0,
  event_approval: 'Pending', budget_approval: 'Pending', fee_approval: 'Pending'
};

test('schedule alerts distinguish double bookings from different-venue overlaps', () => {
  const notices = scheduleNotices([
    event,
    { ...event, id: 2, title: 'Workshop', venue: ' main   HALL ', start_time: '11:00', end_time: '12:00' },
    { ...event, id: 3, title: 'Robotics', venue: 'Lab', start_time: '11:30', end_time: '12:00' },
    { ...event, id: 4, title: 'Adjacent', start_time: '12:00', end_time: '13:00' },
    { ...event, id: 5, title: 'Rejected', budget_approval: 'Rejected' },
    { ...event, id: 6, title: 'Yesterday', day: '2026-11-20' },
    { ...event, id: 7, title: 'Ended', start_time: '09:00', end_time: now.time }
  ], new Map(), now);

  assert.deepEqual(notices.map(item => item.kind), ['venue', 'schedule', 'schedule']);
  assert.match(notices[0].detail, /11:00–12:00/);
  assert.ok(notices.every(item => !/Adjacent|Rejected|Yesterday|Ended/.test(item.detail)));
});

test('capacity alerts compare the requested seats with venue limits and current bookings', () => {
  const crowded = { ...event, registered_count: 101 };
  assert.deepEqual(scheduleNotices([crowded], new Map([['main hall', 80]]), now).map(item => item.title),
    ['Venue capacity exceeded', 'Bookings exceed event capacity']);
  assert.deepEqual(scheduleNotices([event], new Map([['main hall', 100]]), now), []);
  assert.deepEqual(scheduleNotices([event], new Map(), now), []);
});

test('campus schedule rolls over at India Standard Time midnight', () => {
  assert.deepEqual(campusDateTime(new Date('2026-11-21T18:30:00Z')), { day: '2026-11-22', time: '00:00' });
});

