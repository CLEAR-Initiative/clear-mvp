# CLEAR

CLEAR (Crisis Learning, Early-warning, Anticipation, and Response) is a humanitarian
decision-support platform for the Norwegian Refugee Council. This Next.js app is a BFF
that proxies to backend services; it owns no domain data of its own.

## Language

### Agent

**CLEAR Agent**:
The one Agent a user chats with in CLEAR. It answers by calling tools on the user's behalf —
over CLEAR's own data (Signals, Events, Alerts, Crises, situation analyses), CLEAR's knowledge
base, and **NRC Find** — and shows which sources it drew on.
_Avoid_: "the bot", "assistant", personas; "data agent", "Mastra agent" (Mastra is the
framework, not the concept); "Find Agent" (retired — NRC Find is a source, not an Agent).

**Agent drawer**:
The right-hand slide-out, reachable from anywhere in the app, where the user chats with the
**CLEAR Agent**.
_Avoid_: "chat panel", "sidebar" (ambiguous with app navigation).

**Agent page**:
The full-screen `/agent` view of the same **Threads** as the **Agent drawer** — a list of the
user's past **Conversations** beside the open **Thread**.
_Avoid_: "chat history page", "the Agent" (the page is not the **CLEAR Agent**).

**Agent navigation**:
The **CLEAR Agent** changing what the user is looking at — opening an Event, Signal or
Crisis, or setting map/detection filters — without changing any data. Always announced in
the **Thread** and always reversible with **Back** to the exact previous view.
_Avoid_: "agent actions" (implies data changes), "auto-navigate".

**Agent budget**:
A user's daily allowance of **CLEAR Agent** usage. Once spent, the CLEAR Agent declines new
turns until it resets.
_Avoid_: "quota", "credits", "rate limit" (a rate limit is about bursts, the budget is about spend).

**Agent metrics**:
The **CLEAR Agent** section of the admin `/admin/metrics` page: spend, cost per **Turn**, latency,
tokens, tool calls, and what people ask, by ISO week, with a marker where the answering model
changed. clear-api defines and computes it (`agentMetrics`, clear-api ADR-0013); this app only
charts it. Question text is shown only on an explicit click, and clear-api logs that read.
_Avoid_: "usage dashboard", "cost page" (it is one section of `/admin/metrics`).

**Turn**:
One answer the **CLEAR Agent** gave, with the model, tokens, cost and latency recorded for it.
The unit of the **Agent budget** and of **Agent metrics**; clear-api's term.
_Avoid_: "request" (one turn makes several model requests), "message" (a turn is the answer plus
its usage).

**Current view**:
What the user is looking at when they send a turn — the page, the Event/Signal/Crisis on
screen, and the active map or detection filters — expressed as identifiers and filters, never
as the data itself. Sent to the **CLEAR Agent** with every turn and kept with that turn.
Shown to the user beside the **Thread**, by name; it changes only when what the user is
looking at changes — the user never edits it directly.
_Avoid_: "page context", "screen state".

**NRC Find**:
NRC's self-hosted knowledge base of NRC documents, answered by an open-weight model running
on NRC infrastructure. Stateless: each question is answered alone, with no memory of prior
questions. In CLEAR it is one of the sources the **CLEAR Agent** consults, not a separate Agent.
_Avoid_: "the LLM", "the model" (NRC Find is a knowledge source, not a raw model).

**Answer**:
The **CLEAR Agent**'s response to one turn, streamed as it is written.

**Source document**:
A passage from a knowledge base (**NRC Find** or CLEAR's own) that an **Answer** cites.
Belongs to the one Answer it was cited in.
_Avoid_: "citation", "reference", "result".

**Thread**:
The on-screen view of one **Conversation** (stored in clear-api) with the **CLEAR Agent**.
Earlier turns are part of what the Agent answers from.
_Avoid_: "chat" (as the stored record — that is a **Conversation**).

### Detection hierarchy

**Signal**:
A raw observation from a source (Dataminr, ACLED, partner/manual entry, and similar).
_Avoid_: "alert" for raw feed items; "event" for an unclustered observation.

**Event**:
A clustered/classified incident composed of one or more **Signals**.
_Avoid_: treating Event as synonymous with Alert; calling every map pin an Event.

**Alert**:
An **Event** (or set of Events) raised into the attention lifecycle
(`draft` | `published` | `archived`) — what analysts act on first.
_Avoid_: using Alert for any raw Signal; "notification" (product push/tagging is separate).

**Time to detection** (TTD): defined by clear-api (its `CONTEXT.md` "Time to detection" entry and ADR-0011), shown read-only on the admin `/admin/metrics` page, never recomputed here.

**Progress over time**: the first section of the admin `/admin/metrics` page. One metric at a time from clear-api's metric registry (its ADR-0015: `metricDefinitions` lists the keys with name, Notion dimension, unit, method text and time basis; `metricSeries` reads any of them as numerator over denominator per bucket by day, ISO week or calendar month, optionally grouped by source) through `metrics.definitions` and `metrics.series`. A key this app has a translation for shows it; any other shows the registry's English name, so a new metric appears without a frontend change. The markers drawn on it are clear-api's metric annotations (its ADR-0016): the changes recorded against the metric, read for the range through `metrics.annotations`, added and removed by admins from the section (`metrics.createAnnotation`, `metrics.deleteAnnotation`); the before-and-after beside the chart compares the seven whole days before the latest marker with the days after it, read over its own window. An "At a glance" grid above it shows every registry metric over the last 12 weeks, each tile selecting that metric. The whole page's state (range, country, metric, bucket size, grouping, the source picker) lives in the URL, so a view can be shared, reloaded or linked from a Notion metric row: `/metrics?metric=DISTRICT_OR_FINER&granularity=day&from=2026-10-25&to=2026-10-31`. Nothing about what counts is decided here. For a metric that has a replay series (location precision; clear-api ADR-0020), a "Replay run" selector lists the runs that re-located Signals in the range (`metrics.replayRuns`). The chosen run is a second, dashed line: what that pipeline version does with the same Signals, each in the bucket it was first located in, beside the history lines. A sentence above the chart states the run's coverage: how many of the Signals in range it re-processed. The run choice is not in the URL.

### Review

**Inbox**:
The one queue of **Review items** a reader may act on (`/inbox`): hotline threads for
platform admins (`hotline_inbox`), **Proposed signals** for deciders, that is admins and
analysts (`impact_prior_review`, a flag key kept from before the rename), **Location
challenges** for platform admins and the admins of the team each was filed for, and
**Unresolved place names** (the Places tab) for the same people. One
access rule (`src/lib/inbox-access.ts`) gates the page and its nav entry; clear-api's
guards are the enforcement.
_Avoid_: "hotline inbox" for the whole page — that is one kind of Review item.

**Review item**:
One thing in the **Inbox** waiting for a person's decision: a hotline thread (Add to
CLEAR / Archive / Reject), a **Proposed signal** (accept, or reject with a rationale) or a
**Location challenge** (accept the proposed point, place a different one, or decline) or an
**Unresolved place name** (use a suggested place, place a point, not a place, or ambiguous). A
Proposed signal is also decidable from its **Event** page: two doors, one decision. The
Inbox groups an Event's Proposed signals into one entry and counts decisions waiting: one
per thread, undecided Proposed signal, open Location challenge or open Unresolved place name. In product copy the filter and an Event's group
read "Proposed signals"; a web request reads "Web search".
_Avoid_: a whole ImpactPrior as a Review item — nothing proposes one any more (the
**ImpactPrior** is computed).

**Unresolved place name** (clear-api `UnresolvedPlaceName`, clear-api ADR-0019):
A place name, as written in **Signals**, that geocoding could not place inside the Signal's
area. One Review item per name, country and state, under the Inbox's **Places** tab, listed
with the names most Signals use first. The decider resolves it once: **Use this place** (a
suggested GeoNames place, or a district or landmark CLEAR already has), **Place on map**,
**Not a place** or **Ambiguous**. A location answer becomes a **place alias** in clear-api, so
the next Signal with that spelling is placed without review, and the Signals that wait on the
name move at once. Who decides is the rule of ADR-0007: platform admins, and team admins for
names in their team's area. The suggestions are optional help; nothing forces a decider to
pick a gazetteer name (ADR-0003 is about challenges, and stays as it is).
_Avoid_: "failed geocode" (the Signal still has a location: its state or country); "synonym"
for a place alias in code.

**Place research** (Inbox Places pane, flag `place_research`):
A decider asks a Worker to research an unresolved place name with **Research this place**. The pane shows "Research is waiting" (the Task is PENDING) or "Research is running" (LEASED), and asks clear-api again every 10 seconds while a Task is open. The Worker's **place proposal** then shows as a researched suggestion with its confidence, its reason, its sources and a pin, or as "not found" / "not a place" with the reason. **Use this place** resolves the name with a `POINT` answer and the proposal's id. The Worker never resolves a name. In the queue list each row shows a badge: "Research running" (a Task is open; this comes first), or "Researched: found", "Researched: not found", "Researched: not a place" (the outcome of the newest proposal). A filter lists all rows, the researched rows, or the rows with a found place. clear-api filters, so the count is the count of the filter. The order of the list does not change: it stays by impact. Defined in clear-api's CONTEXT.md and ADR-0019.
_Avoid_: AI suggestion, auto-resolve

