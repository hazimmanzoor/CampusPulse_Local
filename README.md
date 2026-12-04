# NIE Nexus — Specialist Charts and Worker Scheduling

## Notifications, charts and appearance

- Open the bell at the top right after signing in. Students see ticket bookings and support replies, workers see active duties and support replies, and organizers see proposal reviews and support requests. Marked notifications are remembered in the current browser for each account.
- Admins receive active schedule and capacity alerts. Overlapping times at the same venue trigger a double-booking alert. Overlapping events at different venues are flagged for schedule review. Back-to-back events can share a venue. Select an alert to jump to its proposal. Alerts are advisory and refresh while the workspace is open.
- In Admin Overview, use **Manage Venue Seat Limits** to enter venue capacities. Alerts also flag ticket counts that exceed an event’s listed capacity. Admin dashboards show event outlook, registration demand and an approval-pipeline chart. Organizer dashboards show proposal status, ticket check-in and registration-demand charts. Schedule calculations use India Standard Time.
- Student accounts have a **Student Rules** section with registration, ticket, entry and safety guidelines. **Tickets & Event Details** shows the entry fee and a chart of booked and available seats. **My Tickets** displays occupancy for booked events. Pass purchases are separate from event registrations.
- The admin **Event Approvals** page groups proposals by review status and shows event, budget and entry-fee decisions in a single review card.
- Choose **Coffee Roastery** under Appearance for cream and caramel gradients, realistic coffee beans, slow background movement and drifting steam. Coffee, Dark and Ocean also use translucent liquid-glass surfaces across the dashboard and sidebar. Theme animations respect the device’s reduced-motion setting.
- Dashboard cards, controls and the sidebar use a shared rounded-corner system and consistent navigation order across roles.

This update starts from CampusPulse_Five_Specialist_Chatboxes_b5da704a.zip. The database and existing project records supplied in that archive are preserved.

## Start
Requires Node.js 26 or later. Open the project folder in VS Code and run `npm start` in its terminal. The server binds only to this computer at `127.0.0.1:3000`; open http://localhost:3000. Dependencies are included from the supplied archive; run `npm install` if they need to be restored. If port 3000 is occupied, use a free port from PowerShell: `$env:PORT=3001; npm start`. Use the HOD demo logins below for department-head access.

To upgrade a running copy, back up campuspulse.db first, replace application files while keeping your current database and private .env file, then restart the server. Startup renames the known numbered demo logins in place. It retains eight student samples; tickets and related records from the two retired sample students are reassigned to retained accounts. New specialist conversations use an additive specialist_messages table.

### HOD demo logins

All five department-head demo accounts use the password `Campus123!`:

| Workspace | Demo login |
| --- | --- |
| HOD CSE | `hod.cse@demo.test` |
| HOD ISE | `hod.ise@demo.test` |
| HOD Mech | `hod.mech@demo.test` |
| HOD ECE | `hod.ece@demo.test` |
| HOD Civil | `hod.civil@demo.test` |

### Organizer, worker and student demo logins

These are fictional sample identities for the local demo. Every account below uses `Campus123!`.

| Role | Name | Demo login |
| --- | --- | --- |
| Organizer | Ananya Rao | `ananya.rao@demo.test` |
| Organizer | Vikram Shah | `vikram.shah@demo.test` |
| Organizer | Meera Kulkarni | `meera.kulkarni@demo.test` |
| Organizer | Rohan Nair | `rohan.nair@demo.test` |
| Organizer | Sana Khan | `sana.khan@demo.test` |
| Worker | Arjun Menon | `arjun.menon@demo.test` |
| Worker | Kavya Iyer | `kavya.iyer@demo.test` |
| Worker | Dev Patel | `dev.patel@demo.test` |
| Worker | Isha Reddy | `isha.reddy@demo.test` |
| Worker | Neel Joshi | `neel.joshi@demo.test` |
| Student | Aarav Sharma | `aarav.sharma@demo.test` |
| Student | Diya Nair | `diya.nair@demo.test` |
| Student | Kabir Mehta | `kabir.mehta@demo.test` |
| Student | Ananya Pillai | `ananya.pillai@demo.test` |
| Student | Rohan Verma | `rohan.verma@demo.test` |
| Student | Sara Khan | `sara.khan@demo.test` |
| Student | Vivaan Iyer | `vivaan.iyer@demo.test` |
| Student | Meera Reddy | `meera.reddy@demo.test` |

The admin **People & Roles** view summarizes student, organizer, worker and HOD account counts and labels each account. Organizer and admin registration/check-in views show the attendee's name and role.

