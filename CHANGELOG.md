# Native app changelog

Own versioning (not the store version in `app.json`): `MAJOR.MINOR.PATCH`. MAJOR = breaking change, MINOR = new feature, PATCH = fix or internal change.
Newest first. One entry per piece of work.

## 1.105.0 - 2026-12-29

- Platform console: the QR codes screen is redesigned on every tab, with a clear empty state before the first scan, and sits with Notifications on the platform dashboard.

## 1.104.0 - 2026-12-29

- Reservations: tables can be switched on or off for guest booking from a new "Tables guests can book" button on the Floor view, with search, All on and All off. The Tables step in booking settings uses the same switches.

## 1.103.0 - 2026-12-28
### Added
- Platform admin: a "QR codes" screen with the same figures and CSV, Excel and PDF exports as the web console. Needs backend 0.48.0.

## 1.102.0 - 2026-12-28
### Changed
- Reservations: every view is visible in a grid, days are tapped from a week strip, the day's figures sit in one row and booking cards have larger buttons.

## 1.101.0 - 2026-12-28
### Added
- Reservations: a "Calendar" view with a month of bookings above the chosen day's list. Needs backend 0.45.0.

## 1.100.0 - 2026-12-28
### Added
- Schedule: staff groups, set up per site under "Book staff". Booking one person marks the others in the group too; removing or changing one asks whether the whole group should follow. The roster shows who works together. Needs backend 0.44.0.

## 1.99.0 - 2026-12-28
### Changed
- Reservations screen redesigned to match the web: icon tabs, day arrows with totals, grouped bookings and clearer cards with "more" actions.

## 1.98.0 - 2026-12-28
### Added
- Reservations: "Waiting list" and "Figures" views (CSV, Excel, PDF), guest history, erasing a guest, and closed days, waiting list, alerts, retention, QR poster and website button settings. Needs backend 0.43.0.

## 1.97.0 - 2026-12-28
### Added
- Reservations: a "Requests" view, quoting, deposits, staff-entered venue bookings and "Venue bookings" settings. Needs backend 0.42.0.

## 1.96.0 - 2026-12-28
### Added
- Reservations: pre-ordered food with its status and actions on booking cards, "running late", "Food ordering" settings and "Booking" tickets on the kitchen screen. Needs backend 0.41.0.

## 1.95.0 - 2026-12-28
### Added
- Reservations: "My booking link" with QR code and share, and a "Staff links" report for managers with CSV, Excel and PDF export and striking a booking off. Needs backend 0.40.0.

## 1.94.0 - 2026-12-28
### Added
- Reservations: a floor view of which tables are free, reserved or seated, whether a guest reconfirmed, reminder and no-show settings, and a warning when a waiter opens a booked table. Needs backend 0.39.0.

## 1.93.0 - 2026-12-28
### Added
- Reservations: the day's bookings, search, approve and seat guests, new booking or walk-in, change table and booking settings, when the organisation has the module. Needs backend 0.38.0.

## 1.92.1 - 2026-12-25
### Fixed
- Android back now closes the "Is this table clean?" question, the same as Wrong table.

## 1.92.0 - 2026-12-25
### Added
- Wrong table, close it on the "Is this table clean?" question, for a table tapped or scanned by mistake.

## 1.91.0 - 2026-12-25
### Changed
- Add items drops a dot into the basket button, as on the guest menu.
- Printed receipts are laid out like the table service receipt.

## 1.90.0 - 2026-12-25
### Changed
- Add items: the item view shows the picture, price and description, larger choices and quantity buttons, and the total on Add to basket.

## 1.89.0 - 2026-12-25
### Changed
- Bills: cards grouped by day with how each was paid, a count and total of what is shown, and filters by payment method.

## 1.88.0 - 2026-12-25
### Changed
- Home screens: prep, takeaway, bills and cash up are one row of buttons instead of a card each, with the number of waiting orders on Prep.

## 1.87.1 - 2026-12-25
### Fixed
- Mine / Everyone shows on the Roster tab too, so supervisors can always get back to their own schedule.

## 1.87.0 - 2026-12-25
### Changed
- Schedule layout: a lighter Mine / Everyone switch, icon tabs with a star on the starred one, a clearer empty state, and Book staff with Reports pinned at the bottom (on the calendar it books the picked day).

## 1.86.0 - 2026-12-25
### Changed
- Prep orders redesigned: a summary of waiting, being made and longest wait; order counts on stations; tickets coloured by how long they have waited, with clearer items, status and actions.

## 1.85.1 - 2026-12-25
### Changed
- New delivery: the pick-up address is a live place search (with Use my location), like the drop-off, instead of a plain text box.

## 1.85.0 - 2026-12-25
### Changed
- Cash up: Z reports are cards, and X and Z reports lead with the main figures and group the rest in panels.

## 1.84.0 - 2026-12-25
### Changed
- Taking payment shows the amount owed in large figures, payment types as icon tiles, and a clearer list of items with their options.

## 1.83.0 - 2026-12-25
### Changed
- Takeaway order cards: large order number, time and who took it, a coloured kitchen status, item options and notes, and a larger total.

## 1.82.0 - 2026-12-25
### Added
- Taking payment has a "Full amount" button and quick amounts for the cash handed over, shows which part is picked, and the record button shows the amount.

## 1.81.0 - 2026-12-25
### Changed
- Adding items to a table or takeaway order shows picture tiles, with a count on each category.

## 1.80.0 - 2026-12-25
### Added
- "Recipes" from the home screen for people who may change menu items: what each dish takes out of inventory, and the per-site switch.
- "Log waste" on Prep orders.

## 1.79.0 - 2026-12-25
### Added
- Table and takeaway orders taken without a connection are saved on the phone and sent when it returns, with a list of what has not gone yet.

## 1.78.0 - 2026-12-24
### Added
- "Cash up" for managers: open a drawer, cash in and out, count and close, X report, close the day, and past Z reports.
- Day reports share as CSV, Excel and PDF.

## 1.77.0 - 2026-12-24
### Added
- Pay a table or takeaway order in parts and by several methods, with tips and change; discounts and comps.
- Bills: search, print, email and, for managers, credit notes. Discounts show on the bill.
- Manager PIN approval and the discount limit are web only; on the app a manager applies the discount on their own sign-in.