**Crisis** (flag `crisis`, on by default):
A group of Events that a person names and follows as one situation. People create one from an Event (**Add to crisis**, then create new) or from the Detection bulk bar, and find it again on the **Crises** page (`/crises`, in the nav): every crisis they can see, newest first. Crises are being redesigned (Ticket #1665). An admin can turn the flag off: then nobody can create a crisis or add an Event to one, the nav has no Crises item, the Map has no Crisis marker view, and `/crises` and `/crisis/<id>` are 404s. The crises in clear-api stay. The map-v2 **Crisis layer** section is a different thing: it filters Alerts, Events and Signals by crisis type and does not depend on this flag.

**Place alias** (clear-api `PlaceAlias`, clear-api ADR-0019):
A spelling that CLEAR maps to one of its own locations, used before GeoNames when a Signal
is placed. The Places tab's **Aliases** view is the list of them: spelling, the place it
points to, where it applies (one state, or the whole country), its source (**Review**: a
decider resolved an Unresolved place name; **Seed list**; **Added by hand**) and who added it.
A decider adds a spelling before any post uses it, changes an alias's target, scope or note,
or deletes it. A resolution writes two aliases, one for the Latin spelling and one for the
Arabic one; they are separate rows. Deleting an alias sends its place name back to the queue
and does not move Signals back. Everyone who decides reads the whole list; a team admin
changes the aliases of their team's states, a platform admin all of them and the country-wide
ones. The spelling is the alias's key, so it does not change: delete and add.

**Proposed signal** (clear-api `CaseProposal`; "Web case" in older notes):
One historical case the web Worker found while enriching an **Event**: when and where, the
source's words and link, the figures it gives (on the ontology's seven metric types), and
the CLEAR Event it matches when CLEAR already holds one. The unit a decider accepts or
rejects, one by one (a rationale is required to reject). The Inbox groups the proposed ones
under the Event they were found for; a decided one turns to its decision in place, and an
accepted one links to the Event it now sits on (the matched one or a new historical Event).
_Avoid_: "web prior", "web case" in product copy.

**ImpactPrior** (clear-api `Event.computedImpactPriors`; "Computed ImpactPrior"):
What has typically happened before for an Event's hazard in its country, computed on read
from CLEAR's accepted history (the median figure and its range per metric, population group
and unit), with the number of past Events it rests on shown beside the figure and a "low
confidence" marker below three. Shown read-only on the Event page's Enrichment section as
"From CLEAR's history": nothing to decide. Accepting a **Proposed signal** adds to the
history it is computed from. The only ImpactPrior clear-mvp knows: the Worker-proposed whole
prior (clear-api `impactPriors`, `decideImpactPrior`) is retired and no longer read.
_Avoid_: "evidence" alone; "proposed prior".