## Welcome page
The cropped Technieks picture has been removed from the first welcome screen. A complete campus illustration, revised headline, clearer calls to action, balanced spacing and responsive styling replace it. Existing event banners inside the dashboard remain available. Student sign-up, sign-in, published events and the other dashboard workflows are retained.

## Liquid pour scroll

The homepage draws a translucent liquid layer on a fixed canvas. Its height follows the page's scroll progress, recedes when scrolling up, and uses a restrained two-part wave with soft reflections. `requestAnimationFrame` smooths the level and wave; the canvas is pointer-transparent and capped to a modest pixel ratio for mobile performance. Reduced-motion mode removes the oscillating wave and follows scroll directly. Sign-in and student join use a short fade, and browser Back returns to the saved homepage position.

## AI Specialists
Organizer and worker accounts have five specialists: Venue Agent, Budget Agent, Schedule Agent, Participant Agent and Communication Agent. Open AI Specialists, choose a specialist and type a message. Organizers can inspect their own approved events; workers can inspect events with an active assignment. The general Campus Assistant stays available as a separate sidebar item. Admin and student accounts do not have AI Specialists access.

Each conversation is separate for the account, selected event, event revision and agent. General guidance is available without selecting an event. Event data is restricted to the approved events in each role’s workspace.

Each agent includes 500 new questions across its 50 event topics, eight chart requests, and its original questions. The shared off-topic examples test how each specialist redirects unrelated questions. If a question is unclear or unsupported, the specialist rotates among two- or three-sentence replies within the conversation.

The knowledge files are in knowledge/. The matcher supports common abbreviations, spelling correction, fragments, question variations and specialist routing. A question belonging to another specialist directs the user to that agent. Mixed topics are split or referred, and unclear questions request detail rather than a guessed answer. Arbitrary incomplete text cannot always be identified accurately.

Recorded venue, capacity, event date/time, budget, fee, aggregate registrations and the worker's own duties/earnings can be included in answers. Participant names and other workers' private pay records are not disclosed. Drafts are not sent; approvals, reservations, purchases and payment records are not created through chat. Official controls remain with Organizer and Admin.

## Specialist charts

Choose an approved event in **Event Context**. The **Event Data** panel shows seat occupancy in Venue, budget or personal pay in Budget, the IST time window and duty progress in Schedule, registration and check-in totals in Participant, and support-request statuses in Communication. Relevant new answers can include a chart in the conversation. Workers see their own duties, pay and support-request counts. General guidance asks you to select an event before displaying charts.

## Worker schedule conflicts

Workers receive a bell notification when duties on different approved events overlap. On **Assignments**, each option shows which event it will keep and which overlapping assignments it will release. Back-to-back times can both be kept. The organizer sees released duties and can reassign them. Choosing a duty leaves existing shifts and payment records intact.

## Verification
Run npm test.

Checks cover every saved question and its cross-agent routing, original typo and fragment cases, and varied replies for unsupported and off-topic questions. Service tests use in-process Express and SQLite to verify role and event access, private histories, aggregate chart data, and conflict choices and releases. They use isolated fixture data.

The specialist workspace is limited to organizer and worker roles. The dashboard and approvals pages use the event records available to each signed-in role.

## Event conflict alerts and review history

Admins now see red in-app alerts in both Notifications and Event Approvals when future events overlap by date/time or venue limits are exceeded. The alert links to the highlighted proposal. New pending or escalated support questions appear in Notifications as green alerts and open the support inbox. Each proposal can load its saved admin decisions, reviewer, timestamp, budget, entry fee and feedback under Approval History.

## Assigned event review and organizer discussion

When an organizer submits a new proposal, they choose one HOD / Admin as its reviewer. The proposal remains with that reviewer when it is edited and resubmitted. Other HOD accounts cannot review or approve it; the server checks this for both the event queue and review action. Organizers and the assigned HOD can use the event discussion on the proposal to ask for details or provide more information. Formal event, budget and entry-fee decisions still use the approval controls and are recorded in approval history.

NIE Assist stays fixed at the bottom-right while a user is signed in. Its launcher uses a different corner shape for Admin, Organizer, Worker and Student accounts, and workers can open it alongside their AI Specialist tools.

## Worker assignment offers

A newly assigned duty appears as an offer. Workers can accept or decline it; accepted duties can then be moved through progress states. If accepted or pending assignments overlap, the worker chooses the event to keep. Organizers and admins see each worker’s decision in the assignment table.

## Scroll reveals

Page sections, dashboard cards and panels reveal with a small GPU-friendly fade and rise as they enter view. The effect also applies to dynamically opened dashboard sections, respects reduced-motion settings, and does not add a scrolling or animation dependency.