## 1.76.0 - 2026-12-24
### Added
- Takeaway orders: take an order, add to it, take payment or cancel.
- Courses, hold and rush when adding items; send held courses from a table's orders; prep orders show course and rush.
- The till, PIN changes and terminal setup are web only, because the web app runs on every POS device and tablet.

## 1.75.0 - 2026-12-24
### Added
- Prep orders: a "Start making" button and who is making it, two or three columns on a tablet, and the screen stays awake while the list is open (adds `expo-keep-awake`; needs a new store build).
- Pairing a shared terminal, PIN sign-in and terminal setup are web only: the web app runs on every POS device and tablet.

## 1.74.0 - 2026-12-23
### Added
- Phase 4, rider pool screens only (no logic yet): the pool settings card in delivery settings, an "Ask the rider pool" sheet on a waiting job, and a Pool tab for riders with sample offers and a statement, and a multi-step "Join the pool" application (no document upload, no ID number, no bank details). Everything is a preview with sample data and ends in "not available yet", through a stub in `domain/pool.ts`. The customer directory and the platform operator's applications list are web only, like the other customer and platform pages.

## 1.73.0 - 2026-12-23
### Added
- Phase 3, payment screens only (no payment logic yet): a Payments tab for managers on Deliveries (collected, tips, refunded, due to you, a searchable list, a Refund sheet with a reason, and the day's reconciliation) and an Online payments card in delivery settings. Everything is a preview with sample data, nothing is charged or saved, and the screens call a stub in `domain/payments.ts` that the real gateway will replace. The customer's pay-now and tip screens are web only, like the other customer pages.

## 1.72.0 - 2026-12-23
### Added
- Live location (slice 2e): the consent sheet, sharing while a delivery is on the road with the phone's own indicator and a Stop sharing button, an opt-in to share while available, a Map tab for dispatchers, "Route taken" for managers, the customer map switch in a site's settings and the days a route is kept. The map is a web view, so there is no new native package.
### Changed
- The location permission wording in `app.json` now mentions deliveries. This needs a new store build and, for background location, the stores' declarations. The customer's map is web only, like the other customer pages.

## 1.71.0 - 2026-12-23
### Added
- Trips (slice 2d): the trip settings in a team site's delivery settings; "These 2 could go on one trip" suggestions for dispatchers with Make this a trip and Not now; a rider's trip card with the stops in order, Up and Down, the cash per stop and Pick up all; "Stop 2 of 3" on the board and a Take off the trip button in a job. The customer's "Stop 2 of 3" line is web only, as the customer pages are.

## 1.70.0 - 2026-12-23
### Added
- Delivery offers (slice 2c): "How jobs are given out" in a team site's delivery settings; riders get a job offer card with a live countdown, Accept and Decline (locked while saving), and an "I am available for jobs" switch; a waiting job on the board says who it is offered to; the job sheet lists each offer and has Offer again. A delivery notification now opens the Deliveries screen.

## 1.69.0 - 2026-12-23
### Added
- A Feedback tab on Deliveries for dispatchers and managers (delivery ratings and reports, slice 2b): reports waiting for an answer with search, an Answer sheet (what was done, who was responsible), Reopen, 30 day averages with counts, riders worth a conversation, and recent ratings with comments. Buttons lock while the server answers.
- A rider's earnings card shows their own average once they have 5 ratings, and never a comment.
- The customer's rating and report pages are web only, like the ordering page, so the native app has no customer screens for this.

## 1.68.0 - 2026-12-22
### Changed
- The event Timeline step is grouped into Setup, Event and Pack-down, with a summary of when the workspace opens and closes, or the problem with the times.

## 1.67.0 - 2026-12-22
### Added
- Delivery settings show which kind of distance people are getting: "Using road distances", or "Distances are estimates" (with a note when the routing server did not answer recently).
- A distance that was worked out in a straight line is now marked "(estimated)" on the New delivery sheet.

## 1.66.0 - 2026-12-22
### Added
- Delivery settings, Special days step: add a date with delivering or not, other hours, and where you will be that day (search or use the phone's location). A searchable list, remove any.
- The Deliveries screen shows a "today" line when the day is special.

## 1.65.0 - 2026-12-22
### Added
- Delivery settings, Online orders step: "Send delivery orders to the kitchen", disabled with a reason until table service is on. Accepted orders show on the kitchen and bar screen tagged Delivery with a ready-by time.
- Before "Picked up", a confirm if the kitchen has not marked the order ready, or if an owner who cooks still has orders waiting. It never blocks.
- Table analytics: a Delivery section, kept apart from the table figures.

## 1.64.0 - 2026-12-22
### Added
- Deliveries, Riders tab for managers: add a temporary rider (who, how long, paid per trip) with the QR they scan and the approval in the same sheet; extend or end their access; a searchable list with what each is owed.
- Settle up: trips, what is owed to each rider and the cash they should hand in; record the cash handed in with a note and see any difference. Past settlements are searchable.
- Delivery settings: a Rider pay step (flat or by distance).
- Riders on per-trip pay see an earnings card on My jobs.
### Changed
- Moving a job to another rider, or taking it off a rider, asks why; the reason is kept in the job's log.

## 1.63.0 - 2026-12-22
### Added
- Deliveries: a banner while the owner is out on a delivery, with when they should be back and an "I am back" button.
- Delivery settings, "Who delivers" step (self-delivery): pause or hold orders while out, and "Someone is always here while I am out".

## 1.62.0 - 2026-12-22
### Added
- Deliveries: an Orders tab for orders customers place on the ordering page. Accept with a preparation time or decline with a reason, with a countdown, search, and cancel before pickup.
- Delivery settings: an Online orders step (switch, minutes to answer, ways to pay, and a share button for the ordering link).
- Not on the phone: the customer ordering page (a web page, like the client portal) and the menu item delivery fields (the phone app does not edit menus).

## 1.61.0 - 2026-12-22
### Added
- Delivery settings gain a "Who delivers" step: a dispatcher gives orders to riders, or you deliver yourself and orders go straight to the driver. Also how many deliveries one person carries at once and whether the customer is told "your rider" or the owner by name.
- Settings: "Managers who also deliver", a searchable list where an administrator lets an owner or manager take deliveries on their own account.
- Deliveries screen: an "I am delivering now" switch for those people.
- A rider cannot pick up a second delivery while one is on the road, unless the site allows more.

## 1.60.0 - 2026-12-22
### Added
- New delivery: search for the address (or use the phone's location), pick the match, and see the distance and time from the site. It warns when the address is outside the delivery area and asks before creating it, and prices a delivery by distance when the site uses distance fees. There is no map on the phone yet, so the pin is shown as coordinates with an Open in Maps button to check it.
- New delivery: find a client's saved address by name, phone or place and fill the delivery in from it.
- The client's own saved addresses are managed in the web client portal; the native app has no client portal.

## 1.59.0 - 2026-12-22
### Added
- Delivery settings now say where, when and for how much each site delivers: on or off, hours for each day, the delivery area (a centre and how many km), a flat fee or fees by distance, free delivery over a total, a minimum order and a preparation time. It is five short steps, and a site delivers only once you switch it on.
### Changed
- New delivery fills in the fee from the site's rule where it can (a flat fee), and says so. You can still change it.

## 1.58.0 - 2026-12-22
### Added
- Deliveries: a new screen for moving something from a pickup to a customer with a rider. Managers and supervisors get a board with search and filters, a three-step New delivery form, and a detail sheet with the customer code, the rider picker, a share link for the customer and the log of every step.
- Riders get a Deliveries tab in place of Actions, with their own jobs and one big button for the next step (picked up, arrived, delivered). Delivered asks for the customer's code or a camera photo, the cash collected and any tip. A rider can decline a job or say why it could not be delivered. The list refreshes by itself.
- Settings tab: how delivery is proved (code, photo or either), whether cash is collected at the door, and which staff roles ride.
- Rider is a new staff role, and Deliveries is among the shortcuts on the rider's home, the supervisor's Today and the manager's Overview once the module is switched on.

## 1.57.0 - 2026-12-22
### Added
- Clients screen shows a summary above the list: clients, new this week, returning, active, lapsed, visits, games, marketing and spend.

## 1.56.0 - 2026-12-22
### Added
- The app reads what the signed-in person may change in the menu (`useMenuAccess`), ready for any menu screen. Owners choose it on the web app; the native app has no menu editor or access admin screen yet, as with stock access.

## 1.55.0 - 2026-12-21
### Changed
- Leaderboard is now a tab beside Tasks, People and Issues on the manager Overview, showing this week's top five and a link to the full board. The separate button only shows when that card is hidden or on the Custom home.
- Supervisors have Leaderboard among their shortcuts on Today.

## 1.54.1 - 2026-12-16
### Changed
- Attendance register: role headings are bold and shaded in the Excel file too, with the same stronger blue in the printout and PDF. CSV files cannot hold colour.

## 1.54.0 - 2026-12-16
### Added
- Attendance register: filter by one or more roles, and list everyone, only those who came in, those not in, or those on leave.

## 1.53.2 - 2026-12-16
### Changed
- Attendance register: people are listed under their role, with a count for each.
- In the printout and PDF, icons replace the words: green tick in, red cross not in, blue L leave, grey dash closed. In the Excel and CSV files the marks stay as words.

## 1.53.1 - 2026-12-16
### Changed
- Attendance register (print, PDF, CSV): now only says whether each person was in. Clock times, hours and the signature column are gone.

## 1.53.0 - 2026-12-16
### Added
- One period picker on every report: shortcuts (Today, Last week, Last month and more), previous and next, a calendar for any dates, and the chosen dates written out.
### Changed
- Schedule reports by role, person and leave open on the whole month, not today alone.

## 1.52.0 - 2026-12-16
Needs backend 1.57.0.
### Added
- Platform console: a Social media screen to set the landing page's links.

## 1.51.1 - 2026-12-16
### Fixed
- Attendance, timesheet, overtime and maintenance reports no longer reload by themselves each time the app refreshes its data in the background, which could end in "Rate limit exceeded" (429).
- A read that is refused with 429 now waits for the time the server asks (up to 5 seconds) and tries once more.

## 1.49.0 - 2026-12-15
### Changed
- Car wash redesigned to match the web: icon tabs, summary banner, stage filters, number-plate job cards with a progress track, history by day, a settings menu, and a two-step new job.
### Added
- "Take payment" on the Drive-offs tab, with the total still owed.

## 1.51.0 - 2026-12-13
Needs backend 1.56.0.
### Added
- Games: "Share watch link" on the host's game screen, so anyone can follow a game without signing in.
- Players who joined with just a name show as "Guest".

## 1.50.0 - 2026-12-13
Needs backend 1.55.0.
### Added
- Games: a champion takeover with confetti and an "advances" flash after each match on the host's game screen.
- The versus card shows past meetings, winning streaks and titles.
- "Show VS" notifies both players; the host is told who has no alerts on.
- Predict the winner: on/off and closing time on the game screen, the votes on each match, and the best guessers.

## 1.49.0 - 2026-12-13
Needs backend 1.54.0.
### Added
- Games: a versus reveal. "Show VS" on a match waiting to be played puts an animated head-to-head card on this phone, the wall screen and the players' pages for 15 seconds; "End on all screens" takes it down.

## 1.48.0 - 2026-12-13
### Added
- Car wash > New job: "Scan licence disc" fills the number plate and vehicle description from the disc's barcode. Only the plate, make, model and colour are kept.

## 1.47.2 - 2026-12-13
### Changed
- Car wash settings says where the marketing agreement wording is shown.

## 1.47.1 - 2026-12-13
### Changed
- Car wash > Settings no longer shares bay links: posters are designed and printed on the web QR codes screen.

## 1.47.0 - 2026-12-13
Needs backend 1.52.0.
### Added
- Car wash > Settings > Bays and lanes: choose bay or lane; the spaces are the ones in the site layout.
- Scanning a bay's poster reads its code.

## 1.46.0 - 2026-12-13
Needs backend 1.51.0.
### Added
- Car wash > History: tap a card to open its details: times, who washed it, items, payment, rating, timeline, checklist and photos.

## 1.45.0 - 2026-12-13
Needs backend 1.50.0.
### Added
- Car wash jobs show what a customer asked for, with Add and Decline.
- Car wash > Settings > Bays: share a bay's customer link.

## 1.44.0 - 2026-12-13
Needs backend 1.49.0.
### Added
- Car wash: a History tab, counts at the top of Jobs and History, a coloured status and how each job was paid.
### Changed
- The Rate button is gone: staff no longer rate their own work.
- Start wash and Mark done show only to the person assigned to the job and to supervisors and managers.

## 1.43.0 - 2026-12-13
Needs backend 1.48.0.
### Added
- Car wash > Settings > Packages and add-ons: "Start from templates" adds ready-made packages (each with its checklist) and add-ons to a site.

## 1.42.0 - 2026-12-13
Needs backend 1.47.0.
### Added
- Car wash (module, off until switched on): a Car wash tab for staff roles that run it (in place of Actions), a Car wash entry for supervisors and managers, and a home tile. Jobs and Drive-offs, new job, start, done, take payment, rate, hand over.
- Car wash has a Settings tab for managers: roles, bays, packages and add-ons, intake, payment and rating rules.
- New built-in role "Car washer".

## 1.41.0 - 2026-12-12
Needs backend 1.45.0.
### Added
- Managers: Profile > Work > Clients lists everyone with a client account (search, visits, last visit, who agreed to marketing) and shares the list as a CSV. Site managers only see clients from their own sites.

## 1.40.0 - 2026-12-10
### Added
- Managers (organisation administrators, operations managers, site managers) get a "Verify an order" shortcut on their home row, next to Reports, when Order verification is switched on.
- Supervisors get a "Verify an order" card on their home, like the staff, so they can verify an order when needed.

## 1.39.0 - 2026-12-10
Needs backend 1.42.0.
### Added
- Events get their own workspace when published: its own sites, staff and records, kept apart from the organisation and other events. The event screen shows the workspace's modules and an Open workspace button; a banner on every screen says you are in the event's workspace, with Back.
- The event form's last step chooses the workspace's modules (as the plan allows) instead of picking sites.
- The workspace session is renewed while open and when the app comes back to the front. Restarting the app returns to the organisation.
- Opening or leaving a workspace waits until changes and photos saved offline have been sent, so none go to the wrong organisation.
- The module step has search and Select all / Clear all (acting on what the search shows).
- Open workspace shows for every published or live event, including ones published before workspaces existed (the workspace is made on first open). The list and event screen say plainly whether a workspace is ready.
- People from my organisation: managers choose who works an event, with search and Select all. Those people see the event and an Open workspace button, and keep their own login.
- New look for events. The event screen has a header in the status colour, with a line on where it stands, a vertical timeline that fills as the event goes, and a workspace card with module icons. It shows the one next step as the main button, and Edit, Copy and Delete under More. List cards show a date block, the countdown and a progress bar.
- Sites from my organisation: bring a place you already run into the event with its rooms, tables, layout, checklists, stock, menus and table-service settings, with search and Select all. Printed QR codes keep working and go to the event while it is live.

## 1.38.2 - 2026-12-09
Needs a new APK.
### Fixed
- The app no longer stays on the loading screen forever after the first launch on some phones (seen on a Redmi). A saved session or saved app data that cannot be read back is now removed and the app opens on sign-in. Before, it waited forever, until the app's data was cleared.
- The data the app saves between launches is kept under Android's size limit for reading it back. Big organisations drop notifications, stock and similar lists first; they come back on the next sync.
- If restoring the saved session takes longer than 8 seconds, the app opens on sign-in.
- Android backup no longer restores sign-in details the phone can no longer decrypt.

## 1.38.1 - 2026-12-09
- Events: every field of the event form now says in plain words what it means (build, doors open and close, teardown, time zone, sites).
- Events: a live event shows Live, never Not started; a build or teardown that was not given reads No build period or No teardown period.

## 1.38.0 - 2026-12-09
Needs backend 1.41.0.
### Added
- Events (module, off until an operator switches it on): current, draft and past events with search, and an event screen showing its build, live and teardown times in the event's own time zone.
- Managers create or edit an event in three steps (basics, timeline, sites), publish it, take it live, close it, archive it, delete a draft, or copy it to a new start date. Buttons lock until the server answers.
- Events appear as a shortcut on the manager, supervisor and staff home screens when the module is on.

## 1.37.0 - 2026-12-08
Needs backend 1.40.0 and a new APK.
### Added
- Table alerts have buttons that work from the lock screen and a paired watch, on their own "Table service" channel with a stronger vibration.
- Wear OS watch app: waiting tables, ready orders, I'm going, Attended and Need help. Installed by hand, see the workspace's `docs/wear-os-install.md`.
- My Tables shows tables waiting for a waiter, with I'm going. Notification settings links and removes watches.
### Fixed
- Tapping an alert while the app was closed opens the right screen.

## 1.36.1 - 2026-12-08
- Labels: clearer print screen. Preview first, then label, product and details in cards, one-tap dates and products, and "Start over".

## 1.36.0 - 2026-12-08
Needs backend 1.39.0 and a new APK.
### Added
- Label printing (module `labels`): print food-prep and custom labels, with preview, copies, history, products and templates (size, rows, font, text size, logos).
- Android: prints to a Brother QL printer over USB when the build includes Brother's SDK (see `modules/label-printer/libs/README.md`). Otherwise, and on iPhone, through the phone's print screen or a shared PDF.

## 1.35.0 - 2026-12-08
Needs backend 1.38.0.
### Added
- Leaderboard for supervisors and managers, from the home screen: a tab per role plus an Everyone view.
- My progress: a "Ways to earn" list for your role, and your position within your role.

## 1.34.0 - 2026-12-07
Needs backend 1.37.0. No native module change, so this goes out as an update.
### Added
- Prep orders: for anyone who receives orders for a station (kitchen, bar), a live list with search and a Ready button, reached from the home screen and from the new-order alert.
- The table screen shows whether each station has the order ready, and flags items sent nowhere. The waiter is alerted when it is ready.
- Stations are set up on the web app.

## 1.33.0 - 2026-12-07
No native module change, so this goes out as an update.
### Added
- The **Add items** button is hidden where the venue has switched it off.

## 1.32.0 - 2026-12-07
No native module change, so this goes out as an update.
### Added
- Table service: **Add items** on a table you serve. Search or browse the menu, pick options and notes, and they go straight onto the bill (for the whole table, or one guest in a party).

## 1.31.1 - 2026-12-07
No native module change, so this goes out as an update.
### Fixed
- Split tables: asking for a part gives you that part instead of adding a new one. Parts in use show "In use", and when none is free you are told to ask a waiter to add a part.

## 1.31.0 - 2026-12-07
No native module change, so this goes out as an update.
### Changed
- Long lists in pop-ups stop growing at a set height, scroll, and can be searched: replace a person, and the sites a manager owns.

## 1.30.1 - 2026-12-07
No native module change, so this goes out as an update.
### Added
- Hand over a table or part: a search field to find a colleague by name. A long list stops growing and scrolls.

## 1.30.0 - 2026-12-07
No native module change, so this goes out as an update.
### Added
- Attendance: **Print register** for a day, week, month, year or any date range (up to a year), for all sites or one, the same layout as the web app. Print it, or share it as PDF, Excel or CSV. Adds the `xlsx` package (JavaScript only).

## 1.29.1 - 2026-12-07
No native module change, so this goes out as an update.
### Changed
- Supervisor home: Tables is now a tile, second after Task board, in place of the "Tables now" card added in 1.29.0. It shows open and at-risk tables and opens the floor, where each can be closed. Both stay at the front even when another shortcut has something waiting.

## 1.29.0 - 2026-12-07
No native module change, so this goes out as an update.
### Added
- Editing a team member: the Role, Site and Status dropdowns always have a search box, even when the list is short.

## 1.23.1 - 2026-12-06
No native module change, so this goes out as an update.
### Fixed
- Managers and supervisors saw a "Management report" button, and the Reports row in Profile opened the management report directly. Both now open the Reports screen with the full list of reports, like the web app.

## 1.29.0 - 2026-12-07
No native module change, so this goes out as an update.
### Added
- Supervisor home: the "Tables now" card (as on the managers' home) right under the shortcuts, with open tables, which need someone and a Close button on each; tapping a table opens it. Shows only when the organisation uses table service.

## 1.28.2 - 2026-12-07
No native module change, so this goes out as an update.
### Fixed
- Table screen: Acknowledge, "I've been to this table", Bill presented and Snooze take one action at a time, with a spinner and the other buttons locked until the server answers. Accept/Decline on a share request, Split, Hand over, Merge back and Ask to split also ignore a second tap while one is sending.

## 1.28.1 - 2026-12-07
No native module change, so this goes out as an update.
### Fixed
- Scanning a table that is already split into parts only said "Choose a part" with nothing to choose. The scan result (and My Tables' typed code) now lists the parts: "Open" for one you serve, and "Ask {waiter} to share part A" for one somebody else serves; the waiter accepts and you get a new part. When the table is already at its most parts it says so instead.

## 1.28.0 - 2026-12-07
No native module change, so this goes out as an update.
### Added
- Scan: a table somebody else serves now offers "Ask {waiter} to split this table". It waits for their answer (Cancel, and Ask again after a decline or no answer) and opens your part when they accept.
- Table screen: when a colleague asks to share the table you serve, an Accept / Decline card appears at the top. Accepting splits the table and gives them a part.

## 1.27.0 - 2026-12-07
No native module change, so this goes out as an update.
### Added
- Table splitting on the table screen: "Split table" (2 to 4 parts), "Add a part", "Hand over" to a clocked-in colleague and "Merge back", in sheets that match the web app. Each part is its own table ("Table 12 A") in My Tables and the manager floor. Scanning a split table you do not serve says who has each part.

## 1.26.0 - 2026-12-07
No native module change, so this goes out as an update.
### Fixed
- Table screen: a refused action (Acknowledge, attend, Bill presented, Snooze, the clean check) now shows an alert instead of a message at the bottom of a long page, and "not clocked in" also shows a banner at the top with a Clock in button. (Night shifts being refused after midnight is fixed in backend 1.30.0.)

## 1.25.0 - 2026-12-06
No native module change, so this goes out as an update.
### Changed
- Table screen: guest requests still waiting are folded into one card per kind with a count ("Needs help x17"), the longest wait and each distinct note once. "Acknowledge all (17)" answers the card in one tap; a new ask afterwards starts a new card at one. Same for a table nobody has taken yet.

## 1.24.0 - 2026-12-06
No native module change, so this goes out as an update.
### Added
- A table closed by management is marked "Closed by management" in My Tables history and the timeline, and on the closed table's screen.
### Changed
- The End table sheet is redesigned to match the web app exactly: reasons with a short description each, a segmented payment method, a cleaning-task note, a management notice naming the waiter, and End table / Cancel.
- On a table's screen, management only views it and can close it ("Close this table"); attending, acknowledging, bill and order actions are the waiter's.

## 1.23.0 - 2026-12-06
No native module change, so this goes out as an update.
### Added
- Tables screen for managers (organisation admins, operations managers, site managers, supervisors): every open table on their sites, worst first, with search, a Close button on each and a link to the table analytics. No new tab: it opens from the "Tables now" and "Guest requests" home cards.
### Fixed
- Tapping "Tables now" or "Guest requests" sent managers to the waiter's My Tables, which turned them back to their home.

## 1.22.0 - 2026-12-06
No native module change, so this goes out as an update.
### Added
- Table analytics screen for managers and supervisors, opened from "Table analytics" on the Tables now home card: headline figures, tables per day, busiest times, guest response speed, how tables ended, time at the table, ratings, searchable waiter and table lists, and menu best sellers (managers only), for 7, 30 or 90 days.

## 1.21.2 - 2026-12-05
No native module change, so this goes out as an update.
### Fixed
- Sync banner: identical rejected changes share one row with a count and one "Dismiss all"; a clock event refused as too old no longer offers Retry; the message now says "This work was not recorded." like the web app.
- A discarded change cannot come back from a late update.

## 1.21.1 - 2026-12-05
No native module change, so this goes out as an update.
### Fixed
- Closing a table from the manager home: supervisors, site managers, operations managers and admins were sent back to their home when they opened a table, because the table screen sat inside the field app. It now also opens from a shared route (`/table-session/:id`), with Back returning to where they came from.


## 1.21.0 - 2026-12-04
No native module change, so this goes out as an update.
### Added
- Manager home, Tables now: a Close button on every open table (Close asks how it ended: paid with the payment method, walked out, moved, duplicate or other). The list view now shows every open table, not only the ones that need someone, and the summary view lists them under the counts.
- Tables now and Guest requests rows open that table's own screen instead of My Tables, which is empty for a manager. A manager can end the table from there too.
### Changed
- The End table sheet is one shared component, used by the table screen and the home card.


## 1.20.0 - 2026-12-04
No native module change, so this goes out as an update.
### Added
- Manager home: Tables now, Guest requests and Guest ratings cards, in Classic and Custom home (same views as the web console). Add them from Customise home; they show only when the organisation uses table service, and tapping one opens Tables.

## 1.19.1 - 2026-12-04
### Fixed
- Notifications, Mark all read: it now clears every unread notification the server holds for the person, not only the newest ones the app had loaded.

## 1.19.0 - 2026-12-04
No native module change, so this goes out as an update.
### Added
- Games, Edit game: the same "Tell the registered players" switch, and the confirmation of how many were emailed.

## 1.18.0 - 2026-12-04
No native module change, so this goes out as an update.
### Added
- Games: Edit game on a game that has not started. Change the name, player limit, season and, for a tournament, the format and match length; move the start earlier or later (the expected end moves with it). The start and format lock a set time before the start, with a note saying so.
- Games, Rules tab: the same "Editing a game" setting for how long before the start the time and format lock.

## 1.17.0 - 2026-12-04
Sign-in analytics for platform operators. No native module change, so this goes out as an update.
### Added
- Platform dashboard: Sign-ins screen with the same sections as the web console (Overview, Security, Devices, Places, Sessions, Events, Settings), the 7 days to 1 year range, an organisation picker with search, a searchable event log and CSV export through the share sheet, and the retention setting.

## 1.16.0 - 2026-12-04
Export and import an organisation. Adds the native module `expo-document-picker`, so this needs a new build, not an update.
### Added
- Platform organisation screen: Export organisation (shares the .zip). Organisations list: Import organisation (pick a .zip). Imported organisations arrive suspended.

## 1.15.0 - 2026-12-04
Delete an organisation, operator side. No migration.
### Added
- Platform organisation screen: a Delete organisation button with a type-the-name confirmation and an optional reason.

## 1.14.1 - 2026-12-03
Fix. No migration.
### Fixed
- The "too far" distance map showed only its footer on Android; the map frame now has a fixed height so it draws.

## 1.14.0 - 2026-12-03
House-rule pictures and templates, staff side. No migration.
### Added
- 26 pictures to choose from and the same 29 rule templates in three packs, with search; add all or ticked ones.


## 1.13.0 - 2026-12-03
House rules, staff side. No migration.
### Added
- Games > House rules: add, edit, reorder, hide and delete the venue's rules. Signs are designed and printed from the web app, like QR codes.


## 1.12.0 - 2026-12-03
Game banners, staff side. No migration.
### Added
- A Banner step when creating a game or template (organisation default, theme, one colour, or an uploaded picture with a darkening level), and a Banner tab in Games to set the organisation default, with a live preview.


## 1.11.0 - 2026-12-03
Entry fee refunds, staff side. No migration.
### Added
- Game screen: a Refunds list with Mark refunded for players owed money back, and refunded players; refund labels on the payment status.


## 1.10.0 - 2026-12-03
Entry fees and configurable registration, staff side.
### Added
- New game and template editor: an "Entry and registration" step (entry fee, ways to pay, recommended way, how-to-pay text, pay link, everyone must have paid to start; name and surname; cellphone off, asked or required).
- Game screen: an entry-fee summary and, per player, how they said they would pay with Mark paid, Waive and Undo. Players enter and pay in the web app.

## 1.9.0 - 2026-12-03
Project rule: long forms are multi-step, matching the web app.
### Added
- `FormSteps`: a long form as a few short steps on one screen, with a progress bar, Back and Next, and the real action on the last step.
### Changed
- The long Games screens are now multi-step: New game (The game, Rules or Scoring, Pool tables, When and who), template editor (Basics, Match rules and limits, Announcement), New announcement, New recurring game and question set (Details, Questions).

## 1.7.0 - 2026-12-03
Final polish of the Games module (phase 7 of `docs/plans/games-module-plan.md`).
### Changed
- Wording that said "tournament" where any game can be meant now says "game" (screen title, cancel, load error and search messages). Tournament-only parts keep it.

## 1.6.0 - 2026-12-03
Trivia host, and a new look for the Games tabs and leaderboards, matching the web app (phase 6 of `docs/plans/games-module-plan.md`). Players answer in the web app (`/play/g/<id>`).
### Added
- New game: choose "Trivia" (no tables or bracket, speed bonus switch). The game screen has the question editor before it starts (choices, right answer, points, seconds, reorder, import a question set, save as a set) and host controls with answers per choice and live scores. A Questions tab and a question set screen (create, edit, archive, paste CSV).
### Changed
- Leaderboard: the leader in a card filled with the organisation's primary colour, the next two outlined, then a row per player with a points bar. Season leaderboards use it too.
- Games tabs: a sideways-scrolling bar with icons; the active tab uses the primary colour.
- `domain/trivia.ts` shares helpers with the web client.

## 1.5.0 - 2026-12-03
Announcements, recurring games and merge, matching the web app (phase 5 of `docs/plans/games-module-plan.md`).
### Added
- Games: an Announcements tab (search, create with kind, site, optional game, channels, audience with a count, reminders, send now or later, cancel), a Recurring tab (create, pause, resume), an Announce button on a game, and "Merge into another account" on a player.
- `domain/games.ts`: `SERIES_WEEKDAYS` and `seriesRuleLabel`.

## 1.4.0 - 2026-12-03
Player accounts, staff side (phase 4 of `docs/plans/games-module-plan.md`). Player-facing pages (`/play`, `/play/g/<id>`) are the web app.
### Added
- Games: a Players tab for people who run games (server-side search, a count when more exist) and a player screen with contact details, results, table visits, and block or unblock with confirmation.

## 1.3.0 - 2026-12-03
Seasons and super tournaments, matching the web app (phase 3b of `docs/plans/games-module-plan.md`).
### Added
- Games: a Seasons tab (search, archived switch, new, edit, archive), a season form (name, site, YYYY-MM-DD dates, points for 1st to 4th) and a season leaderboard screen.
- New game: season chips and "Invite winners of earlier games" (who, how many places, which period, other sites). Templates that carry a rule prefill it.
- Game screen: season name; for a game with a rule, "Who qualifies" and "Invite qualifiers" with the outcome listed; invited players are marked "qualified".
- `domain/games.ts` shares the qualification and season helpers with the web client (tests added; 586 pass).

## 1.2.0 - 2026-12-03
Best-of-N matches on the phone, matching web 1.2.0 (needs backend 1.2.0).
### Added
- New game and template screens: "Match length" chips (single game, best of 3, 5 or 7; longer semi-finals and final for a knockout, never shorter than earlier rounds).
- Game screen: a series match shows each player's frames and "Best of N"; tap a player to count a frame (the frame that reaches the total decides the match) and "Undo last frame" takes one back, asking first if that undoes later results. Round-robin standings show frames won and lost.
- `domain/games.ts`: `matchConfig`, `fromMatchConfig`, `lengthConfig`, `clampLength`, `bestOfLabel` (tested); `components/MatchLength.tsx`.

## 1.1.0 - 2026-12-03
Game templates on the phone, matching web 1.1.0 (needs backend 1.1.0).
### Added
- Games > Templates tab: search, archived switch, Use, Duplicate, Edit, Archive/Restore and Delete (asks first).
- New template / edit screen (`games/template`): format, name pattern, player limit, length, registration close, and the announcement (title, message, channels, reminders). Also reached from a game's "Save as template", which keeps its settings and tables for its site.
- New game screen: "Start from" chips (or `?template=`) prefill name, format, player limit and tables; a blank name uses the template's pattern.
- `domain/games.ts`: `renderPattern` and `templateSummary` (tested); API client calls for templates.
### Changed
- "New tournament" is "New game".

## 1.0.0 - 2026-12-03
Tournaments become Games, matching backend 1.0.0 and web 1.0.0 (plan: `docs/plans/games-module-plan.md`). First phase, the rename; behaviour unchanged. Breaking: needs the new backend.
### Changed (breaking)
- Screens moved from `/tournaments` to `/games` (`app/(shared)/games/`: list, new, detail); the Home tile is "Games" (key `games`, flag `games` in `homeTiles`); `useTournamentsOn` is `useGamesOn` and checks the `games` module.
- API client calls `/games`; the leaderboard's `tournaments` count is `games`. Bracket types keep their tournament names.
- `domain/games.ts` (was `domain/tournament.ts`); tests renamed; 17 tests across games and home tiles pass.

## 0.17.0 - 2026-12-03
### Added
- My Tables > Table history: every table you served, with Today, 7, 30 and 90 day views, the number of tables and paid bills, and a timeline for each table (opened, guests joined, requests and how fast they were answered, orders, bill, closed, rating) with the date and time of every step. Needs backend 0.24.0.

## 0.16.1 - 2026-12-01
### Added
- A name the guests gave their table (when the venue allows it) shows on the table's card in My Tables and at the top of the table screen.
### Fixed
- Opening one of your own tables showed "Not Found" when the app was newer than the server. The table screen now falls back to opening the table the old way when the server does not have the new lookup yet.


## 0.16.0 - 2026-12-01
### Fixed
- Opening a table notification for a table nobody has claimed used to land on "Table session not found". It now opens a screen that says the table is unclaimed, lists what guests asked for and how long they have waited, and offers "Scan the table QR to take it". A table another waiter has, or one that is over, gets its own plain message instead of an error.
### Changed
- Table notifications now begin with the table ("Table 12: needs help") and say only what is needed to act (set by the server).

## 0.15.0 - 2026-12-01
### Changed
- My Tables is cleaner and calmer, in the same style as the guest menu. "Claim a table" is now one tap row (no heavy black button); Open / Need attention / Requests sit in a single summary strip; each active table shows its number in a rounded tile with its status and time beside it, a softer warning note when it may be leaving, and "I've been to this table" as a full-width action along the card's bottom edge. Recently ended tables are one tidy grouped list. Cards fade in and give press feedback (no animation when the phone asks for reduced motion).
- Second pass for a more premium feel: "Claim a table" is now a gradient hero card in the brand colour with a glass QR tile and a round scan button; larger corner radii and softer shadows on the summary strip, table cards and ended list; bigger summary numbers; a firmer press effect.
- The table screen (opened from My Tables) gets the same treatment. A hero summary shows the table number, status, how long it has been open and whether the guest has joined (the duplicated title and the long QR explainer are gone). "May be leaving" is a tinted alert with bullet reasons and a clear "I've been to this table" button; "Bill requested" and Pending requests are tidy cards with one-tap actions. Guest orders show a quantity badge, price and a small round remove button instead of an underlined "Remove", with a status pill per order. "Bill so far" reads like a receipt with a highlighted total. "Bill presented" is a single tap row and "End table session" a quiet outlined button. On the phone the end, snooze, review and decline dialogs now slide up as bottom sheets.
- "Bill so far" on the table screen is now drawn as a till receipt, like the guest's own bill in the menu: torn zigzag top and bottom edges, the table name and time at the top, item lines in a typewriter font, dotted leaders between each total and its amount, a double rule above a bold TOTAL, and a barcode at the foot. It prints down the screen when it appears (not with reduced motion).
- Pending requests on the table screen are redesigned, in plain colours (no gradients). Each request is its own card with an icon and colour for what it is (needs help, wants the menu, wants the bill, a complaint, a compliment), how long it has been waiting (amber after 5 minutes, red after 10), the guest's note as a quote, and a full-width Acknowledge button. Complaints are listed first, then the longest-waiting, and a count shows beside the heading.

## 0.14.0 - 2026-11-27
### Changed
- The Maintenance job screen now matches the PWA's job panel: the job name with its site, place and when it was reported; a "what is needed next" card with a progress bar, what is stopping it, one main button, Remind and More actions; then folding sections for What is wrong (with a photo grid you can open full size), Quotes, What it cost, Payments and Activity (shown in words, newest first, with a note box). Folded or open is remembered on the phone.
- The step sheets are the PWA's too: Add a quote, Review the quote, Book the contractor, Close the job, Record the payment, the reason sheets, Skip, Close early and Send a reminder. They slide up with the main button on top and Cancel under it.
- Actions follow the same rules as the PWA (one main action, the rest under More, skip and close-early for people given the right).
### Notes
- A quotation or proof of payment is added by photographing it; choosing a PDF is not on the phone.
- The day and time for a contractor visit are typed or picked from the quick choices.

## 0.13.0 - 2026-11-27
### Added
- Maintenance Access tab (administrators and operations managers): who can access, handle, approve, pay and skip or close early, a switch per person with search, how skipping works, and the reminder settings. Same as the PWA.
### Changed
- The Maintenance list now matches the PWA: Jobs / Contractors switch, "N open jobs" line, attention tiles (Critical, To pay, To approve, On hold, To check, Need a quote), round queue chips with counts, a search box once there are more than five jobs, job cards with a severity bar, time since update, site/place/equipment line, next step, round pills, photo count and chevron, and a floating "Report fault" button. Empty and loading states match too.
- Job state names and queue names use the same words as the PWA ("Being looked into", "Ready to check", "To approve").
- Contractors and the new Access tab now open inside the Maintenance screen, as on the PWA. Contractors moved from its own screen into the tab.
- Reminder settings now sit inside the Access tab (as on the PWA) instead of a separate screen and a button on the list. Maintenance reports are no longer on this screen; they are in Reports, as on the PWA.

## 0.12.0 - 2026-11-27
### Changed
- Public holidays at a site: follow the organisation, close, or stay open on public holidays; open a single holiday for that site; add holidays only that site keeps.
- Public holidays at a site now has a "Manage holidays for the organisation" button that switches to the organisation view, where they are edited.
### Added
- A site manager or supervisor can be limited to certain staff roles at their site (for example only cleaners), with optional extra roles they may also book. Set by an administrator or operations manager in Organisation and site settings > Staff roles: pick a site, then Edit a person. The organisation view lists who is limited across all sites.
- Booking staff lists only the roles you look after; if you have extra roles, "Include other roles you can book" widens the list.

## 0.11.1 - 2026-11-27
### Changed
- Suspending someone from the Team tab asks first.

## 0.11.0 - 2026-11-26
### Added
- Team tab: tapping a person now shows Edit and Delete for managers whose level covers them. Edit changes role, site (or the sites an operations manager owns) and status; Delete asks first and offers archiving as the alternative. Suspend (Reactivate once suspended) sits beside them. Add staff already lived on the same tab.
### Changed
- Add staff offers only the management roles the person adding may hand out: a site manager can add site managers, an operations manager can add operations managers and site managers, an administrator any.

## 0.10.0 - 2026-11-26
### Added
- Organisation and site settings screen (Profile > Settings, for administrators, operations managers, site managers and supervisors), independent of any module: scope chips (Organisation, then each site, with search once there are more than six) and Operating days, Working hours and Public holidays sections. The organisation sets a default and a site follows it or has its own, with a "Use the organisation default" switch on each field.
- Working hours can now be set on the phone (they could only be set on the web before), for the organisation and for each site.
- Public holidays can be viewed, added, removed and seeded on the phone.
### Changed
- The operating days panel moved from the bottom of Book staff to the new screen, which Book staff links to.
- Leave and paid leave follow the days the person's site operates, not Monday to Friday.

## 0.9.0 - 2026-11-26
### Added
- Operating days and closures: a month calendar. Tap a date to close just that day, or open a day the weekly pattern closes; tap again to undo. Open days are green, closed red, public holidays shown when the site closes on them.

## 0.8.0 - 2026-11-26
### Changed
- Schedule: days a site is shut are now blocked. The roster shows Closed and cannot be tapped on those days; the calendar greys them and hides "Book staff on this day"; Book staff greys closed days in the date picker and leaves them out of ranges, saying how many were left out.
- Saving operating days or closures asks before cancelling upcoming bookings that fall on a closed day.
- Timesheet review shows "Site closed" instead of "No show" for those bookings.

## 0.7.0 - 2026-11-26
### Added
- Schedule, below Shifts: "Operating days and closures". Choose the days a site is open (every day by default), whether it closes on public holidays, and add dated closures (holiday, maintenance, makeover or other, with a reason). Same setting as the web app.

## 0.6.1 - 2026-11-26
### Changed
- My Tables, "orders waiting for you": redesigned. A header in the brand colour with a pulsing bell (still when reduced motion is on) and a count, then one tappable row per order showing the table, the order number, the item count and how long it has waited (amber after 5 minutes, oldest first). Replaces the flat box whose dark text was hard to read on a red brand colour.

## 0.6.0 - 2026-11-26
### Added
- Notification settings: attendance (with its three kinds), schedule, and people and sites switches for the roles that receive them.
- Quiet hours (three presets) and "Pause phone alerts" for 1 hour, 8 hours or until tomorrow, with "Resume now".
- Daily attendance summary (organisation admins and operations managers): choose when it arrives (12:00, 16:00, 18:00 or 20:00) and limit it to your own sites.
- "Where you get notifications": switch the notifications bell (in-app) and email on or off, next to push.

## 0.5.0 - 2026-11-25
### Added
- "Hourly rounds" notification setting.
### Changed
- Tapping a push alert, or Open on a notification, marks it read.
- "Rounds" notifications open the task screen.
- PDF report: same layout fixes as web (insight cap, full organisation names, no false "new").

## 0.4.0 - 2026-11-25
### Added
- Platform Notifications screen: **PDF report** button (A4 PDF with page footer, shared via the share sheet; `notificationReportHtml.ts`).

## 0.3.0 - 2026-11-25
### Added
- Maintenance Remind button and sheet, blocking reminder popup (ignore needs a reason), History indicators, reminder settings screen.

## 0.2.0 - 2026-11-25
### Added
- Roster draft bar with save/discard and one batched send per person.
- Platform Notifications screen (overview, people, roles, common, log, guard).

## 0.1.0 - baseline
- Starting point for this changelog.
