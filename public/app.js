const $=id=>document.getElementById(id);let me=null,tab='overview',events=[],users=[];const roles=['admin','organizer','worker','student'],facts=['Did you know? The first modern Olympic Games were held in Athens in 1896.','Campus tip: Volunteers build real teamwork and leadership skills.','Fun fact: The word robot comes from a Czech play published in 1920.','Event tip: A clear run-of-show makes every festival smoother.','Today’s idea: Thank someone who helped make your event possible.','The first widely recognized video game tournament took place at Stanford in 1972.','Ada Lovelace is often described as the first computer programmer.','The first email was sent in 1971.','The first modern Olympic Games took place in Athens in 1896.','A good event schedule always includes time for setup and cleanup.','A hackathon is often a collaborative coding event, not a cybersecurity attack.','A clear volunteer briefing helps an event run smoothly.','The word karaoke comes from Japanese and means empty orchestra.'];let fi=0;const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));async function api(url,method='GET',data){let r=await fetch('/api'+url,{method,headers:{'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined});let j=await r.json();if(!r.ok)throw Error(j.error||'Request failed');return j}function notify(t){alert(t)}function nextFact(){$('fact').textContent=facts[fi++%facts.length]}$('nextFact').onclick=nextFact;nextFact();let selectedRole='student';
const roleIcons={student:'🎓',organizer:'▣',worker:'⚒',admin:'✦'};
function selectRole(role){selectedRole=role;$('loginError').textContent='';$('authHeading').textContent=role[0].toUpperCase()+role.slice(1)+' Sign In';document.querySelectorAll('.role-choice').forEach(b=>{const on=b.dataset.role===role;b.classList.toggle('chosen',on);b.setAttribute('aria-pressed',String(on))});}
$('roleChoices').innerHTML=['student','organizer','worker','admin'].map(r=>`<button type="button" class="role-choice role-${r}" data-role="${r}" aria-pressed="${r===selectedRole}"><span class="role-symbol">${roleIcons[r]}</span><strong>${r[0].toUpperCase()+r.slice(1)}</strong></button>`).join('');
$('roleChoices').onclick=e=>{const b=e.target.closest('[data-role]');if(b)selectRole(b.dataset.role)};selectRole('student');
$('loginForm').onsubmit=async e=>{e.preventDefault();$('loginError').textContent='';try{const user=await api('/login','POST',{email:$('email').value.trim(),password:$('password').value,role:selectedRole});if(user.role!==selectedRole)throw Error('This account belongs to the '+user.role+' portal. Select the matching role.');me=user;init()}catch(err){$('loginError').textContent=err.message}};
$('logout').onclick=async()=>{await api('/logout','POST');location.reload()};async function init(){$('publicHome').hidden=true;$('login').hidden=true;document.body.dataset.role=me.role;$('login').hidden=true;$('app').hidden=false;$('technieksSection').hidden=!['student'].includes(me.role);$('username').textContent=me.name;$('rolePill').textContent='✦ '+me.role[0].toUpperCase()+me.role.slice(1)+' Workspace';$('greeting').textContent='Welcome, '+me.name.split(' ')[0]+'! 👋';let tabs=me.role==='admin'?['overview','events','team','assignments','registrations','queries']:me.role==='organizer'?['overview','events','team','assignments','registrations','queries']:me.role==='worker'?['overview','assignments','earnings','agents','queries','events']:me.role==='student'?['overview','events','tickets','queries']:['overview','events','tickets','queries'];$('nav').innerHTML=tabs.map(t=>`<button data-nav="${t}">${({overview:'⌂',events:'◷',tickets:'♧',team:'♙',assignments:'☑',registrations:'▤',earnings:'₹',agents:'✦',workmate:'✦',queries:'✉'})[t]} ${me.role==='worker'&&t==='workmate'?'AI Agents':t[0].toUpperCase()+t.slice(1)}</button>`).join('');$('nav').onclick=e=>{let b=e.target.closest('[data-nav]');if(b)switchTab(b.dataset.nav)};await switchTab('overview')}
async function switchTab(t){tab=t;document.querySelectorAll('[data-nav]').forEach(b=>b.classList.toggle('active',b.dataset.nav===t));try{events=await api('/events');let s=await api('/overview');$('stats').innerHTML=[['Events',s.events],['Registrations',s.registrations],['Workers',s.workers],['Assignments',s.assignments]].map(([k,v])=>`<div class="stat"><b>${v}</b><span>${k}</span></div>`).join('');let html='';if(t==='overview')html=renderRoleOverview()+renderEvents(true);if(t==='events')html=renderEvents(false);if(t==='tickets')html=await renderTickets();if(t==='team')html=await renderTeam();if(t==='assignments')html=await renderAssignments();if(t==='registrations')html=await renderRegistrations();if(t==='earnings')html=await renderEarnings();if(t==='workmate')html=await renderWorkmate();if(t==='queries')html=await renderQueries();if(tab!==t)return;$('content').innerHTML=html;bind()}catch(e){$('content').innerHTML=`<p class="error">${esc(e.message)}</p>`}}
function renderEvents(short){let a=short?events.slice(0,6):events;let categories=['All',...new Set(events.map(e=>e.category).filter(Boolean))];let create='';return `<div class="section-head"><h2>${short?'Featured college events':'Explore campus events'}</h2><span class="badge" id="visibleEventCount">${events.length} events</span></div>${short?'':`<div class="event-discovery"><label class="event-search-label" for="eventSearch">Search events</label><input id="eventSearch" type="search" placeholder="Search title, venue or details…" autocomplete="off"><label for="eventSort">Sort by</label><select id="eventSort"><option value="date">Upcoming first</option><option value="title">Name A–Z</option><option value="price">Free first</option></select></div><div class="filters">${categories.map((c,i)=>`<button class="filter ${i===0?'selected':''}" data-filter="${esc(c)}">${esc(c)}</button>`).join('')}</div>`}<div class="cards">${a.map(e=>`<article class="card" data-category="${esc(e.category)}" data-date="${esc(e.day)}" data-title="${esc(String(e.title).toLowerCase())}" data-price="${Number(e.price)||0}"><div class="card-body"><div class="row"><span class="tag">${esc(e.category)}</span><b>${e.price?'₹'+e.price:'FREE'}</b></div><h3 style="margin-top:13px">${esc(e.title)}</h3><p>◷ ${esc(e.day)} · ${formatTime(e.start_time)}–${formatTime(e.end_time)} · ⌖ ${esc(e.venue)}</p><p>${esc(e.description)}</p><div class="card-action"><button class="secondary" type="button" data-details="${e.id}">${me.role==='student'?'Tickets & event details':'Event details'} ↗</button></div></div></article>`).join('')}</div>${short?'':create}`}async function renderTickets(){let a=await api('/registrations');return `<div class="section-head"><h2>My Tickets</h2></div><div class="cards">${a.map(r=>`<div class="panel paper-ticket"><div class="ticket-top"><span>NIE NEXUS · ADMIT ONE</span><strong>${r.price?'₹'+r.price:'FREE'}</strong></div><h3>${esc(r.title)}</h3><p>${esc(r.day)} · ${esc(r.venue)}</p><div class="ticket-number">Ticket No. <strong>CP-${String(r.id).padStart(6,'0')}</strong></div><p>Issued to: <strong>${esc(r.attendee)}</strong></p><p><span class="badge">${r.checked_in?'USED':'VALID'}</span> <span class="badge">${esc(r.payment)}</span></p>${me.role==='student'?renderOccupancy(r):''}<button class="secondary" onclick="window.print()">Print ticket</button><p class="small">Present this ticket number at the entrance. Payment is simulated; no money is charged.</p></div>`).join('')||'<p>No tickets yet. Explore events to register.</p>'}</div>`}
async function renderTeam(){return '';}
function workerScheduleOptions(options) {
  if (!options.length) return '';
  return `<section class="panel worker-schedule" aria-labelledby="workerScheduleTitle">
    <h3 id="workerScheduleTitle">Schedule conflicts</h3>
    <p>Choose the event you can work. Duties for that event are accepted, and overlapping duties are released for reassignment.</p>
    <ul>${options.map(option => `<li>
      <div><strong>${esc(option.title)}</strong>
        <small>${esc(option.day)} · ${formatTime(option.start_time)}–${formatTime(option.end_time)}</small>
        <small>Releases: ${option.alternatives.map(event => esc(event.title)).join(', ')}</small></div>
      <button class="primary" type="button" data-choose-event="${option.id}" data-choice-token="${esc(option.token)}"
        aria-label="Keep duties for ${esc(option.title)}">Keep this event</button>
    </li>`).join('')}</ul>
  </section>`;
}

async function renderAssignments() {
  const worker = me.role === 'worker';
  const [rows, options, people] = await Promise.all([
    api('/assignments'),
    worker ? api('/assignments/conflicts') : [],
    worker ? [] : api('/users')
  ]);
  const conflicts = new Set(options.map(event => event.id));
  const workers = people.filter(user => user.role === 'worker');
  const approvedEvents = events.filter(event =>
    proposalPublished(event) && (me.role === 'admin' || event.organizer_id === me.id)
  );
  const form = worker ? '' : `<div class="panel"><h3>Assign work</h3><form id="assignForm" class="inline-form">
    <label>Event<select name="event_id">${approvedEvents.map(event => `<option value="${event.id}">${esc(event.title)}</option>`).join('')}</select></label>
    <label>Worker<select name="worker_id">${workers.map(person => `<option value="${person.id}">${esc(person.name)}</option>`).join('')}</select></label>
    <label>Duty<input name="title" required placeholder="e.g. Manage entry gate"></label>
    <button class="primary">Assign duty</button>
  </form></div>`;
  return `<div class="section-head"><h2>${worker ? 'My assigned duties' : 'Work distribution'}</h2></div>
    ${form}${workerScheduleOptions(options)}
    ${worker ? '<p id="workerChoiceResult" class="worker-choice-result" role="status" hidden></p>' : ''}
    <div class="panel table-wrap"><table class="table">
      <thead><tr><th>Duty</th><th>Event</th><th>Worker</th><th>Worker Decision / Status</th><th>Rating</th><th>Action</th></tr></thead>
      <tbody>${rows.map(row => {
        const blocked = worker && row.status !== 'Completed' && conflicts.has(row.event_id);
        let action = '—';
        if (!row.released_at) {
          if (worker && row.worker_decision === 'Pending') action = blocked ? 'Choose above' : `<div class="worker-offer-actions"><button class="primary" data-worker-decision="${row.id}" data-decision="Accepted">Accept offer</button><button class="secondary" data-worker-decision="${row.id}" data-decision="Declined">Decline</button></div>`;
          else if (!worker) action = `<button data-rate="${row.id}">Rate 1–5</button>`;
          else if (worker && row.worker_decision === 'Accepted' && row.status !== 'Completed') action = blocked ? 'Choose above' : `<button data-status="${row.id}" data-next="${row.status === 'Pending' ? 'In Progress' : 'Completed'}">Mark ${row.status === 'Pending' ? 'In Progress' : 'Completed'}</button>`;
        }
        const workStatus = row.released_at ? 'Released for reassignment'
          : row.worker_decision === 'Pending' ? 'Awaiting worker response'
            : row.worker_decision === 'Declined' ? 'Declined by worker'
              : worker && blocked ? 'Schedule conflict' : `${row.worker_decision === 'Accepted' && !worker ? 'Accepted · ' : ''}${row.status}`;
        return `<tr><td>${esc(row.title)}</td><td>${esc(row.event)}</td><td>${esc(row.worker)}</td>
          <td>${esc(workStatus)}</td><td>${row.rating || '—'}</td><td>${action}</td></tr>`;
      }).join('') || '<tr><td colspan="6">No duties assigned yet.</td></tr>'}</tbody>
    </table></div>`;
}

function bindWorkerSchedule() {
  const buttons = [...document.querySelectorAll('[data-choose-event]')];
  for (const button of buttons) {
    button.onclick = async () => {
      if (button.disabled) return;
      buttons.forEach(option => { option.disabled = true; });
      let message, failed = false;
      try {
        const choice = await api('/assignments/choose', 'POST', {
          eventId: Number(button.dataset.chooseEvent), token: button.dataset.choiceToken
        });
        message = `You kept ${choice.event}. Released: ${choice.released.join(', ')}.`;
      } catch (error) {
        message = error.message;
        failed = true;
      }
      if (tab !== 'assignments') return;
      await switchTab('assignments');
      const result = $('workerChoiceResult');
      if (!result) return;
      result.textContent = message;
      result.hidden = false;
      result.classList.toggle('error', failed);
      result.tabIndex = -1;
      result.focus();
    };
  }
}
async function renderRegistrations(){let a=await api('/registrations');return `<div class="section-head"><h2>Event Registrations & Ticket Check-In</h2></div><div class="panel"><h3>Check in an attendee</h3><form id="checkinForm" class="chat-form"><input name="ticketNumber" required placeholder="Enter ticket number e.g. CP-000001"><button class="primary">Verify & check in</button></form><p class="small">Ask the attendee to show their ticket number. No scanning required.</p></div><div class="panel table-wrap"><table class="table"><thead><tr><th>Ticket number</th><th>Attendee</th><th>Event</th><th>Payment</th><th>Entry</th></tr></thead><tbody>${a.map(r=>`<tr><td><strong>CP-${String(r.id).padStart(6,'0')}</strong></td><td>${esc(r.attendee)}</td><td>${esc(r.title)}</td><td>${esc(r.payment)}</td><td>${r.checked_in?'Used':'Valid'}</td></tr>`).join('')}</tbody></table></div>`}
async function renderEarnings(){return '';}
async function renderWorkmate(){return renderSpecialistHub();}
async function renderQueries(){let rows=await api('/queries'),canReply=['admin','organizer'].includes(me.role);let form=canReply?'':`<div class="panel"><h3>Ask your event organizer</h3><form id="queryForm" class="query-form"><label>Related event<select name="eventId" required>${events.map(e=>`<option value="${e.id}">${esc(e.title)}</option>`).join('')}</select></label><label>Your question<input name="question" required maxlength="500" placeholder="Ask about timings, budgets, tasks or tickets"></label><button class="primary">Send question</button></form></div>`;return `<div class="section-head"><h2>${canReply?'Event support inbox':'My event queries'}</h2><span class="badge">${rows.length} queries</span></div><p class="small">${canReply?'Only admins and the organizer assigned to the event can reply.':'Your question is private to you, your event organizer and the admin.'}</p>${form}${rows.map(q=>`<div class="panel query-item"><div class="row"><b>${esc(q.name)} · ${esc(q.event_title||'Event')}</b><span class="badge">${esc(q.status||'Pending')}</span></div><p>${esc(q.question)}</p><p><b>Official reply:</b> ${esc(q.answer)||'Awaiting organizer or admin reply'}</p>${canReply?`<form class="query-reply" data-reply="${q.id}"><input name="answer" maxlength="1000" value="${esc(q.answer)}" placeholder="Write an official reply"><select name="status"><option>Answered</option><option ${q.status==='Pending'?'selected':''}>Pending</option><option ${q.status==='Escalated'?'selected':''}>Escalated</option><option ${q.status==='Closed'?'selected':''}>Closed</option></select><button class="primary">Save response</button></form>`:''}</div>`).join('')||'<div class="panel">No queries yet.</div>'}`}

function bind(){bindWorkerSchedule();document.querySelectorAll('[data-worker-decision]').forEach(b=>b.onclick=async()=>{if(b.disabled)return;const row=b.closest('tr');row.querySelectorAll('button').forEach(button=>button.disabled=true);try{await api('/assignments/'+b.dataset.workerDecision+'/decision','PATCH',{decision:b.dataset.decision});await switchTab('assignments')}catch(error){notify(error.message);row.querySelectorAll('button').forEach(button=>button.disabled=false)}});document.querySelectorAll('[data-details]').forEach(b=>b.onclick=()=>openEventDetails(Number(b.dataset.details))); let selectedEventCategory='all';const eventSearch=$('eventSearch'),eventSort=$('eventSort'),applyEventDiscovery=()=>{const cards=Array.from(document.querySelectorAll('.card[data-category]')),query=(eventSearch?.value||'').trim().toLowerCase(),category=selectedEventCategory;for(const card of cards){const matchesCategory=category==='all'||(card.dataset.category||'').toLowerCase()===category,matchesSearch=!query||card.textContent.toLowerCase().includes(query);card.hidden=!(matchesCategory&&matchesSearch);}const mode=eventSort?.value||'date';cards.sort((a,b)=>mode==='title'?a.dataset.title.localeCompare(b.dataset.title):mode==='price'?Number(a.dataset.price)-Number(b.dataset.price)||a.dataset.date.localeCompare(b.dataset.date):a.dataset.date.localeCompare(b.dataset.date));if(cards[0]){const grid=cards[0].parentElement;cards.forEach(card=>grid.appendChild(card));}const count=$('visibleEventCount');if(count)count.textContent=cards.filter(card=>!card.hidden).length+' events';};document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{selectedEventCategory=(b.dataset.filter||'All').toLowerCase();document.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('selected',x===b));applyEventDiscovery();});if(eventSearch)eventSearch.oninput=applyEventDiscovery;if(eventSort)eventSort.onchange=applyEventDiscovery;let f=$('createEvent');if(f)f.onsubmit=async e=>{e.preventDefault();try{let d=Object.fromEntries(new FormData(f));await api('/events','POST',d);notify('Event created');switchTab('events')}catch(e){notify(e.message)}};document.querySelectorAll('[data-saveuser]').forEach(b=>b.onclick=async()=>{let id=b.dataset.saveuser;try{await api('/users/'+id,'PATCH',{role:$('role'+id).value,paid:+$('paid'+id).value,rate:+$('rate'+id).value});notify('User updated')}catch(e){notify(e.message)}});let a=$('assignForm');if(a)a.onsubmit=async e=>{e.preventDefault();try{await api('/assignments','POST',Object.fromEntries(new FormData(a)));switchTab('assignments')}catch(e){notify(e.message)}};document.querySelectorAll('[data-status]').forEach(b=>b.onclick=async()=>{if(b.textContent==='Completed')return;try{await api('/assignments/'+b.dataset.status,'PATCH',{status:b.dataset.next});switchTab('assignments')}catch(e){notify(e.message)}});document.querySelectorAll('[data-rate]').forEach(b=>b.onclick=async()=>{let rating=prompt('Rating from 1 to 5');if(!rating)return;try{await api('/assignments/'+b.dataset.rate,'PATCH',{rating:+rating});switchTab('assignments')}catch(e){notify(e.message)}});let c=$('checkinForm');if(c)c.onsubmit=async e=>{e.preventDefault();try{let raw=String(new FormData(c).get('ticketNumber')||'').trim().toUpperCase();if(!/^CP-\d{6,}$/.test(raw))throw Error('Enter a valid ticket number, e.g. CP-000001');await api('/checkin','POST',{ticketId:Number(raw.slice(3))});notify('Ticket checked in');switchTab('registrations')}catch(e){notify(e.message)}};let q=$('queryForm');if(q)q.onsubmit=async e=>{e.preventDefault();try{await api('/queries','POST',Object.fromEntries(new FormData(q)));switchTab('queries')}catch(e){notify(e.message)}};document.querySelectorAll('[data-reply]').forEach(f=>f.onsubmit=async e=>{e.preventDefault();try{await api('/queries/'+f.dataset.reply,'PATCH',Object.fromEntries(new FormData(f)));switchTab('queries')}catch(e){notify(e.message)}});let ch=$('chatForm');if(ch)ch.onsubmit=async e=>{e.preventDefault();let q=ch.elements.namedItem("question").value;let h=$('chatHistory');h.insertAdjacentHTML('beforeend',`<div class="bubble mine">${esc(q)}</div>`);ch.reset();try{let endpoint=$('aiProvider').value;let r=await api('/'+endpoint,'POST',{question:q});h.insertAdjacentHTML('beforeend',`<div class="bubble">${esc(r.answer)}</div>`)}catch(e){notify(e.message)}}}
(async()=>{try{me=await api('/me');if(me)init()}catch(e){console.warn(e)}})();

function coverFor(e){let c=(e.category+' '+e.title).toLowerCase();return /hack|code|tech|robot|innovation/.test(c)?'/covers/technology.jpg':/sport|football|cricket|athlet/.test(c)?'/covers/sports.jpg':/gaming|esport|game/.test(c)?'/covers/gaming.jpg':/workshop|design|photo|art/.test(c)?'/covers/workshop.jpg':/quiz|competition/.test(c)?'/covers/competition.jpg':'/covers/cultural.jpg'}
function renderRoleOverview(){let data={
admin:['Command center','Oversee users, event approvals, tickets, workforce and support requests.','Manage all college events and user roles.'],
organizer:['Event control room','Coordinate your assigned events, workers, tickets and incoming questions.','Plan duties, respond to questions and track attendance.'],
worker:['My workday','Track your assignments, approved earnings and specialist support.','Update your task progress and ask for help when needed.'],
student:['Campus discovery','Find competitions, register and collect your numbered tickets.','Browse upcoming events and ask organizers questions.'],
};let d=data[me.role];return `<div class="role-overview overview-${me.role}"><span class="eyebrow">${me.role.toUpperCase()} DASHBOARD</span><h2>${d[0]}</h2><p>${d[1]}</p><div class="overview-note">${d[2]}</div></div>`}

// Three banners rotate automatically every five seconds, without indicator dots.
let bannerIndex=0;
const bannerPaths=['/banners/technieks-1.jpg','/banners/technieks-2.jpg','/banners/technieks-3.jpg'];
function showBanner(n){bannerIndex=(n+bannerPaths.length)%bannerPaths.length;const img=$('technieksBanner');img.classList.add('fading');setTimeout(()=>{img.src=bannerPaths[bannerIndex];img.classList.remove('fading')},180)}
$('bannerPrev').onclick=()=>showBanner(bannerIndex-1);
$('bannerNext').onclick=()=>showBanner(bannerIndex+1);
setInterval(()=>{if(!document.hidden)showBanner(bannerIndex+1)},5000);
setInterval(()=>{if(!document.hidden)nextFact()},5000);
function formatTime(t){if(!t)return 'Time TBA';const [h,m]=t.split(':').map(Number);return `${h%12||12}:${String(m).padStart(2,'0')} ${h>=12?'PM':'AM'}`}
function openEventDetails(id){
 const e=events.find(x=>x.id===id);if(!e)return notify('Event not found');
 const d=$('eventDetailDialog');
 $('eventDetailBody').innerHTML=`<span class="tag">${esc(e.category)}</span><h2>${esc(e.title)}</h2><p>${esc(e.description||'Join us for this campus event.')}</p><div class="event-detail-grid"><div><strong>📅 Date</strong><span>${esc(e.day)}</span></div><div><strong>🕒 Time</strong><span>${formatTime(e.start_time)} – ${formatTime(e.end_time)}</span></div><div><strong>📍 Venue</strong><span>${esc(e.venue)}</span></div><div><strong>🎟 Entry</strong><span>${e.price?'₹'+e.price:'Free'}</span></div><div><strong>👥 Capacity</strong><span>${esc(e.capacity)} seats</span></div></div>${['student'].includes(me.role)?`${renderOccupancy(e)}<button class="primary" id="detailTicket" ${!e.has_ticket&&e.registered_count>=e.capacity?'disabled':''}>${e.has_ticket?'View my tickets':e.registered_count>=e.capacity?'Sold out':'Get ticket'}</button>`:''}`;
 const t=$('detailTicket');if(t)t.onclick=async()=>{if(e.has_ticket){d.close();return switchTab('tickets');}try{const r=await api('/register','POST',{eventId:e.id});d.close();notify(r.message);switchTab('tickets')}catch(err){notify(err.message)}};
 if(typeof d.showModal==='function')d.showModal();else d.setAttribute('open','');
}
$('closeEventDetail').onclick=()=>$('eventDetailDialog').close();