**My requests**:
The Inbox's view of the Tasks the signed-in user requested (clear-api `myTasks`), under
their own filter: kind and source, status, error, outcome, and the Proposed signals a Task
produced, read-only, with Cancel while a Task is open. Status, not a **Review item**: never
in "Everything", the awaiting count or the nav badge, and visible only to its requester.
Any content reader with `event_enrichment` on reaches the Inbox for it.
_Avoid_: "my tasks" in product copy (a Task is the system's unit; the person made a request)

**Source kind**:
Which Worker kind a Task is for, under the `event.impact_prior` family: today
`event.impact_prior.web` alone (the Claude routine that searches CLEAR, then the web, shown
as "Web search"). One request fans out into one Task per enabled kind (clear-api
`TASK_IMPACT_PRIOR_KINDS`). Older kinds — the bare `event.impact_prior`, the retired
`event.impact_prior.clear` — can remain in an Event's Task history and read as a generic
"Impact prior" request.
_Avoid_: tier, worker type, provider

**Notification** (in-app):
A row clear-api writes for one user, shown in the nav's bell; today only **Task**
outcomes (`notificationType: "task"`), each linking an in-app path. Distinct from an
**Alert** and from alert-subscription push/email.
_Avoid_: "notification" for an Alert or for the attention lifecycle.

### Location trust

**Location challenge**:
An analyst proposes where a **Signal** should be instead, for their team, without the
system forcing alternate candidates. **Product copy says "change"**: "Change location"
files one and the **Inbox** tab is "Location changes"; clear-api and the code keep
"challenge". The form shows where the Signal is now (its place and exact coordinates) and
asks where it should be: its **Location correction**, required since 2026-10-29 (older
challenges without a point still reach the **Inbox**). **Signals only**: a parent
**Event** / **Alert** may show that a child Signal has an open challenge, but corrections
do not attach to Event/Alert pins. **Entry:** the ⋯ menu at the top right of Signal
detail **and** the Signal **Marker detail panel** (same action, two doors), for the
active team's analysts and platform admins. The team's admin decides it in the
**Inbox** (see **Consideration**). A Signal has at most one open challenge: filing again
replaces it. clear-api persists challenges
([docs/clear-api-location-challenge.md](docs/clear-api-location-challenge.md)).
_Avoid_: “top‑3 locations” as a required step; "challenge" in product copy; challenging
Event/Alert pins; map-only or detail-only entry; a challenge that moves the Signal by
itself.

**Location correction**:
The proposed new **point** (lat/lng) for a challenged **Signal**, submitted for
**consideration**: a place search, a click on the map (in the form, or on the Map page's
own map), or typed lat/lng. Place name / note may accompany it but are not required.
Filing it changes nothing on the Signal: the point is written only if the team's admin
accepts it.
_Avoid_: treating submit as immediate overwrite; requiring a gazetteer name pick.

**Dual location display**:
Only when a **Location correction** (proposed point) exists: the map shows **both** the
source pin and the proposed pin (e.g. solid vs ghost) while the challenge is open. A bare
**Location challenge** (no correction) keeps the source pin with a challenged affordance,
and no second pin. Once it is decided, the Signal has one pin again.
_Avoid_: hiding the Signal until resolved; silently replacing the source pin; showing
a ghost pin when no correction was submitted.

**Other site**:
A place a Signal's text names beside its primary location (`generalLocation`), that the
pipeline resolved (clear-api `Signal.otherSites`, ADR-0025). The signal and event minimaps
show each one as a **site pin**: a small ring with the place name beside it, so the
primary pin stays the solid one. One place gets one pin, even when several Signals of an
Event name it. Grouping reads the primary location only. The large maps (`/map`, the
detection map) do not show other sites.
_Avoid_: calling an other site a second location; treating it as a **Location correction**.

**Consideration**:
The open state of a **Location challenge** (clear-api status `consideration`) until the
admin of the team it was filed for, or a platform admin, decides it in the **Inbox**:
**accept** writes the proposed point onto the Signal, **place a different point** writes
one the admin places instead (place-on-map primary, place search and manual lat/lng
secondary), and **decline** leaves the Signal as it is. An admin may decide one they
filed. A written point becomes the Signal's general location and survives later
source revisions; which **Event** the Signal belongs to does not change. See
[ADR-0007](docs/adr/0007-team-admins-decide-location-challenges.md).
_Avoid_: conflating with **Alert** draft/published/archived.

**Location admin**:
Not a role. The admin of the team a **Location challenge** was filed for decides it (see
**Consideration**).
_Avoid_: reusing platform `admin` as the gazetteer role by default.

### Invited-user onboarding

**Welcome**:
The post-invite setup path — `/welcome/profile` then `/welcome/settings` — before the
user enters the product. Completing Welcome does **not** complete onboarding; the
**Product Tour** still runs. **Forced only for fresh invites** (post `/accept-invite`).
Existing users are never redirected into Welcome/Tour; they may opt in via Profile
“Show tour again”.
_Avoid_: calling Welcome "onboarding" alone (onboarding = Welcome + Product Tour);
conflating with the legacy `/onboarding` org/team/locations flow (to be retired);
re-trapping veterans because localStorage lacks timestamps.

**Product Tour**:
A short, guided walkthrough (driver.js) that teaches the detection hierarchy and lands
the user on the map. **Teaching order (analyst urgency):** **Alert → Event**, with
**Signal** mentioned in Event copy as source material — not a first-class tour stop in
this merge. **Stop list (this merge, 4 stops):** (1) Detection → **Alerts** tab,
(2) Detection → **Events** tab, (3) Map → **Layers**, (4) Map → **canvas** (Finish).
**Map Layers tour stop**:
Teaches the **live** Layers surface only — data view, basemap (Streets / Satellite),
Roads, boundaries, and other controls that already work. Does **not** pitch
Coming-soon rows (IDP Density, Blockages, NRC locations) or future topography work.
_Avoid_: north-star teases in tour copy; implying stub toggles are usable.

**Out of scope for this merge:** Signals-as-a-stop; Insights stops; Map filters stop;
full layer curriculum / live NRC·IDP·Blockages; server-persisted tour timestamps
(localStorage until Expo #32).
_Avoid_: "map tour" as the product name (the tour starts on Detection); teaching
Signal → Event → Alert as the tour path (that's the data pipeline, not the tour);
an 8-stop Detection → Insights → Map hop as the minimal ship.

### Usage analytics

**Usage analytics**:
Self-hosted Umami page views plus a fixed list of **usage events**, sent only for
signed-in, non-admin users who haven't opted out, when the build carries the Umami env
vars and the `usage_analytics` flag is on. Never loads on pre-login pages (they carry
tokens in the URL). Page views keep only the path plus `tab`, `panel` and `from`.
**Usage event**: one entry in the allowlist in `src/lib/analytics/events.ts`, sent with
`track()`. Properties are fixed values or record ids — never names, emails, search text,
Agent prompts, titles or other free text. The tracker is identified with the user cuid,
global role, team role, organisation id, team id and language.
**Event source** (`from`): the fixed value every in-app link to an Event carries —
`map`, `detection`, `analysis`, `crisis`, `signal`, `related_event`, `agent`, `inbox`,
`email`, `sms`, `webhook` (`src/lib/analytics/event-source.ts`). Missing or unknown is
`direct`. `event.opened {from}` fires once per open (page or Detection preview).
**Analytics opt-out**: the Profile toggle; stored on the account (clear-api
`User.analyticsOptOut`, read via `auth.me`), so it holds in every browser. Off means the
tracker isn't loaded at all, and it doesn't load until the account value is known. A
first-party cookie mirrors it so `beforeSend` stops sending in other open tabs at once; a
legacy per-browser opt-out cookie is copied onto the account once.
_Avoid_: calling this "telemetry" (that's clear-pipeline's LLM-call telemetry);
adding an event property that can hold free text.

### Brief

**Brief**:
A platform admin's hand-picked summary of one area over one **Brief window**, emailed to a
**Recipient list**. Fixed sections: title and window, summary, counts, picked items
(Alerts → Events → Signals, each with an optional analyst note) and closing notes. Built on
the hidden, admin-only `/brief` page: the Brief on the left, Detection's History list with
checkboxes on the right. A **draft** autosaves in clear-api; **sending** freezes it, and each
picked item keeps the snapshot (title, severity, location, types, time) it was sent with.
One area per Brief: a country, state or district. Cadence is daily, weekly or monthly.
**Brief window**: the rolling 24 hours, 7 days or 30 days ending when the Brief was started
(or last **Refreshed to now**). Alerts and Events fall in it by their first Signal, Signals by
publication, the same as the History list and `entityStats`. A picked item from before the
window is marked "from <date>".
**Recipient list**: a named set of email addresses a Brief is sent to, managed on `/brief`.
Addresses need not belong to CLEAR users; each email carries an unsubscribe link.
**Alert Digest**: clear-api's automatic email of Alert titles to daily/weekly/monthly
alert subscribers (`notifyAlertDigest`). Nothing calls it yet; a Brief is the hand-made
counterpart, not a replacement.
_Avoid_: "report" (collides with ReliefWeb reports, LogIE PAC reports and the Analysis
page's PDF) and "digest" for a Brief; sending a Brief to alert subscribers.

### Detection detail navigation

**Quick Navigation**:
Prev/next controls on Signal and Event detail pages that move through the Detection list
order (including active filter/sort context) without remounting the page shell.
_Avoid_: full-page navigation flash; treating Quick Navigation as a browser history stack
of unrelated entities.

**Navigation Transition**:
The loading behavior during Quick Navigation: stable chrome (back, arrows, position); data
slots show skeletons while the target entity is pending; resolved content **replaces**
skeleton with an instant swap (no fade-from-transparent).
_Avoid_: white overlays; page-level content fade-in; opacity-0 entry animations on resolve.

### Map foundation

**Signal cluster**:
A group of **Signals** that sit close together on the map at the current zoom, drawn as
one numbered **Severity donut**, with or without a **Working country**. Clicking it zooms
in until it splits, except for **Stacked signals**, which it selects.
_Avoid_: "event" or "crisis" for a cluster (a cluster is a map grouping, not a
**Detection**).

**Severity donut**:
A **Signal cluster** drawn as a ring split by the severity of its signals, from Critical to Low and
then Unknown, clockwise from the top, each part sized by its count,
with the count in the centre.
_Avoid_: "chart" or "pie" for it; a donut that leaves out signals with no severity.

**Stacked signals**:
**Signals** that share exactly the same point, often a country or city centre. Zooming
never splits them, so they stay a **Signal cluster** at every zoom. Clicking that cluster
selects the stack: the **Map panel** lists its signals (the **Stack list**).
_Avoid_: spiderfying stacks on map v2; "duplicates" (stacked signals are distinct
signals at one place).

**Density display**:
How the signals layer shows where **Signals** gather: **Clusters** (numbered **Signal
clusters**) or **Heatmap** (a colour field weighted by severity). The user picks one in the
legend. In Heatmap, the heat gives way to single signals once the map reaches country zoom.
_Avoid_: "aggregation mode" (the old map's code name, picked by zoom, not by the user);
"alerts density".

**Map search**:
On map v2, finding a place name or coordinates and moving the camera there, with a **Search
pin** on the spot. It only moves the camera: the **Map place**, the panel and the filters do
not change.
_Avoid_: "place search" for it (that is the location-challenge form); treating it as a way
to pick the map place; searching **Detections** with it.

**Search pin**:
The marker that shows where the last **Map search** went. It stays while the search bar
shows that place, and goes when the user clears the search or changes the **Map place**.
_Avoid_: "marker" alone (markers are **Detections**).

**Basemap triad**:
Exactly one basemap is active: **Simple**, **Topography**, or **Satellite**. Not a
Satellite checkbox stacked on Simple.
_Avoid_: peer-checkbox Satellite; treating Topography as an overlay instead of a basemap
choice; shipping operational layers before the triad is correct.

**Topography** (basemap):
The relief basemap in the triad. **Hybrid**: readable top-down relief by default
(**hillshade** + **contour lines** + **terrain mesh** together), with a real DEM-backed mesh (Mapbox
`setTerrain` on the existing terrain DEM — not Cesium) so optional tilt reveals true
3D height. Visual **exaggeration is Country-band boosted** (stronger at z5–8, relaxes
toward Site) so Topography is obviously distinct from Simple where program managers
work — exaggeration is visual only; **Point altitude** remains real DEM metres. UI,
glossary, and code all say **Topography** / `topography` (Layers used to say Terrain).
_Avoid_: hillshade-only as the finished product; mesh-without-hillshade as the only
top-down treatment; requiring pitch to understand relief; Cesium / a second map runtime;
treating Topography as an Access layer; an exaggeration slider in this wedge; shipping
Topography that only reads as “slightly shaded Simple” at Country band.

**Terrain mesh** (Topography):
The DEM surface enabled with Mapbox `setTerrain` **only** while **Topography** is
active. Simple and Satellite stay flat (no mesh). **Pitch is opt-in**: camera stays
top-down (`pitch: 0`) until the analyst tilts (gestures / touch pitch on all
basemaps); leaving Topography clears the mesh but preserves pitch. First Topography
selection shows a dismissible **tilt hint** (session or until dismissed) — not
permanent 3D chrome.
_Avoid_: auto-pitch on selecting Topography; a separate “3D” Layers toggle for v1;
silent tilt with no teaching; persistent tilt chrome; leaving the mesh stuck after
switching to Simple or Satellite; resetting pitch on basemap swap; draping DEM on
Satellite or Simple in this wedge.

**Map settings**:
The panel under the basemap choice that holds **Roads**, **Labels** and **Admin
boundaries**. Settings apply on every basemap in the triad.
_Avoid_: putting Map settings in the Layers panel; treating a setting as a basemap.

**Admin boundaries**:
The outlines of one administrative level, Country, States or Districts, chosen under
"Boundaries" in **Map settings**. One level shows at a time, and States is the default;
there is no "off". The
lines come from CLEAR's own locations, the same regions that signals are counted
against, so they cover only the **Working country**, or every country in the **Country
scope** when no country is pinned. Global monitoring shows none.
_Avoid_: calling them a layer (they are a setting, not in the legend); "subdued"
(they are drawn in the map's boundary blue); reading the basemap's own country borders
as Admin boundaries.

**Roads** (overlay):
The basemap's ground network, shown or hidden together. What it covers depends on the style:
- On **Simple** and **Topography** in map v2: the layers in the NRC style's own **Roads**
  folder, drawn as the designer styled them. That is road lines and rail. Road names follow
  **Labels**, and bridges and tunnels always show.
- On **Satellite** in map v2, and on the old map: road lines, footpaths and steps, their
  names and route shields. Rail lines are not part of Roads. The old map draws them with the
  corridor-first emphasis (trunk corridors stand out from minor roads).
_Avoid_: confusing it with **Access** or **Blockages**; moving layers in or out of the
NRC Roads folder in code.

**Labels**:
Every basemap text and icon that is not part of **Roads**: country, state and place
names, points of interest, stations and airports, water and natural features. On
**Simple** and **Topography** in map v2 road names are Labels too, because the NRC style
keeps them in its Labels folder. Turning off both **Roads** and Labels leaves a clean
basemap; water and land stay, and rail stays everywhere except Simple and Topography in
map v2.
_Avoid_: hiding rail lines with Labels.

**Detection level**:
Which **Detections** the map shows: Alerts, Events or Signals, one at a time, or none. It is
chosen in the Crisis layer section of the **Map panel**. The default is Alerts. The map shows
published alerts only.
_Avoid_: "disaster type" (that is a flood, a conflict…); "data view" (the old map's word).

**Map panel**:
The panel on `/map-v2` that sits next to the app nav and floats over the map, on screens
992px or wider. With nothing selected it shows the place header, where the user picks the
**Map place**, above the Crisis layer section, where the user picks the **Detection level**. With a **Map selection** it shows the **Stack list** or the
detail (**Signal detail**, **Event detail**) of that selection.
A signal, event or alert without a title reads "Untitled signal" or "Untitled event" (an
alert reads as its event) everywhere in the panel: not its type, description or id. The type
shows as its pill, not in place of the title.
A selection opens it when it
is collapsed. A round toggle on the panel's right edge collapses it, and the choice is kept
across reloads.
On narrower screens the Map panel is a sheet over the bottom of the map. Lowered, only its
peek shows, a bar naming what the panel shows: the **Map place** with no selection;
raised, it covers the map up to just below the app header and dims the rest. Raised with no
selection, it shows the place header above the Crisis layer section, as on wide screens, and
a change in either keeps it raised. A tap on the peek, a drag up, a
selection and a link to one raise it. The grabber at its top, the dimmed map, a drag down
on its top row, **Show on map** and a close button lower it; the close button also clears
the selection. Whether it
is raised is not kept across reloads, nor shared with the wide screens' collapse. The map
ends above the peek rather than taking an offset, so its controls and centre stay in sight.
The page, not the map, owns the Map panel: it tells the map which part of it is covered
(an offset per side), and the map eases its camera padding, its controls and the Mapbox
attribution to stay clear of that part. When the nav or the Map panel opens or collapses,
the map keeps its centre and zoom: the camera shifts so the visible area stays centred,
and the map does not resize.
_Avoid_: "sidebar" (ambiguous with app navigation); confusing it with **Map settings**,
which opens from the basemap control.

**Timeframe**:
The date range that scopes the **Detections** of the **Detection level** shown on the map. It is
either a **preset** (the last 24 hours, 7 days, 30 days or 90 days) or a **custom range**
set with the handles on the **Timeline**. A timeframe that ends today is counted back from
now, so it moves with time; a preset is one of these. A custom range that ends before today
is fixed dates, and a shared link shows the same dates to everyone. The default is the last
30 days. There is no "all time" timeframe yet.
_Avoid_: "window" (taken by **Brief window** and the Situation Analysis window); "date
filter".

**Timeline**:
The bar at the bottom of the map that shows how many **Detections** of the **Detection level**
there are for each day of the last 90 days, and where the user sets the **Timeframe**. Its count
includes **Detections** that have no location, so it can be higher than the number of dots on
the map. With no Detection level it shows no bars and no count. It opens collapsed on narrow
screens and open on wide screens, and the user can open or collapse it on any screen. The
choice is not remembered.
_Avoid_: "timeline playback" (not designed); confusing it with a **Detection**'s own
history.

**Point altitude**:
The DEM elevation (metres) sampled at a map point while **Topography** is active
(Mapbox `queryTerrainElevation` on the same terrain DEM). Shown in two places: a live
**cursor altitude HUD** while browsing, and on the open **Marker detail panel** next to
**Copyable coordinates**. Display is **approximate** (soft “approx.” / DEM qualifier) —
numeric and point-sampled, not survey grade. Readout only — not an **Access**
constraint and not a substitute for **LogIE** / **Blockages**.
_Avoid_: calling point altitude **Terrain hazards**; deriving passability from DEM in
this wedge; presenting altitude as survey-grade truth; silent metres with no qualifier;
altitude-only-in-HUD or altitude-only-on-marker as the finished v1; inventing a
confidence/uncertainty band in this wedge.

**NRC locations** (layer):
Operational map layer of NRC sites/offices — sibling of **Access** under **Operational**
(presence, not a movement hazard). Sequenced separately from the **LogIE spike** /
**Blockages** wire-up; board order still places it after the **Basemap triad**.
_Avoid_: nesting under **Access**; treating as a Detection data view; bundling IDP
Density + Blockages + NRC as one must-ship; custom layers (#76) before NRC for this stack.

**Spaghetti connector**:
A visual link (e.g. dashed line) between a map marker and its open **Marker detail
panel** so the eye can trace which panel belongs to which pin when several are open.
Ships in one PR with **Copyable coordinates**.
_Avoid_: calling spiderfy “spaghetti” (spiderfy separates coincident pins; spaghetti
ties pin↔panel); splitting click-to-copy lat/lng into a separate milestone.

**Mobile fullscreen map**:
Map chrome that expands the map from bottom-to-top on small viewports so the canvas
is the primary surface.
_Avoid_: desktop Keep-panels-open behavior on mobile; treating this as a Layers feature.

**Copyable coordinates**:
Lat/lng shown in the **Marker detail panel** (and equivalent detail chrome) that copy
to the clipboard on click/tap, with simple clear feedback (e.g. brief “Copied”).
_Avoid_: forcing a context menu or selecting raw text; silent copy with no feedback.

**API docs find (Cmd-K / Cmd-F)**:
Fix for table-of-contents and in-page search in **API documentation** — not a CLEAR
product global command palette.
_Avoid_: booking this as in-app Cmd-K search; conflating with Detection/Map filters.

**Saved view**:
A map state on map v2 that a user saved under a name so they can open it again. The user
can see their saved views and rename them. It keeps how the map looks (view, basemap,
layers, time, filters, map settings) and the selected place. It does not keep an open
detection or an open stack list. A rolling time range ("last 7 days") stays rolling: it
counts back from the moment the view is opened. A saved view is private: only the user
who saved it sees it. The user can rename or delete it, but not change the map state it
holds; to change that, they save a new view. The map counts as showing a saved view when
everything matches except a small camera move (under half a zoom level, and under about 50
pixels of pan); a bigger move is a new view the user can save.
_Avoid_: "bookmark" (reserved for saving a single **Detection**); "favourite"; "preset".

### Foresight

**Foresight**:
The anticipate-not-only-verify product area (weather/forecast, conflict probability,
notifications/tagging, and related). **Not ticketed as builds yet** — needs a spike/PRD
after **NRC locations**. Likely first build when spiked: **weather / forecast layer**
(map-aligned). Conflict probability and notifications are separate products under the
same umbrella until defined.
_Avoid_: minting a cluster of Foresight Expo tickets from notes alone; treating
notifications as the first Foresight ship by default.

### Map marker panels

**Keep panels open**:
A map Layers toggle in its own **Panels** section (between Boundaries & Markers and Base
map). When **off** (default), clicking a marker **replaces** the open marker detail panel.
When **on**, each marker click **adds** another panel so several can sit on the map at once
for side-by-side inspection. Changing the map **data view** (alert / event / signal /
crisis) **clears** all open panels — panels are not kept across views. Turning the toggle
**off** does not dismiss panels already open; it only restores replace-on-click for
subsequent clicks. Analysts close panels with ✕. Clicking a marker that already has a panel
**focuses** that panel (bring to front + pin pulse) instead of opening a duplicate. At most
**four** panels: opening a fifth closes the oldest (FIFO). **Desktop only** — on mobile the
control is hidden and marker clicks always use a single bottom sheet. Shipped on the **`/map`**
route only for this slice (dashboard map stays single-panel).
_Avoid_: "window persistence", "compare mode" (unless we later scope explicit cross-view
comparison), "pin" (reserved if we add per-panel pinning later), orphan panels that
outlive their data view; do not nest this control under Base map (cartography only);
stacking bottom sheets on mobile.

**Marker detail panel**:
The floating card that shows a map marker's summary and View details CTA. Draggable on
desktop; bottom sheet on mobile.
On the desktop Detection map, selecting a feed row or a pin opens a single compact
preview and keeps the feed open. Selecting an offscreen point from the feed or with the
preview's previous and next arrows briefly frames both locations, then centers the new point
at the original zoom. Selecting a visible point leaves the camera in place. The preview opens
in the bottom-right corner when there is room, or beside its pin on a narrower map. Selecting
another item keeps the card in place and connects it to the newly selected visible pin.
The address bar keeps the Detection view and filters. View details links to the record's full page.
_Avoid_: "popup", "window", "modal" (it is not modal — the map stays interactive).

**Signal tooltip** (map v2):
The small card that names a signal and its severity while the pointer rests on its point;
a tap opens it on touch screens. Read-only: no close button, no View details. Where points
overlap it shows the top one only. Not a **Marker detail panel**: on map v2 a click on a
signal selects it and the **Map panel** shows its **Signal detail**.
_Avoid_: "popup" (the old roadmap word); "disaster" for the signal it names. The Figma
label says "Disaster name"; the app labels the value "Signal", because it is the signal's title.

**Detection kind** (map v2):
Whether a **Detection** on the map is a **Signal**, an **Event** or an **Alert**. Each kind
gets its own layer, and the **Detection level** shows one of them at a time, or none (signals
will eventually be dropped). A click reports the kind of the layer it hit, and the **Map
selection** keeps it, so the **Map panel** knows what the id means.
_Avoid_: reading the kind from the layers shown (none may be, and the selection outlives them).

**Map selection** (map v2):
What a click on the map picked: a **Detection**, a stack of them (**Stacked signals**), or
nothing (a click on empty map), with its **Detection kind**. The map only reports the click and
draws what it is told is selected; the page that embeds the map decides what a selection
means, because the same map will sit in pages with no **Map panel**. On `/map-v2` the
selection lives in the URL, prefixed with its kind (`?detail=event:<id>`,
`?stack=signal:<lng>,<lat>`, both for a detection opened from a stack's list; a stack of
another kind than the detail is ignored) and replaces the history entry, so browser Back
leaves the page. It is the same on every screen width, even where no panel shows it yet.
Hiding its layer keeps it: the panel still shows it, and the map draws no ring. The map rings
the selected point, or the cluster that holds it at the current zoom, with a blink, in the
layer of its kind. Selecting never moves the camera; **Show on map**, next to the panel's back
link, centres the map on the selection at the current zoom.
_Avoid_: "active marker"; letting the map read or write the selection URL itself; `?signal=`
(one param per kind); an id without its kind.

**Stack list** (map v2):
The **Map panel** view of a selected stack, all of one **Detection kind**: how many signals,
events or alerts, when and where they were published (signals) or detected (events and
alerts; the period is the map's **Timeframe**, worded "in the last N days" ("in the last 24
hours" for one day) when it is rolling, and as dates when it is fixed), their severity mix, and the items most severe first. Clicking one opens its detail,
whose back link returns to the list.
_Avoid_: "Signal list" now that it lists events and alerts too; "alerts" for signal rows (the
Figma copy says alerts).

**Signal detail** (map v2):
The **Map panel** view of one selected **Signal**, with what the signal page offers: title,
severity, disaster type, place, dates, source and summary; then, folded, the other signals of
its events, the events it belongs to and its system data; then its discussion.
_Avoid_: calling the summary "AI generated" (it is the signal's own description); Impact or
Area context on a signal (they belong to events).

**Event detail** (map v2):
The **Map panel** view of one selected **Event**, or of an **Alert** (which reads as its
event, as alerts open the event page elsewhere). It offers what the event page does: title,
severity, disaster types, place, dates and counts; summary; Impact (people affected and
displaced); Area context (people in the area and IDP per capita, from the most local area
with figures); then, folded, its signals, its related events and its system data; then Take
an action, which is the event's discussion and Turn into alert (admins and team analysts, as
on the page; an alert shows that it already is one). Signals and related events link to their
own pages.
_Avoid_: new actions the event page does not have; a separate alert view.

### Country framing

**Country scope**:
The active team's allowed level-0 countries (location bindings). Not a user choice.
Empty = global monitoring. A team may be bound to one country, several countries, or
no countries at all.
_Avoid_: calling the user's choice "scope" (scope is the set, not the pick).

**Working country**:
The country currently framing Map, Overview, Detection, and Analysis, or unset.
One-country **Country scope** pins to that country. Multi-country scope: a pick is
one member of the set; **unset / All Countries** shows every assigned country and
a world camera (not a zoom on the alphabetically first binding). Unscoped = global
monitoring. Persisted per team in a cookie (`clear-working-country`); clearing the
picker deletes that team's entry. Changed only via the Country picker on Map /
Overview / Detection / Analysis — not by Full Map or detail Back.
_Avoid_: "focus country" for the choice (that is the map paint treatment); "selected
country" without qualifier (ambiguous).

**Operating country**:
A country where NRC runs a country office (`src/lib/data/nrc-operating-countries.ts`).
Public fact only: the list comes from NRC's internal country office fact sheet, but
nothing else from that sheet (staff, people reached, budgets, donors) may enter this
public repo. Pinned at the capital, not a surveyed office address (Sudan: Port Sudan).
_Avoid_: "office location" for the pin; mixing it up with **Country scope** (a team's
bindings).

**Inspected country** (Overview world map, flag `overview_world_map`):
An **Operating country** clicked on the Overview world map. With the flag on, the Overview
is that world map whatever the **Working country** (no Detection markers): the "NRC presence
map" design, with **Operating countries** filled orange and one NRC logo pin each, and a
zoom floor at the NRC footprint. Clicking a fill or pin zooms to the country, keeps it lit
while the other NRC countries fade (no dimming mask), shows its offices (Sudan's from the
annual report data, elsewhere the country office only) and the right panel. The map paints
it itself, not as the **Focus country**. The right panel shows: INFORM Risk, the country analysis (only when the country is in the team's
scope, the Analysis page's rule), HDX HAPI figures and ACAPS crisis severity, the same sections for
every country. Local to the page: it never changes the **Working country** or its cookie.
Back to world or Escape clears it.
_Avoid_: setting the **Working country** from a world-map click (a team may not even be
bound to that country).

**Map place** (map v2):
What the map v2 Map panel header frames: Global, one country, or one state (admin-1) in that
country. The header calls the state a "region". The countries to pick from are the team's
**Country scope**, or every country for an unscoped team. Global frames the world and filters
nothing.
It frames the camera and the boundaries, and the map shows only the detections in the place
(timeline counts included). It is local to the map and
kept in the map's URL, so a link shares it. Until the user picks one in the header, it follows
the **Working country**, including changes made in the nav. Picking the **Working country**
itself goes back to following it. Picking a place, including Global, never changes the **Working country** or its
cookie.
_Avoid_: calling it the **Working country** (that one frames the other pages too); "focus
country" (that is the paint).

**Focus country** (map paint):
The visual mask/tint treatment of the **Working country** (or, on the Overview world
map, the **Inspected country**) on the map canvas — dim
non-focus countries, highlight border, optional blue tint (Simple only). A map concept,
not a product-wide term.
_Avoid_: calling the working-country choice "focus country" (that name is for the paint).

### Map operational layers

**Operational**:
In map v2, a group inside **Contextual layers** for field-presence and movement-constraint
layers: **Access** (movement constraints), **NRC locations** and **Operational presence**
(organisations per district, OCHA 3W). On the old `/map` it was a section of the Layers panel
(not basemap cartography, not Detection data views) with **Access** and **NRC locations** as
siblings.
_Avoid_: treating **Operational** as synonymous with **Access**; putting **Roads** or
**Satellite** here.

**Access**:
The subgroup under **Operational** for hazards and constraints that affect movement.
Not a single catch-all “inaccessible road” toggle. Product subtypes include **Blockages**,
**Minefields**, **Checkpoints**, and **Terrain hazards** (IA / naming may refine nesting).
_Avoid_: “inaccessible road” as the group name; nesting **Access** under Base map;
confusing **Access** with the **Roads** overlay (supply-corridor emphasis).

**Blockages**:
The first **Access** subtype to wire with live data — physical / conflict-related
interruptions to movement (e.g. damaged or not-passable road/bridge segments). Sourced
from **LogIE** partner-validated status on OSM-derived geometry (Expo **#277** after the
**LogIE spike** and the **LogIE ingest** ticket). Spike proposal for **Blockages** v1: **roads + bridges** (SDN inventory); crossings /
aerodromes as follow-on; port/PAC defer for SDN.
_Avoid_: painting Dataminr/ACLED candidates as **Blockages** until confirmed and
geometried; using **Blockages** as the name for the whole **Access** group.

**LogIE ingest**:
Dedicated Expo ticket for clear-api to pull/persist LogIE GeoJSON so CLEAR can serve
**Blockages** (and later Access subtypes) without the BFF owning domain data. Sequenced
**after** the **LogIE spike**, **before** Expo **#277**. Opened **after the spike lands**,
from a ticket draft embedded in spike docs (counts, status domains, proposed persist shape)
— not as an empty placeholder beforehand.
_Avoid_: folding this into #277; treating the spike script as production persistence;
opening a hollow ingest ticket before spike findings exist.

**LogIE**:
WFP Logistics Cluster logistics-information system (public ArcGIS Feature Services).
Canonical **source of truth** for Access-constraint status in CLEAR’s next wedge:
geometry joins OSM via `osmid`; status is partner-reported and IMO-validated. Ewan’s
`logie.py` library pulls roads/bridges/ports/aerodromes/crossings plus PAC reports as
GeoJSON (see gist linked from Expo **#280** / feature **Operational Layers IA**).
Spike script is a **TypeScript port** of Ewan’s `logie.py` (same ArcGIS endpoints, domains,
blocked codes, shaping) so the CLEAR stack stays TS/bun-based. Shaped GeoJSON **passes
through `fclass`** (and related class fields when present) so findings can inventory class
coverage without Overpass.
_Avoid_: inventing mock Sudan geometries as production Access; treating OSM Overpass
surface tags as required for v1 or for the **LogIE spike** (LogIE `fclass` is the preferred
class proxy when surface is sparse; Overpass is optional follow-up if findings show `fclass`
thin); shaping features without `fclass` when the source layer has it; adding a Python
runtime to clear-mvp for the spike; treating icon download as #280 acceptance.

**LogIE spike**:
Timeboxed validation of Ewan’s LogIE pull for Sudan **before** shipping live
**Blockages** on `/map` (Expo **#277**). Spike pull = full `access_issues(iso3="SDN")`
— all five LogIE layers (road, bridge, port, aerodrome, crossing) plus PAC reports —
to inventory coverage and status domains for every **Access** subtype candidate.
**Deliverable** (in **clear-mvp**): **TypeScript** port of Ewan’s `logie.py` **core**
(`pull_layer`, `pull_pac`, `access_issues`, `status_domains`, `save` + CLI; bun/tsx;
**`fclass` pass-through**), regenerate path, Sudan snapshot/report artifacts, plus
**`docs/logie-spike-sudan.md`** (findings, `fclass`, LogIE→Access mapping) and
**`docs/clear-api-logie-ingest.md`** (ingest contract + Expo ticket draft; script README =
run commands only) — **not** production map paint and **not** clear-api persistence. Pull
is **LogIE-only** (no OSM Overpass for #280 done). **Out of spike done, on the follow-up
list**: LogIE sprite/`download_icons` (symbology for later paint). **Artifacts** write to
**`scripts/logie/out/`** (gitignored by default): blocked-only GeoJSON (default
`access_issues`) **and** a domain/counts report (`status_domains` + open-vs-blocked
ratios); full `only_blocked=False` pull optional if size is sane; tiny samples may be
committed only if the full pull is too large. Runtime CLEAR still owns no domain data;
snapshots are spike evidence only.
**LogIE ingest** opens after the spike, then **#277**; #277 does not absorb API work.
Expo **#280** is **retargeted to this spike** in CONTEXT / plan (acceptance = script +
artifacts + findings + ingest ticket draft); nested Access IA stubs/comps move to a later
ticket if still needed. Expo #280 title/acceptance text is rewritten **after the spike
lands**; CONTEXT is interim SoT during impl.
_Avoid_: shipping Coming-soon IA comps as if they unblock data; treating the spike as map
paint or clear-api persistence; requiring Overpass, Python, or icon download for spike
done; putting the spike script in clear-api before **LogIE ingest**; folding ingest into
#277; limiting the spike pull to roads-only; rewriting Expo #280 before findings exist;
shipping only blocked GeoJSON with no domain/counts report; burying the ingest gap only
inside `docs/logie-spike-sudan.md` without `docs/clear-api-logie-ingest.md`; committing
full SDN GeoJSON dumps into the app tree by default.

### Map contextual layers

**Contextual layer**:
A map v2 layer of background data about a place from an outside source (IPC, MPI, DTM, 3W;
later OSM facilities, hazards, population), as opposed to Detection data. Listed in the
**Contextual layers** section of the Map panel and drawn under the detection layer.
_Avoid_: "data layer", "overlay", "choropleth" as the product name.

**Facilities**:
In map v2, a group inside **Contextual layers** for points that mark a place where a service
is given: **Health facilities** and **Education facilities** first, airports and financial
services later. Each facility layer can be on together with the others and with an
**Area figure**.
_Avoid_: putting facilities under **Operational** (that group is field presence and movement
constraints); "POIs" or "amenities" as the product name.

**Area figure**:
A **Contextual layer** that colours each admin unit by one value for one period. Any number of
**Area figures** can be on at once; the one higher in the legend covers the ones below it.
Every **Area figure** is drawn under **Roads**, so the road network stays readable on top, and always above the basemap land and water, whatever order the style keeps its folders in.
A hover or tap on a unit shows one tooltip with the unit's value in every shown **Area
figure**, in legend order. A click on a unit never changes the
place and never opens or closes a panel.
_Avoid_: calling the value an "indicator" or a "score".

**No data**:
An admin unit with no current value for the active **Area figure**. It is never shown as zero.
**Zero** is a reported value of 0.
_Avoid_: grey for zero, white for no data.

**Round**:
One numbered IOM DTM data-collection pass over a country, named by its round number and its
reporting date together: IOM reuses round numbers, so round 3 of 2017 and round 3 of 2026 are
two different **Rounds**. The displacement **Area figure**
shows each unit at its own latest **Round** with a value, so neighbouring units can come from
different **Rounds**. A unit's tooltip names its **Round** when it differs from the one most
units show.
_Avoid_: "survey" or "wave" for a **Round**.

### Situation Analysis

**Situation Analysis**:
The country-level snapshot of current humanitarian conditions for one **Analysis
window** — summary, **Key figures**, sectors, sources. Pre-computed; the app reads
it and does not generate it on request.
_Avoid_: treating it as a live query; calling the yearly window the default voice
when a monthly window exists.

**Analysis window**:
The time span a **Situation Analysis** covers. Two kinds: **monthly** and **yearly**.
The monthly window is the voice of the page (current state). The yearly window is
the year-in-review sibling, used to fill a **Key figure** the monthly window did
not resolve — never to replace the monthly narrative, sectors, or sources. The
yearly we borrow from is the same calendar year as the monthly window we kept;
if that yearly also lacks the figure, the tile is omitted — we do not reach
into another year. Last month is only a snapshot fallback when the current-month
row is absent — not a donor for individual figures.
_Avoid_: "bucket" in product language; switching the whole snapshot because one
figure is thin.

**Key figure**:
A quantitative tile on **Situation Analysis** (displaced, in need, affected,
funding, returnees). Sourced from a pipeline **datapoint** on the chosen
**Analysis window**. A figure borrowed from the yearly window carries a
**period qualifier** on that tile only, worded as “{year} yearly” (the donor
window’s calendar year). Monthly tiles stay unlabeled. If the page *is* the
yearly snapshot (no monthly row), nothing was borrowed — no per-tile qualifier.
**INFORM Severity** is also shown as a tile but is a different source — it is
not a datapoint and is never filled from the yearly window.
_Avoid_: "KPI" for the pipeline field (overloaded across Dashboard, Detection,
and Analysis); calling INFORM a datapoint; silent mix of monthly and yearly
numbers; labeling every tile.

**Datapoint**:
The pipeline's numeric field behind a **Key figure**. A datapoint is **missing**
only when there is no point estimate after the usual resolution (including the
displaced stock / total path). Zero is a figure. Low confidence is still a
figure. An unresolved datapoint is simply absent — not a dash, not a yearly
overwrite of a number the monthly window already stood behind.
_Avoid_: rendering a placeholder dash for a missing datapoint; treating
confidence as absence; sending **INFORM Severity** to the yearly window.

### What's new

**Cycle update**:
The note that tells signed-in users what changed in CLEAR during one development Cycle: a
short intro and a list of shipped items, each saying what it means for the reader. One per
Cycle, written by the team in the CMS, not generated from tickets.
_Avoid_: "changelog" (the engineering list of tickets), "release notes" (a release is a
deploy, and one Cycle spans many), "newsletter" (the public issue on the website).

**What's new page**:
The `/whats-new` page that lists **Cycle updates**, newest first. Only signed-in users see it.
_Avoid_: "updates page" (ambiguous with data updates).

## Relationships

- A **Thread** contains many question/**Answer** turns
- An **Answer** has zero or more **Source documents**
- The **CLEAR Agent** turns a follow-up into a complete, standalone question before consulting **NRC Find**
- The **CLEAR Agent** is offered only to approved users (not pending), and never sees more
  than the user could see in the app
- **Agent navigation** never changes data and never takes the user somewhere they could not go themselves
- A **Thread** can be opened in the **Agent page** or the **Agent drawer** and continued in either;
  **Agent navigation** from the **Agent page** carries the **Thread** into the **Agent drawer**
- One or more **Signals** compose an **Event**
- An **Event** may be raised into one or more **Alerts** (non-empty `event.alerts` =
  flagged as an alert)
- A **Location challenge** carries a **Location correction** (proposed point; challenges
  filed before 2026-10-29 may have none); it stays in **consideration** until the team's
  admin accepts it, places a different point, or declines it
- **Dual location display** applies only when a **Location correction** point exists
- clear-api persists challenges; improving precision from accepted corrections (aliases,
  ingest fixes) is later
- **Welcome** precedes the **Product Tour**; both must complete before onboarding is done
- The **Product Tour** (this cycle) is four stops: Alerts → Events → Map Layers → Map
  canvas (Finish); it does not visit Insights, Map filters, or Signals-as-a-stop
- With **Keep panels open** off, the map shows at most one **Marker detail panel**; with it
  on, the map may show up to four (same data view only — view change clears panels). The
  **Keep panels open** control lives in the Layers **Panels** section. After the
  **Product Tour** merges, a **Spaghetti connector** visually joins each open panel to
  its marker.
- **Copyable coordinates** live on the **Marker detail panel** (click/tap to copy)
- **Topography** enables **terrain mesh** + hillshade; **Point altitude** samples that
  same DEM (cursor HUD + Marker detail) and is not an **Access** / **Terrain hazards**
  signal
- **Access** / **Blockages** constraint status comes from **LogIE**; road geometry joins
  OSM via `osmid`. **NRC locations** are not a **LogIE** layer.
- Sequence for this Access wedge: Expo **#280** (**LogIE spike**, retargeted) → **LogIE
  ingest** (clear-api GeoJSON persist) → Expo **#277** (**Blockages** wire-up). Access IA
  comps are a later ticket if still needed after spike findings.
- **Country scope** contains zero or more level-0 countries; **Working country** is
  one of them, or unset (all assigned countries / world camera) on a multi-country
  team, or null when unscoped. Full Map / Back from a detail page is a visit — it
  must not write **Working country**. **Focus country** (map paint) visually highlights
  the **Working country** on the map canvas when one is set.
- A **Situation Analysis** belongs to one **Analysis window** (monthly or yearly)
  for one country. The page prefers the monthly window. A **Key figure** missing
  on that monthly window is filled from the yearly window of the same country
  and year; summary, sectors, and sources stay monthly. The same fill applies
  to every read, including an `asOf` / “What changed” prior. **INFORM Severity**
  is not filled this way.

## Example dialogue

> **Dev:** "If the user asks a follow-up like 'and in Lebanon?', does **NRC Find** get the
> earlier turns?"
> **Domain expert:** "No — **NRC Find** is still stateless. The **CLEAR Agent** has the whole
> **Thread**, so it rewrites the follow-up into a complete question before it consults NRC Find."

> **Dev:** "Quick Navigation works but content flashes when it loads — keep a fade-in?"
> **Domain expert:** "No. Instant swap: skeletons → content. Chrome never blinks; no
> fade-from-transparent."

> **Dev:** "Should clicking another marker always replace the open **Marker detail panel**?"
> **Domain expert:** "Only when **Keep panels open** is off. When it's on, new clicks add
> panels so analysts can compare several markers on the map."

> **Dev:** "User opens an Event panel, switches data view to Signal — keep the Event panel?"
> **Domain expert:** "No. Data view change clears all **Marker detail panels**. Compare within
> one view for now."

> **Dev:** "They turn **Keep panels open** off with three panels still on screen — close them?"
> **Domain expert:** "No. Leave them; only the next click goes back to replace behavior.
> Close is always ✕ (or a data-view change)."

> **Dev:** "Same marker clicked twice with **Keep panels open** on — second card?"
> **Domain expert:** "No. Focus the existing **Marker detail panel** and pulse its pin."

> **Dev:** "How many panels before we stop?"
> **Domain expert:** "Four. A fifth opens by dropping the oldest (FIFO)."

> **Dev:** "Put **Keep panels open** under Base map with roads/satellite?"
> **Domain expert:** "No. Own **Panels** section — Base map stays cartography only."

> **Dev:** "Four bottom sheets on a phone?"
> **Domain expert:** "No. **Keep panels open** is desktop-only; mobile stays one sheet."

> **Dev:** "Dashboard map too?"
> **Domain expert:** "Not this slice — **`/map` only**."

> **Dev:** "Should the **Product Tour** walk Signal → Event → Alert like the pipeline?"
> **Domain expert:** "No. Tour order is urgency: **Alert** first (act on this), then
> **Event** (what happened — built from **Signals**). Don't spotlight Signals alone yet."

> **Dev:** "Four map stops after Detection — filters, layers, legend, canvas?"
> **Domain expert:** "No. After Events: **Layers**, then **canvas** Finish. Filters and
> the rest wait."

> **Dev:** "On the Layers stop, mention NRC locations and IDP as coming soon?"
> **Domain expert:** "No. Teach what's live. Don't pitch Coming-soon rows in the tour."

> **Dev:** "User cleared site data — force Welcome + Tour again?"
> **Domain expert:** "No. Only fresh invites are forced. Veterans use Profile replay if
> they want the tour."

> **Dev:** "Finish the tour — send them to Dashboard?"
> **Domain expert:** "No. Stay on **Map** (Finish and Skip)."

> **Dev:** "For bad Dataminr pins, show the top 3 gazetteer matches and force a pick?"
> **Domain expert:** "No. Let the analyst **challenge** the pin and submit a **Location
> correction** for **consideration**. Don't enforce system candidates."

> **Dev:** "Can they challenge an Event pin on the map?"
> **Domain expert:** "Not in v1. **Location challenge** attaches to the **Signal**.
> Event/Alert can show that a child Signal is challenged."

> **Dev:** "While a correction is pending, keep only the source pin with a badge?"
> **Domain expert:** "No. **Dual location display** — source and proposed pins both
> visible while the correction is queued."

> **Dev:** "Who accepts or declines a Location correction: a new Location admin?"
> **Domain expert:** "No new role. The admin of the team it was filed for decides it in
> the **Inbox**, or a platform admin; never the analyst who filed it."

> **Dev:** "Does the FE Location challenge PR mean challenges persist?"
> **Domain expert:** "No. clear-mvp can paint challenged / dual pins locally. **Durable
> memory needs clear-api** per
> [docs/clear-api-location-challenge.md](docs/clear-api-location-challenge.md)."

> **Dev:** "Must every challenge include a moved pin and a corrected name?"
> **Domain expert:** "A moved pin, yes (since 2026-10-29): it is a location *change*, so
> the form asks where the Signal should be. Name and note stay optional."

> **Dev:** "Challenge only from the map panel?"
> **Domain expert:** "No. Same action on **Signal detail** (its ⋯ menu) and the Signal
> **Marker detail panel**."

> **Dev:** "Add signal approval status alongside location challenge next week?"
> **Domain expert:** "No. Defer. Don't overlap **Alert** status or **Consideration**."

> **Dev:** "Ship NRC, IDP, and Blockages right after Location trust?"
> **Domain expert:** "No. Fix the **Basemap triad** (Simple / Topography / Satellite),
> then wire **NRC locations**. IDP and Blockages wait."

> **Dev:** "Topography = stronger hillshade, or real 3D heightmap? Cesium?"
> **Domain expert:** "**Hybrid Topography**: hillshade + **terrain mesh** (`setTerrain`,
> not Cesium). Pitch opt-in; **Point altitude** on HUD + marker panel. No DEM
> **Terrain hazards** yet. Satellite quality is a separate follow-on."

> **Dev:** "Open Expo tickets for weather, conflict probability, and notifications now?"
> **Domain expert:** "No. One **Foresight** spike after NRC. Bias the spike to weather /
> forecast layer; don't pre-build the rest from notes."

> **Dev:** "Cmd-K / Cmd-F — ship a product command palette?"
> **Domain expert:** "No. That's **API docs find** (TOC/search). Separate from CLEAR UI."

> **Dev:** "Lat/lng in the marker panel — select text to copy?"
> **Domain expert:** "No. Click/tap **Copyable coordinates** with clear Copied feedback."

> **Dev:** "Ship Spaghetti before the onboarding tour merge?"
> **Domain expert:** "No. **Product Tour** #127 first, then **Spaghetti**."

> **Dev:** "Separate ticket for click-to-copy lat/lng?"
> **Domain expert:** "No. Same PR as **Spaghetti connector**."

> **Dev:** "Ticket 'views WS' from the notes?"
> **Domain expert:** "No. Drop for board hygiene unless someone can define it."

> **Dev:** "Roads and Satellite as peer checkboxes under Base map?"
> **Domain expert:** "No. **Satellite** is a basemap (Streets ↔ Satellite). **Roads** is an
> overlay that works on either basemap. Separate sections."

> **Dev:** "Ship Blockages / IDP / NRC locations toggles now?"
> **Domain expert:** "Stub them disabled with Coming soon — don't fake live layers.
> **IDP Density** sits under **Population**; **Blockages** / **NRC locations** under
> **Operational**. Wire performant aggregations in a later slice."

> **Dev:** "Ewan can pull LogIE closed roads as GeoJSON — ship nested Access IA stubs (#280)
> first, or validate LogIE?"
> **Domain expert:** "**LogIE spike** first (source of truth), then ingest, then **#277**
> live **Blockages**. Retarget **#280** to the spike; defer IA comps to a later ticket.
> No mock Sudan geometries as production Access."

> **Dev:** "Spike = offline report only, or script in repo, or clear-api ingest?"
> **Domain expert:** "Script + regenerate + findings docs in clear-mvp. Don’t pretend
> clear-api already persists GeoJSON — ticket that ingest gap clearly so #277 isn’t blocked
> by a silent missing backend path."

> **Dev:** "Fold ingest into #277, or a separate ticket?"
> **Domain expert:** "Separate ingest ticket **before** #277. #277 paints Blockages from
> persisted data; it does not own the clear-api persist path."

> **Dev:** "Open the ingest ticket now as a stub?"
> **Domain expert:** "No. Spike docs include a ready ticket draft; open Expo **LogIE ingest**
> only after findings (domains, shape) exist."

> **Dev:** "Are ports and PAC Blockages for #277?"
> **Domain expert:** "Don’t lock it now. Spike proposes the mapping from real SDN data;
> working hypothesis is roads + bridges first."

> **Dev:** "Spike script in clear-api or clear-mvp?"
> **Domain expert:** "clear-mvp (`scripts/logie/` + docs + snapshot), as a **TypeScript**
> port of Ewan’s gist — keep the stack TS-based. clear-api waits for **LogIE ingest**.
> Snapshot is not runtime domain ownership."

> **Dev:** "Python venv next to Next, or rewrite in TS?"
> **Domain expert:** "TS port. Don’t add a Python runtime to clear-mvp for the spike."

> **Dev:** "Port icons and Overpass too?"
> **Domain expert:** "Core pull/domains/save only for #280 done. Keep `download_icons` on
> the todo list for later symbology; Overpass stays out."

> **Dev:** "One findings doc, or split ingest contract?"
> **Domain expert:** "Split: `docs/logie-spike-sudan.md` for inventory/mapping;
> `docs/clear-api-logie-ingest.md` for the persist gap + ticket draft."

> **Dev:** "Where do the GeoJSON dumps go?"
> **Domain expert:** "`scripts/logie/out/`, gitignored. Findings hold the narrative counts;
> commit a tiny sample only if the full pull is huge."

> **Dev:** "ADR for LogIE as Access SoT now?"
> **Domain expert:** "After spike findings. CONTEXT + spike/ingest docs carry us until
> domains and Blockages mapping are concrete."

> **Dev:** "#280 still means Access IA comps while we spike?"
> **Domain expert:** "In plan/CONTEXT, **#280** is the spike. Rewrite Expo title/acceptance
> after the spike lands. IA comps become a later ticket if findings still need them."

> **Dev:** "Must the spike join Overpass surface tags?"
> **Domain expert:** "No. LogIE-only for #280. Report `fclass` coverage; Overpass only if
> findings show we need it later."

> **Dev:** "Branch is stale vs origin/dev — spike on tip anyway?"
> **Domain expert:** "No. Rebase onto `origin/dev` first, then implement the spike."

> **Dev:** "Update Expo #280 text before we build?"
> **Domain expert:** "No. CONTEXT is SoT during impl; rewrite Expo after the spike lands
> (same cadence as opening **LogIE ingest**)."

> **Dev:** "Snapshot only blocked features, or the whole network?"
> **Domain expert:** "Both kinds of artifact: blocked GeoJSON plus a domain/counts report
> (open-vs-blocked). Full GeoJSON only if size is sane."

> **Dev:** "Ewan’s shape drops `fclass` — inventory it how?"
> **Domain expert:** "Pass `fclass` through in the TS port. Don’t need Overpass for the
> class proxy."

> **Dev:** "Four ways back to the map from a detail page — keep View on Crisis Map?"
> **Domain expert:** "No. Drop the header **View on Crisis Map**. **Back** (when
> `from=map`) and **Full Map** deep-link to the marker. Sidebar **Map** tab stays the
> default overview. See issue #108."

## Flagged ambiguities

- Next-cycle priority stack (notes grill) — resolved: (1) reshape/merge **Product Tour**
  #127; (2) **Spaghetti connector** + **Copyable coordinates** (one PR); (3) **Mobile
  fullscreen map**; then **Location trust** v1; **Basemap triad**; **NRC locations**;
  **Foresight** spike. **API docs find** parallel anytime. Every ticket assumes manual
  QA / review before done.
- Spaghetti vs tour — resolved: **#127 first**, then **Spaghetti** (not parallel, not
  Spaghetti-first).
- **Copyable coordinates** — resolved: ship in the **same PR as Spaghetti** (Marker
  detail panel).
- Map foundation order — resolved: **Basemap triad** first, then **NRC locations**;
  not all Coming-soon ops in one ship.
- **Foresight** — resolved for board hygiene: bucket + spike after NRC; likely first
  build = weather/forecast layer. Conflict probability / notifications not first-class
  tickets until spiked.
- Leftover notes — resolved in part: Cmd-K/F = **API docs find**, not app palette;
  **Copyable coordinates** ships with Spaghetti; “views WS” dropped for board purposes;
  map drawing / Insights multi-select / Agent point deep-link remain icebox unless
  reopened. Priority stack frozen for Expo reshape.
- Location trust first wedge — resolved (see [ADR-0003](docs/adr/0003-location-trust-challenge-without-candidates.md)): **Location challenge** + submit **Location
  correction** for **consideration**. Explicitly **not** system-enforced candidate
  locations / top‑3 picker. Alias engine, gazetteer admin, Dataminr ingest fix are
  later or parallel — not this wedge’s UX. clear-api persistence contract:
  [docs/clear-api-location-challenge.md](docs/clear-api-location-challenge.md).
- Location trust delivery split — resolved: **clear-mvp UI can ship** with soft-fail /
  local visual fallback; **persistence is missing until clear-api** implements the
  contract. Do not claim the system “remembers” challenges from FE alone.
- Location challenge target — resolved: **Signals only** for v1; parents may surface
  “child location challenged” but do not own the correction.
- Pending correction on the map — resolved: **Dual location display** (source +
  proposed) only when a correction point is queued; bare challenge = source pin +
  challenged state. Accept/reject UI is not in v1.
- Consideration reviewer — resolved for sequencing: **v1 and near roadmap = queue
  only**; eventual reviewer = **Location admin**. **Not** scheduled next; not
  peer-accept or platform-admin-only as the interim model.
- Challenge vs correction payload — resolved: challenge **without** correction allowed;
  when a correction is submitted, **point required**, name/note optional. No mandatory
  evidence; no forced gazetteer candidates.
- Location challenge entry — resolved: **Signal detail + Signal Marker detail panel**
  (same action).
- “Approval state for new signals” — deferred: do **not** invent a signal-approval
  state machine in the Location-trust wedge; revisit only if it can be defined without
  overlapping **Alert** lifecycle or **Consideration**.
- **Product Tour** shape for merge — resolved: Detection literacy + Map finish (not
  map-only, not 8-stop Detection → Insights → Map).
- Signal / Event / Alert teaching order — resolved: urgency **Alert → Event**; Signal
  only in Event copy this merge.
- **Product Tour** stop list — resolved: Alerts → Events → Map Layers → Map canvas
  (Finish). Map filters / Insights / Signals stops deferred.
- Map Layers tour copy — resolved: **honest current surface** only; no Coming-soon /
  north-star teases (NRC, IDP, Blockages, future topo).
- Who is forced through Welcome + **Product Tour** — resolved: **fresh invites only**;
  existing users opt in via Profile replay; Finish/Skip lands on **Map**.
- Merge blocker for this slice — resolved: reshape and stabilize **PR #127** only;
  Expo #32 (server timestamps) and #40 (retire legacy onboarding) stay follow-ups;
  Location trust / map layers / Foresight do not block the tour merge.
- "alert" vs raw feed — resolved: **Alert** is the attention lifecycle object; raw
  observations are **Signals**.
- "conversation" was used to mean both the visible **Thread** and remembered backend
  history — resolved: the stored record is a **Conversation** (in clear-api); the **Thread** is
  its on-screen view. Whether the Agent *answers from* earlier turns depends on the **Agent**.
- Quick Navigation post-load flash — resolved: instant skeleton→content swap; no resolve
  fade-in.
- "window persistence" / "compare mode" — resolved: the Layers control is **Keep panels
  open** (toggle A); naming of deeper compare features left open.
- Cross–data-view panels — resolved for this slice: **clear all panels** when the data
  view changes (no orphan Event panels on the Signal map). True event-vs-signal compare
  needs a later multi-view markers decision.
- Panel count — resolved: soft max **4**, FIFO eviction.
- Layers placement — resolved: own **Panels** section; not under Base map.
- Mobile — resolved: **Keep panels open** desktop-only; single bottom sheet on mobile.
- Surface — resolved: **`/map` only** for this slice.
- Basemap vs overlay — resolved: exclusive **Basemap triad** **Simple | Topography |
  Satellite**; **Roads** under Overlays (works on the non-imagery path; satellite-streets
  when roads + satellite). Legacy “Streets ↔ Satellite” wording means Simple vs Satellite
  within the triad.
- **Topography** meaning — resolved: **Hybrid** (readable top-down + optional 3D mesh via
  Mapbox `setTerrain` on existing DEM). Not hillshade-only forever; not Cesium; not
  pitch-required-only. Location trust may stay parallel — triad/heightmap work need not
  wait on #314. See [ADR-0004](docs/adr/0004-topography-uses-mapbox-setterrain-not-cesium.md).
- **Terrain mesh** camera — resolved: mesh on while Topography is selected; **pitch
  opt-in** (no auto-pitch, no dedicated 3D toggle in v1). Tilt gestures on all
  basemaps; Leave Topography → clear mesh, preserve pitch. Hint stays Topography-only.
- **Terrain mesh** scope — resolved: **Topography only**; Simple and Satellite remain
  flat in this wedge.
- Topography paint stack — resolved: **mesh + hillshade** together (hillshade carries
  Country-band top-down readability; mesh enables opt-in tilt). Not mesh-only at pitch 0.
- Altitude → access scope for this wedge — resolved: **Visual Topography + Point
  altitude** (elevation readout). No DEM-derived **Terrain hazards** / passability in
  this wedge; that stays a later Access subtype.
- **Point altitude** surfaces — resolved: **cursor HUD + Marker detail panel** (both)
  while Topography is active.
- Tilt discoverability — resolved: **one-time dismissible hint** on first Topography
  select (not silent gestures-only, not persistent 3D chrome).
- This wedge vs Satellite — resolved: ship **Topography + Point altitude** only;
  Satellite source/color (#137 Part B / #283→#284) stays a separate follow-on.
- Point altitude precision framing — resolved: **soft qualifier** (“approx.” / DEM);
  not silent raw metres; not a full uncertainty-band UI.
- Terrain visual exaggeration — resolved: **Country-band boost** (stronger z5–8, relax
  toward Site); no user slider in this wedge. Point altitude stays unexaggerated metres.
- Operational / population stubs — resolved for this slice: **IDP Density** under
  **Population**; **Blockages** / **NRC locations** under **Operational**; live
  aggregations later.
- Access next wedge after Ewan’s LogIE note — resolved: rebase onto `origin/dev`, then
  Expo **#280** (**LogIE spike**, TS port), then **LogIE ingest**, then **#277**
  **Blockages**. Original #280 IA comps deferred to a later ticket. Mock Access GeoJSON is
  not production.
- **LogIE spike** pull scope — resolved: full `access_issues(iso3="SDN")` (five layers +
  PAC), not roads-only; #277 still ships **Blockages** first from that inventory.
- **LogIE spike** deliverable — resolved: **TypeScript** port of `logie.py` + snapshot/
  regenerate + `docs/` findings **in clear-mvp** (e.g. `scripts/logie/`); **do not** build
  clear-api persistence in the spike; snapshot is evidence only (BFF still owns no runtime
  domain data); no Python runtime for the spike.
- clear-api GeoJSON ingest gap — resolved: **new Expo ticket before #277** (dedicated
  LogIE → clear-api persist); #277 stays Blockages wire-up and depends on ingest.
- When to open **LogIE ingest** — resolved: **after spike lands**, from a draft in spike
  docs; not a hollow placeholder now.
- LogIE feature types → **Blockages** (v1) — spike proposal: **roads + bridges** first
  (SDN: 28+3 blocked); crossings/aerodromes follow-on; port/PAC empty or defer for SDN.
- Spike script home — resolved: **clear-mvp** (`scripts/logie/` + docs + snapshot),
  **TypeScript** (port of Ewan’s gist; keep stack TS-based).
- Expo **#280** — resolved: **retargeted to LogIE spike** (Expo title/body rewritten after
  findings). IA stubs/comps become a later ticket if still needed.
- **ADR-0003** — accepted: LogIE is Access-constraint SoT; ingest before #277.
- Spike enrichment — resolved: **LogIE-only**; document `fclass`; Overpass optional later
  if `fclass` is thin.
- Branch before spike impl — resolved: **rebase** `clear-280-…` onto `origin/dev` first.
- Expo #280 board text — resolved: rewrite **after spike lands** (CONTEXT interim SoT).
- Spike pull shape — resolved: **blocked GeoJSON + domain/counts report**; full
  `only_blocked=False` pull optional if size OK; commit vs gitignore when size known.
- Spike `fclass` — resolved: **pass through in TS-shaped GeoJSON** (don’t rely on Overpass).
- Spike runtime — resolved: **TypeScript port** of Ewan’s gist (no Python in clear-mvp).
- Spike port surface — resolved: **core pull/domains/save + CLI**; `download_icons` on
  follow-up todo (not #280 done); Overpass still out.
- Spike docs — resolved: **`docs/logie-spike-sudan.md`** + **`docs/clear-api-logie-ingest.md`**.
- Spike artifact path — resolved: **`scripts/logie/out/`** (gitignored; optional tiny
  samples in git if full pull is huge).
- Blockages freshness UX — resolved: show exact `status_as_of` + relative age; at
  **≥ 15 days** demote + warn (**do not hide**). Ingest must persist freshness + source
  fields and `pulled_at`.
- Displacement camp locations / real-time satellite — **open research** on branch
  `research/displacement-camps-satellite` (not part of #280 done). May later double-check
  LogIE road constraints against imagery; feasibility unknown.
- Follow-ups (not #280 done): LogIE sprite/`download_icons`; Overpass if `fclass` thin;
  Access IA comps ticket if still needed after findings.
- Detail→map returns — resolved: remove header **View on Crisis Map**; focused
  **Back** / **Full Map** vs default **Map** tab (#108).
- Situation Analysis fallback unit — resolved: **per-figure fill**. Keep the
  monthly **Situation Analysis** for narrative, sectors, and sources. Borrow a
  yearly **Key figure** only when that datapoint is unresolved on the monthly
  window. Not a whole-snapshot switch. **INFORM Severity** is out of the fill.
- Situation Analysis “missing” Key figure — resolved: **no point estimate**
  after existing resolution. Zero stays. Displaced stock/total is tried before
  yearly. Low confidence does not trigger fill. INFORM never fills from yearly.
- Situation Analysis borrowed-figure disclosure — resolved: **period qualifier
  on the borrowed tile only**. Monthly tiles and the evidence-base footer stay
  unlabeled / monthly. Not a silent mix; not a period on every tile.
- Situation Analysis yearly fill year — resolved: **same calendar year as the
  monthly Analysis window we kept**. If that yearly also lacks the figure,
  omit. Do not borrow from another year.
- Situation Analysis fill on historical reads — resolved: **same rule on every
  `get`**, including `asOf`. Fill both the tiles and the raw figures the diff
  uses. Each read picks the year from its own monthly window. No second “diff
  only monthly-native figures” path in this slice.
- Situation Analysis figure donor — resolved: **yearly only**. Last month stays
  a snapshot fallback when the current-month row is absent. Do not pick figures
  from last month once a monthly window is the page.
- Situation Analysis period qualifier copy — resolved: **“{year} yearly”** on
  borrowed tiles only (year = donor window). No qualifier when the whole page
  is already the yearly snapshot.

## Theming language

**Theme token** (adaptive token):
A `--color-*` CSS variable defined in [globals.css](src/styles/globals.css) and **redefined**
under `[data-mantine-color-scheme="dark"]`. Any consumer adapts to light/dark automatically.
The tokens are the source of truth for color.
_Avoid_: "CSS variable" generically (config vars exist too) — say "theme token" for color.

**Neutral chrome**:
Structural, non-meaning color — text, borders, backgrounds, surfaces, labels. MUST come from a
**theme token**. A hardcoded chrome hex is the dark-mode bug (black label on a dark card).
_Avoid_: "background colour" used loosely — distinguish chrome from **semantic color**.

**Semantic color**:
A color that *encodes meaning* — critical, warning, success, info, ai, and the accent/brand
orange. Comes from a semantic token (`--color-critical`, `--color-accent`, …) that is itself
dark-tuned, so the **meaning** is constant across themes while the **hex** may differ
(`#DC2626` light → `#F87171` dark).
_Avoid_: treating semantic color as "wrong in dark mode" — red still means critical on both.

**Fixed color**:
A literal hex intentionally identical in both themes AND with no semantic token (region codes,
chart series). Allowed, but lives in one named palette module — never scattered as inline
literals.
_Avoid_: adding a new fixed color inline; it belongs in the palette.

**Color-scheme bridge** (`useIsDark`):
The [hook](src/hooks/use-is-dark.ts) that exposes the active scheme to imperative/canvas
contexts (Mapbox, WebGL, Chart.js) that CSS variables can't reach. The **only** sanctioned
place to branch on theme in JavaScript.
_Avoid_: reading `data-mantine-color-scheme` ad hoc — go through the bridge.

**Pre-login page**:
Any route reachable without a session — accept-invite, login, signup, forgot/reset password,
verify-email. Has **no color-scheme toggle**, so it must render correctly in whatever scheme
the OS resolves under `defaultColorScheme="auto"` (see
[ADR-0002](docs/adr/0002-colors-come-from-theme-tokens.md)).
_Avoid_: "auth page" alone — the defining trait is *no toggle available*, not authentication.

### Color rules

- **Neutral chrome** → theme token. **Semantic color** → semantic token. **Fixed color** →
  palette module. **Canvas color** → branch via the color-scheme bridge.
- A hex literal in a `style` / `styles` / `c` / `bg` / `color` prop is a defect unless it is in
  the palette module or a bridged canvas context.
