function renderStudentRules() {
  const rules = [
    {
      number: "01",
      title: "Use Your Own Account",
      text: "Sign in with your own student account and keep your password private."
    },
    {
      number: "02",
      title: "One Ticket Per Event",
      text: "The portal allows one registration per student account for each event. Check My Tickets before trying again."
    },
    {
      number: "03",
      title: "Keep Your Ticket Ready",
      text: "Show your ticket number to the event team at entry. A checked-in ticket is marked Used and cannot be checked in again."
    },
    {
      number: "04",
      title: "Review Event Details",
      text: "Before registering, check the event date, time, venue, capacity, ticket price and any instructions from the organizer."
    },
    {
      number: "05",
      title: "Ask About Changes",
      text: "The portal does not support ticket cancellation or transfer. Contact the event organizer through Support if you need help."
    },
    {
      number: "06",
      title: "Respect the Venue",
      text: "Follow the organizer’s directions and venue requirements. For urgent help, contact campus security or local emergency services."
    }
  ];

  return `<div class="section-head"><div><span class="rules-eyebrow">STUDENT GUIDE</span><h2>Student Participation Rules</h2></div><span class="badge">${rules.length} guidelines</span></div>
    <p class="rules-intro">A few simple guidelines help keep event registration and entry clear for everyone.</p>
    <div class="student-rules-grid">${rules.map(rule => `<article class="panel student-rule-card"><span class="student-rule-number">${rule.number}</span><div><h3>${rule.title}</h3><p>${rule.text}</p></div></article>`).join("")}</div>
    <p class="rules-footnote">These are portal guidelines. Event-specific instructions and official campus requirements also apply.</p>`;
}
