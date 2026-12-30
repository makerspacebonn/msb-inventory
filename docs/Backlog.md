# MSB Inventory Backlog

Open items. Completed items are moved to [BacklogArchive.md](./BacklogArchive.md).

## Architecture Improvements

Code consolidation and structural improvements identified via architectural review (2026-01-19).

### ARCH-012: Fix the bugs found in the code review ✅ COMPLETED 2026-12-13
**Priority:** High

**Description:**
A review of the whole code base against the code smells of refactoring.guru (2026-12-13) found bugs that members or admins can run into: data and its history can disagree, times are shown in the wrong time zone, dialogs and searches get stuck after an error, and a few server entry points skip the usual checks. They should be fixed before the larger clean-ups.

**Acceptance Criteria:**
- [x] Saving, moving or deleting an item or location and its changelog entry either both happen or neither does
- [x] A location restored by undo shows its fields correctly in the changelog
- [x] Times on the changelog, backup and home pages are Bonn time, on the server as in the browser
- [x] The login page's server steps check their input like every other server step
- [x] There is no unused public endpoint listing items
- [x] The "Nicht da" dialog stays open when saving fails, so the member can try again
- [x] The location search shows an error instead of searching forever when it fails
- [x] The label preview shows the label again after a label that didn't fit
- [x] Error messages shown at login and logout are German and meant for people, not technical texts
- [x] Failed end-to-end tests keep a trace to see what happened

**Implementation notes:**
- Item and location save, move and delete write the change and its changelog entry in one `db.transaction`; `e2e/tests/changelog-atomic.spec.ts` makes the changelog refuse marked entries with a database trigger
- `LocationRepository.restore` uses the drizzle insert with `overridingSystemValue()` instead of raw SQL, which returned database column names
- Changelog, backup and home page use `formatMoment`; tests run the browser in Tokyo time (`e2e/fixtures/bonnTime.ts`)
- `getAuthConfig` and `devLogin` moved to `authActions.ts` with `input(schema)`; a fitness test keeps `createServerFn` inside `src/actions`
- `/api/items` removed; login and SSO page show `LOGIN_FAILED` (`src/lib/loginErrors.ts`), logout uses `showError`
- `LabelPreview` keeps its canvas mounted while a problem is shown; not covered by a test, as e2e has no label printer
- Playwright keeps a trace for failed tests (`retain-on-failure`, video off: with no retries nothing was recorded)
- Also reported but not a bug: choosing the same photo twice in `MyCropper` works, as the file field is rebuilt after every crop

---

### ARCH-006: Provider-neutral login naming
**Priority:** Low

**Description:**
Single sign-on is named after Kanidm throughout the app (settings, login route, callback URL, code). The login itself is standard OIDC, so the naming ties the app to one provider without need. Neutral naming would make it clear that any OIDC provider can be used, and make switching providers easier.

**Acceptance Criteria:**
- [ ] Settings, routes and code use provider-neutral names
- [ ] The provider's display name on the login button is configurable
- [ ] Existing deployments keep working, or the migration steps are documented
- [ ] Setup documentation describes the generic OIDC configuration

---

### ARCH-007: Single level of abstraction ✅ COMPLETED 2026-12-14
**Priority:** Low

**Description:**
Some functions and components mix high-level steps with low-level details, for example a route that describes a workflow and also builds queries or formats data. Code where each function works on a single level of abstraction reads like a description of what happens, and the details sit in well-named helpers. The codebase should be reviewed against this principle and the places where it helps most improved.

**Acceptance Criteria:**
- [x] The places that mix levels of abstraction the most are identified
- [x] These places read as a sequence of named steps, with the details in helpers
- [x] The app works as before
- [x] The principle is documented in the development rules, so new code follows it

**Implementation notes:**
- Twelve places split into named steps: label PDF (`labelPdf.ts`, output byte-identical), AI request (`aiClient.ts`), stats chart (`components/stats/lineChart/*`), image route (`src/lib/imagePaths.ts`), `server.ts` static routes and start, location photo replace (`locationImageMarkers.ts`), location edit page (`components/location/edit/*`), locations page toolbar and add-image dialog, printers `DeviceCard` (`components/printers/*`, `printerStatusText.ts`), backup file name checks, `lendTogether`
- Login code reads users and accounts through `UserRepository`; `src/lib/auth.ts` left the data-access fitness test's allow-list
- The unsaved photo in the locations page's add-image dialog now resets when the dialog goes away (confirmed by Falk)
- Rule in `CLAUDE.md`, example in `docs/Development.md`

### ARCH-010: Catch problems before they are committed ✅ COMPLETED 2026-12-14
**Priority:** Low

**Description:**
Formatting and lint problems are only noticed when someone runs the checks by hand, and some classes of bugs (such as reading past the end of a list) are not reported by the type checker at all. Newly published package versions are installed right away, before the community has had a chance to spot a compromised release. These problems should be caught before code is committed or a dependency is installed.

**Acceptance Criteria:**
- [x] A commit with lint or formatting problems is stopped, with a message saying what to fix
- [x] Setting this up on a new clone takes one documented command
- [x] The type checker reports possibly missing values when reading from lists and maps
- [x] Package versions younger than one day are not installed
- [x] The app works as before

**Implementation notes:**
- `.githooks/pre-commit` runs `biome check --staged` and says how to fix; `bun install` turns it on (`prepare` sets `core.hooksPath`, skipped without git, e.g. in the Docker build). Documented in `docs/Development.md`
- `noUncheckedIndexedAccess` in `tsconfig.json`: 334 places fixed without non-null assertions; guards and destructuring in app code, `entryAt` (`src/lib/entryAt.ts`) for tables the code builds itself, `defined` for tests (`src/test/defined.ts`, `e2e/fixtures/defined.ts`). Former crashes on missing values (stats chart without days, breadcrumb out of range, a label without a slot) now skip or throw a named error
- `bunfig.toml` `minimumReleaseAge = 86400`: a version published the day before was refused (checked 2026-12-14); Renovate waits a day as well (`minimumReleaseAge` in `renovate.json`)

---

### ARCH-013: One way to report failures ✅ COMPLETED 2026-12-13
**Priority:** High

**Description:**
Older server steps answer a failure with a "did not work" result, some with English texts such as "Item not found"; newer ones raise the project's error. Each page handles both its own way, and some ignore a failed delete or move without a word. Members should always learn in German when something failed, and code should not have to guess which style a step uses. (Found in the code smell review, 2026-12-13.)

**Acceptance Criteria:**
- [x] Every server step reports a failure the same way, with a German message meant for people
- [x] No page ignores a failed save, move or delete; each shows what went wrong
- [x] Pages handle failures through one shared way instead of their own copies
- [x] A check stops new code from going back to the old style

**Implementation notes:**
- Item and location save, move and delete, backup delete and label printing throw `AppError`; `notFound(what)` in `src/lib/errors.ts` gives the German "… nicht gefunden"
- Undo returns `{ kind: "undone" }` or `{ kind: "blocked", conflictId }`; any other failure throws inside the transaction and rolls the whole undo back
- Pages catch failures with `showError` or the shared `useSaveAndReload`; the counting calls stay quiet on purpose
- The rule is in the doc comment of `errors.ts`; `serverFnMethods.test.ts` refuses `success: true|false` in actions
- New error code `PRINT_FAILED` for a printer that answered but couldn't print
- `e2e/tests/failures.spec.ts`: deleting what someone else already deleted

---

### ARCH-014: Changes and their history recorded in one place ✅ COMPLETED 2026-12-13
**Priority:** Medium

**Description:**
About twelve server steps repeat the same steps by hand: load the old state, change it, compare, write the changelog entry. ARCH-012 made them all write in one transaction, but each copy can still drift, for example in which fields count as changed. Adding a new kind of change should not mean copying this again. (Found in the code smell review, 2026-12-13.)

**Acceptance Criteria:**
- [x] Recording a change and its history is written once and used by items, locations and groups
- [x] Which fields changed is worked out the same way everywhere
- [x] A new kind of change needs no copy of the recording steps
- [x] The changelog shows the same entries as before

**Implementation notes:**
- `createTracked`, `updateTracked`, `deleteTracked` in `src/lib/trackedChanges.ts` (unit tests with an in-memory store); `updateTracked` takes a change function that decides from the current values and records the fields whose values changed (`diffFields`)
- `src/repositories/tracked.ts`: `tracked(kind, userId)` runs one change in its own transaction, `trackedIn(tx, kind, userId, groupId)` joins an open one (replacing a location photo)
- `src/repositories/entityStores.ts` holds each kind's storage, shared by recording and undo
- A fitness test in `serverFnMethods.test.ts` refuses `recordChange` in actions other than undo
- A new location's create entry now lists its image too (the old list checked a wrong field name)

---

### ARCH-015: Settings and fixed values defined once ✅ COMPLETED 2026-12-13
**Priority:** Medium

**Description:**
The storage folder is read in seven places in three different ways, the public address in four (only one strips a trailing slash), and the printer connection in two. The Bonn time zone, the image folders, the default lending days, role names and common error texts are each written down two to seven times. A change to one of them must be made everywhere, and a missed place shows up only in production. (Found in the code smell review, 2026-12-13.)

**Acceptance Criteria:**
- [x] Each setting is checked once at start and read from one typed place
- [x] Time zone, image folders, default lending days, roles and repeated messages each exist once
- [x] A missing or wrong setting stops the start with a clear list, as today

**Implementation notes:**
- `serverConfig()` in `src/lib/serverConfig.ts` reads the settings typed (public address without trailing slash, Kanidm, printer broker, email, link check hosts); `savedFolder(name)` builds paths under the save path. `settings.ts` still checks everything at start
- A fitness test in `serverConfig.test.ts` allows `process.env` only in the settings modules, `db.ts` and `server.ts`
- `src/lib/bonnTime.ts` holds the time zone and `bonnDay`; `IMAGE_FOLDERS`/`ImageFolder` live in `imageUrls.ts`, `ROLES`/`Role` in `roles.ts`
- `notLoggedIn()`, `aiNotConfigured()` and `LOCATION_CYCLE_MESSAGE` in `errors.ts`; the "Unterorte" toast on two label screens is left for ARCH-017

---

### ARCH-016: Keep shared building blocks in use, and remove dead code ✅ COMPLETED 2026-12-13
**Priority:** Medium

**Description:**
Most duplication found in the review bypasses something the project already has: image addresses, Bonn time formatting, saving with a reload, error messages, page titles, item thumbnails. Without a check, new code keeps copying instead of reusing. The review also found code nothing uses: server steps, data access methods, two unused database columns, login helpers in the tests and package scripts. (Found in the code smell review, 2026-12-13.)

**Acceptance Criteria:**
- [x] The test run fails when new code builds image addresses, formats dates, shows raw error texts or writes the page title by hand
- [x] Existing places that bypass the shared building blocks use them
- [x] Unused server steps, methods, columns, test helpers and scripts are removed
- [x] The app works as before

**Implementation notes:**
- `src/lib/buildingBlocks.test.ts` checks image addresses (`imageUrl`), date formatting (`bonnTime`, `formatMoment`, `lending`), raw `error.message` on screens, the site name (`pageTitle`, `titleHead` in `src/lib/pageTitle.ts`) and `router.invalidate()` outside `useSaveAndReload`; each names the files allowed to do it
- `useSaveAndReload` takes an optional failure text; the item page, the account page and the lending right switch use it
- `LocationWithImage` and `hasImage` in `src/app/types.ts`: marker and photo views only take a location that has a photo
- Migration `0014_drop_additional_info` drops the empty `additionalInfo` columns (see UX-057 for what they were probably meant for)
- Removed: `fetchRootLocations`, `fetchLocationChain`, `fetchChildLocations`, `fetchChangelogEntry`, `ItemImageDescription`, `userIdOf`, `findRecentItems`, `findByEntity`, the UI login helpers in `auth.fixture.ts`, the `flip` option of the crop, and the `db:migrate`, `test:e2e:ui`, `test:e2e:seed` scripts
- Item thumbnails are left for ARCH-017

---

### ARCH-017: Shared building blocks for repeated screens ✅ COMPLETED 2026-12-13
**Priority:** Medium

**Description:**
The same screen pieces exist in several versions that look and behave slightly differently: about ten "are you sure?" dialogs, three searches with different handling of slow or failed answers, several item and location thumbnails with different placeholders, about seven ways to show a marker on a photo, and two ways to show the way to a place. Members see small inconsistencies, and a fix in one copy misses the others. (Found in the code smell review, 2026-12-13.)

**Acceptance Criteria:**
- [x] All confirm dialogs look and behave the same, including while busy
- [x] All searches handle slow, outdated and failed answers the same way
- [x] Item and location thumbnails and their placeholders look the same everywhere
- [x] Markers on photos and the way to a place look the same on item and location pages
- [x] The app works as before for keyboard and screen reader users

**Implementation notes:**
- `components/ConfirmDialog.tsx`: stays open and locked while its action runs, closes when done, stays open when the action returns false; used by all eleven confirm dialogs (`e2e/tests/failures.spec.ts` checks busy and failure)
- `src/hooks/useSearch.ts` with `components/SearchStatus.tsx`: pause before searching, newest answer only, failures shown, earlier results kept until new ones arrive; used by the header, location and label searches
- `components/Thumb.tsx`: small, medium and tile thumbnails with one placeholder per kind (package for items, pin for locations)
- Every position on a photo uses `MarkerRing`, also while placing one
- The location page shows its way with the item page's `WayThere`/`WholeWay` ("Weg zu diesem Ort"); `LocationPathPhotos` and `LocationComponent` are gone
- The location delete dialog no longer claims it can't be undone

---

### ARCH-018: Split the largest parts of the code ✅ COMPLETED 2026-12-14
**Priority:** Low

**Description:**
A few parts are much larger than the rest and mix many jobs: the add-item form (one component of about 670 lines), the changelog page with its untested word comparison, the lending rules module, label printing, backup restore and replacing a location photo. They are hard to read and risky to change, and their logic can't be tested on its own. Related: ARCH-007. (Found in the code smell review, 2026-12-13.)

**Acceptance Criteria:**
- [x] Each of these parts reads as a sequence of named steps
- [x] Logic that doesn't need the screen or the database (word comparison, submit steps, label mapping, lending rules) has its own unit tests
- [x] The word comparison is checked by property tests: applying it gives back both texts
- [x] The answer from a label printer is checked before it is used
- [x] The app works as before

**Implementation notes:**
- Add-item form: `add.tsx` 761 → 278 lines; field parts in `components/item/add/`, hooks (`useAiSuggestions`, `useSimilarItems`, `usePhotoAnalysis`, `useItemFormChoices`), submit steps in `src/lib/itemSubmit.ts`
- Changelog: `changelog.tsx` 812 → 441; `components/changelog/ValueDiff.tsx` (list, word and old/new views), `src/lib/changelogDiff.ts` with property tests (fast-check, new dev dependency): the parts give back both texts; same output as the old comparison on 10,000 random pairs
- Lending rules: `src/lib/lending.ts` re-exports eight modules in `src/lib/lending/`; 162 tests incl. daylight-saving changes and property tests, also passing against the old code
- Label page: `labels.tsx` 610 → 56, four steps in `components/labels/`, mapping in `src/lib/labelSheetPrint.ts`; stored sheet settings are checked (damaged ones fall back to the defaults)
- Backup restore: `BackupRepository.replaceAll` reads as named steps; which lendings come back is `src/lib/backupLendings.ts`
- Location photo: `ReplaceImageSteps.tsx` 576 → 98, steps in `components/location/replaceImage/`, a step union and reducer in `src/lib/replaceImageFlow.ts`
- Printer answers: `src/lib/printerMessages.ts` checks MQTT messages with schemas before the monitor uses them

---

### ARCH-019: Data access in one place, with exact types ✅ COMPLETED 2026-12-14
**Priority:** Low

**Description:**
Some server steps query tables directly instead of through the data access layer, and some data access code holds rules that belong elsewhere. The changelog stores what kind of thing and change an entry is as free text, so the code needs about eleven unchecked casts. Searching locations runs one query per parent of every result, which gets slower with deep location trees. (Found in the code smell review, 2026-12-13.)

**Acceptance Criteria:**
- [x] All database access goes through the data access layer
- [x] The database only accepts known kinds of changelog entries, and the code needs no casts for them
- [x] Location search runs a fixed number of queries, however deep the locations are
- [x] The app works as before

**Implementation notes:**
- Queries moved into repositories: label names (`ItemRepository.findNames`), the admin check and session cleanup (`UserRepository`), backup and restore (new `BackupRepository`), maintenance tasks (`src/repositories/maintenance.ts`); `scripts/dataAccess.test.ts` fails on a query outside `src/repositories` (better-auth's adapter in `auth.ts` excepted)
- Changelog kinds: `ENTITY_TYPES`/`CHANGE_TYPES` in the schema with a check constraint (migration 0023) and a compile-time completeness check against the types; the kind casts are gone. The schema imports only types from the app: the image migrates with `src/drizzle` alone (the gate's e2e start caught it)
- Location search and the MCP location views: two queries via the location tree (`searchWithPaths`, `findPaths`); `findChainForId` is one recursive query plus one fetch. Same paths as before for all 136 dev locations

---

### TEST-002: End-to-end tests that are short and independent ✅ COMPLETED 2026-12-13
**Priority:** Medium

**Description:**
Creating an item through the app is written out in about twelve test files, several other steps in two to four. Tests use seed records by bare numbers, two test files share prepared users, a few checks can pass without checking anything, and the phone screen size is written out about 25 times. Tests are harder to read than needed, break together when the seed changes, and can affect each other. (Found in the code smell review, 2026-12-13.)

**Acceptance Criteria:**
- [x] Common steps (create an item or location, open a menu, search) exist once for all tests
- [x] Seed records are used by name, not by bare number
- [x] No test depends on users or data another test changes
- [x] No check can pass without checking something
- [x] The tests take no longer than before

**Implementation notes:**
- Shared steps in `e2e/fixtures/`: `records.ts` (`addItem`, `addLocation`, `aMember`, `seededItem`/`seededLocation` and their pages), `app.ts` (`createItemInApp`, `searchFor`, `itemLink`, `openMenu`), `devices.ts` (`PHONE`, `SMALL_PHONE`, `COMPUTER`); about 290 lines of copies removed
- Seed records are looked up by name everywhere, no bare ids
- The four seeded label sheet users are gone; tests of what belongs to a user use the new `memberPage`/`member` fixtures, a member of the test's own; no test lends to the shared test user any more
- Silent checks fixed: the location image helper no longer clicks only if visible, the view count waits for its list
- Run time unchanged: 1.8 to 2.1 min against 1.9 min before
- `e2e/README.md` points to the shared steps

---

## UX Improvements

User experience enhancements for common workflows.

### UX-007: Filter items without a location ✅ COMPLETED 2026-12-06
**Priority:** Medium

**Description:**
Items without a location are hard to find in the inventory. The item list should offer a filter that shows only items without a location, so they can be located and sorted in.

**Acceptance Criteria:**
- [x] The item list can be filtered to items without a location
- [x] The filter can be combined with the search
- [x] From the filtered list, a location can be assigned to an item easily

**Implementation notes:**
- The filter is part of the search query like `cat:` and `tag:`: `ohne:ort` (`src/lib/searchQuery.ts`, `ItemRepository.search`), so it combines with text, categories and tags and can be linked
- "Ohne Ort" above the item list and the search results turns it on; a filter chip removes it. A new search from the header starts without filters, as before
- "Ort zuweisen" below each filtered item (logged-in users) opens the location picker with the list's search in `?list=`, so choosing or cancelling returns to the same list

---

### UX-010: Filter items by photo ✅ COMPLETED 2026-12-16
**Priority:** Low

**Description:**
Items without a photo are hard to recognize and should be completed over time. The item list should offer a filter for items with or without a photo.

**Acceptance Criteria:**
- [x] The item list can be filtered to items without a photo (Falk, 2026-12-16: "with a photo" isn't needed)
- [x] The filter can be combined with the search and other filters
- [x] From the filtered list, a photo can be added to an item easily

**Implementation notes:**
- Search term `ohne:bild` (`withoutPhoto` flag in `searchQuery.ts`); SQL `coalesce(image_path, '') = ''`; counted in `searchFacets` and `overallFacets`, offered under Zustand in "Mehr…"
- Logged-in members get "Foto hinzufügen" per row; it opens `/items/add?itemId=…&list=…`, and saving returns to that list
- e2e: `without-photo.spec.ts`

---

### UX-016: Report an item as missing ✅ COMPLETED 2026-12-06
**Priority:** Medium

**Description:**
Users regularly go to an item's location and find it isn't there. Today there's no way to tell the inventory, so the next person runs into the same problem. An item should have a "Nicht da" button so the wrong location becomes visible and can be fixed.

**Acceptance Criteria:**
- [x] An item can be reported as not found at its location with one click
- [x] The item's page shows that it was reported missing, and when
- [x] Items reported missing can be listed, so someone can look for them
- [x] The report goes away when the item gets a location again or someone confirms it's back

**Implementation notes:**
- `items.missing_since` (migration 0002) holds when the item was reported; null means it's at its location. `setItemMissing` sets and clears it for logged-in users, with a changelog entry; repeated reports keep the first date
- "Nicht da", and once reported the notice with "Wieder da" and "Woanders", are in `components/item/ItemMissing.tsx`. Visitors see the notice without the buttons
- Choosing a location, even the same one, ends the report; removing the location keeps it
- `ist:vermisst` in the search query lists missing items, as an on/off filter next to `ohne:ort` (`src/lib/searchQuery.ts`); item tiles show "Vermisst"
- Undo turns the dates saved as text in the changelog back into dates (`src/lib/itemDates.ts`)

---

### UX-017: Report an item as used up ✅ COMPLETED 2026-12-12
**Priority:** Medium

**Description:**
Consumables (glue, filament, screws, …) run out, and nobody notices until the next person needs them. An item should have a button so users can report it as used up and it can be refilled or reordered.

**Acceptance Criteria:**
- [x] An item can be marked as a consumable; only consumables can be reported as used up (added 2026-12-12)
- [x] An item can be reported as used up with one click
- [x] The item's page shows that it's used up, and when it was reported
- [x] Used-up items can be listed, e.g. as a shopping list
- [x] The report can be removed once the item is refilled

**Implementation notes:**
- `items.consumable` and `items.used_up_since` (migration 0004): the checkbox "Verbrauchsmaterial" in the item form sets the first; `setItemUsedUp` sets and clears the date for logged-in users, with a changelog entry, as `setItemMissing` does (UX-016). Unticking "Verbrauchsmaterial" clears an open report
- "Nachbestellen", and once reported the notice "Leer" with "Wieder aufgefüllt", are in `components/item/ItemUsedUp.tsx`. Visitors see the notice without the button
- `ist:leer` in the search query lists used-up items, as an on/off filter next to `ist:vermisst`; item tiles show "Leer". A real shopping list is STOCK-002
- The AI analysis answers `verbrauchsmaterial` (`src/lib/aiItemPrompt.ts`); when true, the form suggests ticking "Verbrauchsmaterial". Not yet tried with a real model

---

### UX-018: Group identical items in the search
**Priority:** Low

**Description:**
Some things exist several times, e.g. five identical sewing machines. Each one should keep its own item (and label), but a search shouldn't list five identical entries. Identical items should appear once in the search, with a way to see the individual items of the group.

**Acceptance Criteria:**
- [ ] Identical items can be marked as belonging together
- [ ] A search shows a group of identical items as one entry, with the number of items
- [ ] From that entry, the individual items and their locations can be opened
- [ ] Each item in a group keeps its own page and label

**Open Questions:**
- What makes items "identical": set by hand, or detected (e.g. same name, manufacturer and model)?
- Is the group its own page with shared photo and description, or just a view on the items?
- Where else should groups appear besides the search (item list, location pages)?

---

### UX-020: Suggest possible duplicates when adding an item ✅ COMPLETED 2026-12-04
**Priority:** Medium

**Description:**
Items are sometimes added twice because nobody knows one already exists. When adding a new item, similar items already in the inventory should be shown, so the user can open the existing item instead of creating a duplicate.

**Acceptance Criteria:**
- [x] While adding an item, similar existing items are shown (e.g. based on the photo or the entered name)
- [x] Each suggestion can be recognized at a glance (photo, name, location)
- [x] The user can open a suggested item instead of creating a new one
- [x] The user can ignore the suggestions and create the item anyway
- [x] No suggestions are shown when nothing similar exists

**Implementation notes:**
- "Ist es eins von diesen?" opens after the AI analysis and when going on to the location; tapping an item opens it, "Keins davon" goes on, and items already shown don't open the dialog again (`components/item/SimilarItemsDialog.tsx`)
- Score: the photo search's score on the AI description plus 4 × name similarity (`src/lib/similarItems.ts`); shown from 5 with a photo, 2.4 by name only, at most 12
- Thresholds measured on the real inventory (backup 2026-12-04, 377 items, 52 real Gemini descriptions): with a photo the twin was suggested for 22 of 26 items; the numbers are in the code comment
- E2E items are named with a random token (`e2e/fixtures/names.ts`): timestamps of parallel tests look alike and opened the dialog

---

### PRINT-004: Keep the label printer status ✅ COMPLETED 2026-12-14
**Priority:** Low

**Description:**
The server only knows a label printer's status from the messages it receives while running. After a restart of the app, the status is unknown until the printer reports again. The last known status of the printers and of the connection should be kept, so it is shown right away after a restart.

**Acceptance Criteria:**
- [x] The last known status of each label printer is kept across restarts
- [x] The state of the connection to the message broker is kept as well
- [x] A kept status shows how old it is, so an outdated one isn't taken as current

**Implementation notes:**
- New table `label_printer_memory` (migration 0022): one row per device (last status, connection events, print results) and one for the broker (last connected, last error and when); written on every message, read back through schemas at start (`src/lib/labelPrinterMemory.ts`, `LabelPrinterMemoryRepository`); a status received since the restart wins
- `/printers` shows a kept device as before with "Offline" and "Letzte Statusmeldung vor …"; the broker shows "zuletzt verbunden vor …" while not connected and the age of a kept error; ages of two days or more read "vor N Tagen"
- Left out of backups (`EXCLUDED_TABLES`): a cache the printers refill. Checked by restarting the dev server with a kept test device

---

### PRINT-001: Choose the label printer ✅ COMPLETED 2026-12-03
**Priority:** Low

**Description:**
The app already shows the status of every label printer, but labels are always sent to one fixed printer. With more than one printer in the space, users should be able to choose which printer prints their label.

**Acceptance Criteria:**
- [x] When printing a label, the user can choose among the available printers
- [x] Printers that are offline can't be chosen, or are clearly marked
- [x] With only one printer, printing works without an extra step
- [x] The last used printer is preselected

**Implementation notes:**
- Printers come from the status monitor (`+/status`); a device's `printers` map lists several printers, without it the device counts as one printer (`src/lib/labelPrinterTargets.ts`)
- Jobs go to `{device}/print`, or `{device}/print/{printerId}` for a listed printer; the result is matched on `printId` in `{device}/result`. Contract agreed with the firmware in LabelPrinter-esp `Plans/multi-printer-ble.md`
- The server only prints to printers the monitor has seen; device and printer ids must match `^[A-Za-z0-9_-]{1,64}$`
- The last used printer is kept per browser (localStorage)
- Verified on `labelprinter_horst` (P21) with release 0.4.0

---

### PRINT-005: Warn when the printer battery is low ✅ COMPLETED 2026-12-13
**Priority:** Low

**Description:**
A label printer with an empty battery stops printing, and it is only noticed when a label doesn't come out. Users should see early that a printer's battery is running low, so it can be charged before it is needed.

**Acceptance Criteria:**
- [x] The printer status shows the battery level, where the printer reports it
- [x] A low battery is clearly marked as a warning
- [x] When printing on a printer with a low battery, the user sees the warning

**Implementation notes:**
- Below 30 % (Falk's choice, `LOW_BATTERY_PERCENT`, `isBatteryLow`, `batteryNote` in `labelPrinterTargets.ts`) a battery is low; unknown isn't low. The firmware leaves out the battery of a disconnected printer
- `/printers` shows "25 %, bald laden" with an orange icon; the printer choice notes "Akku 25 %, fast leer", and for the chosen printer `LowBatteryWarning` says to charge it soon; printing still works
- First component test of the app (`components/LabelPrinterChoice.test.tsx`, happy-dom per file); not checked on a real printer, none was online

---

### PRINT-006: Know the loaded label size ✅ COMPLETED 2026-12-13
**Priority:** Low

**Description:**
A label printer can be loaded with different label rolls. If the app doesn't know which size is loaded, labels can come out cut off or wrongly placed. The printer should report the loaded label size, so labels fit the roll without anyone having to set it.

**Acceptance Criteria:**
- [x] The printer status shows the loaded label size, where the printer reports it
- [x] Labels are laid out for the loaded size
- [x] When the size is unknown or not supported, the user is told before printing

**Implementation notes:**
- Already built with PRINT-001 and PRINT-008, checked against the criteria on 2026-12-13, no new code: the firmware (LabelPrinter-esp) reports each printer's roll as `label` (mm, px, dpi) once it knows it; `/printers` shows it as "Etikettenrolle"; labels are rendered for the reported pixel size (`renderLabel`, golden files in `labelBitmap.test.ts`)
- Unknown size: the printer can't be chosen, with the note "Etikettengröße unbekannt" (`canPrint`, test "skips a printer whose label size is not known yet"); unsupported size: the preview says "Das Label passt nicht auf das eingelegte Etikett." before printing (`printJob.test.ts` "refuses a label size the layout can't fill")

---

### PRINT-008: Labels are laid out by the app ✅ COMPLETED 2026-12-03
**Priority:** Medium

**Description:**
The label layout (QR code, name, ID) is built into the printer firmware. Changing it means reflashing the printer, and a new printer model like the PM270 has no layout at all. The app should lay out the label itself and send the finished label to the printer, so layouts can change with an app release and every printer model can print. Users should see what will be printed before they print it.

**Acceptance Criteria:**
- [x] Labels print on both the P21 and the PM270, fitting each printer's label
- [x] The print dialog shows a preview that matches the printed label
- [x] The label still shows the QR code, the name and the ID, and the QR code scans from the printed label
- [x] Long names are shortened so they stay readable instead of being cut off
- [x] Printers that don't report their label size yet keep printing as before
- [x] A label that doesn't fit the loaded printer is refused with a clear message instead of printing wrongly

**Implementation notes:**
- `src/lib/labelRender/labelBitmap.ts` renders a 1-bit bitmap (0 = black, MSB leftmost) from the size in `status.printers.<id>.label.widthPx/heightPx`, read again for every job; the same pure function draws the dialog preview, so preview and print are the same pixels
- Font (5×7), logo and QR settings (one segment, ECC M, version ≥ 3) are ported from the firmware; the P21 layout matches the firmware's reference bitmap pixel for pixel (golden test `p21-firmware-96x284.b64`)
- Narrow labels (P21): firmware layout; on the untagged 14 × 30 mm roll (reported as 96 × 216 after 24 rows of firmware padding) tighter spacing fits QR code, ID, 4 name lines and the logo. Wide labels (PM270): QR code left, text right, logo under the QR code on 30 mm labels
- Without px sizes the old `{link, name, id}` job is sent; jobs over 16 KB (the firmware's MQTT buffer) or for sizes the layout can't fill are refused; only connected printers get jobs
- Verified on paper on `labelprinter_horst` with release 0.5.1 (P21 30 and 40 mm, PM270)

---

### PRINT-009: Readable labels on larger rolls ✅ COMPLETED 2026-12-27
**Priority:** Low

**Description:**
Labels use one small pixel font and a small logo on every roll. On larger labels, such as the PM270's 54 × 30 mm, the text looks coarse and blocky and the logo stays small, although there is room for both. Larger labels should use their space: text that looks clean and is easy to read from a distance, and a logo that is clearly visible.

**Acceptance Criteria:**
- [x] On larger labels the ID and name use a smoother font that reads well at larger sizes
- [x] The logo grows with the label and stays crisp when printed
- [x] Small labels (the P21's 14 mm wide rolls) keep their current look
- [x] The preview still matches the printed label exactly
- [x] German umlauts and ß print correctly in the new font

**Implementation notes:**
- Wide labels from 170 px height (`tallLabel.ts`): QR code at 5 dots per module (18 mm on the PM270, was 14.5 mm) with 4 modules of white beside it, ID and name in IBM Plex Sans, the styleguide's line logo across the bottom in the largest of three widths that fits
- Font and logo are drawn as pixels ahead of time by `scripts/label-assets/generate.py` into `labelAssets.gen.ts`, so preview and print stay the same pixels
- Characters the font lacks (e.g. emojis) print as "?"; up to 4 name lines on the PM270, then "…"
- The P21 labels and the PM270's 11 mm strip are unchanged, pixel for pixel (golden files). Tests scan the QR code from the bitmap; not yet checked on paper

---

### PRINT-007: Print list on every device ✅ COMPLETED 2026-11-27
**Priority:** Low

**Description:**
The list of items and locations collected for a label sheet, and the next free label, are only kept on the device where they were collected. Someone who collects labels on the phone while walking through the space can't print them from the computer. The print list should belong to the logged-in user and be available on every device they use.

**Acceptance Criteria:**
- [x] Items and locations collected on one device show up in the print list on another device of the same user
- [x] The next free label suggested for a sheet is the same on all devices
- [x] Clearing the list on one device clears it everywhere
- [x] Users only see their own print list


**Implementation notes:**
- The sheet (entries, collecting, next free label per sheet type) is one JSON row per user in `label_sheets`; `applyLabelSheetChange` (`src/lib/labelSheetState.ts`) is applied on the client at once and on the server under a row lock (`LabelSheetRepository`)
- Reloaded when the tab becomes visible again; a list kept in the browser is moved to the server once
- Sheet type and printer correction stay per device; `label_sheets` is not backed up (working state)
- E2E: label tests use their own seeded users; a phone and a computer share one list
---

### UX-031: Crop the photo for the photo search ✅ COMPLETED 2026-12-04
**Priority:** Medium

**Description:**
A photo taken for the search often shows more than the item that's being looked for: the table, other things, the hand holding it. Everything on the photo influences the search. Being able to crop the photo to the item, like when adding an item, should make the search find the right item more often.

**Acceptance Criteria:**
- [x] The photo for the search can be cropped before searching
- [x] Cropping works the same way as for item pictures
- [x] Searching with the whole photo stays possible with one tap (changed 2026-12-04 from "without an extra step": cropping first is the more common case)

**Implementation notes:**
- A chosen photo opens the item pictures' crop dialog first (`CropDialog` with `onUseWhole`): "Nutzen" searches the crop, "Ganzes Foto" the whole photo; "Ausschnitt" next to the search photo crops again
- The crop is cut from the original photo, the whole photo is sent compressed to 1024 px (`src/routes/items/photo.tsx`)
- E2E tells crop and whole photo apart by width: zooming in keeps the photo's scale, so the crop is narrower

---

### UX-032: Light mode ✅ COMPLETED 2026-12-04
**Priority:** Low

**Description:**
The app is always dark. In bright rooms, such as the workshop in daylight, or for people who prefer it, a light look is easier to read. The app should offer a light mode as well.

**Acceptance Criteria:**
- [x] The app has a light and a dark look
- [x] By default it follows the device's setting
- [x] Users can switch between light and dark, and the choice is remembered
- [x] All pages, including charts and location images with markers, are readable in both

**Implementation notes:**
- `src/lib/theme.ts`: choice (`system`/`light`/`dark`) in localStorage per device, class `dark` on `<html>`. An inline script (`ScriptOnce` in `__root.tsx`) applies it before the first paint; a unit test checks it agrees with `resolveTheme`. A small store (`useThemeChoice`) follows the menu, other tabs and device changes, and re-applies on hydration for changes made while loading
- Switch "Darstellung" (Auto/Hell/Dunkel) in the site menu (`components/header/ThemeSwitch.tsx`)
- The app bar keeps the dark roles in both modes (`dark` on `<header>`); the search results opened from it follow the page again (`seitenfarben` in `styles.css`)
- Activity chart colours and hairlines are per-mode CSS variables (`--chart-create/update/delete/grid/baseline`); light values at least 3:1 against the page, green and red apart in lightness for deuteranopia
- `next-themes` removed: its inline script trips React 19, `ScriptOnce` does the same job

---

### UX-033: Notice when the login has ended ✅ COMPLETED 2026-12-08
**Priority:** Medium

**Description:**
When the login has expired, pages that are already open still show the editing options. It only becomes clear on saving, when the change fails with an error and the input may be lost. Users should notice early that they are logged out, and not lose what they entered.

**Acceptance Criteria:**
- [x] When the login has ended, the open page shows it without a reload
- [x] Editing options are not offered while logged out
- [x] Logging in again is one step away and returns to the same page
- [x] Input that could not be saved because of the logout is not lost

**Implementation notes:**
- `AuthContext` sets `loginEnded` when the session is gone without logging out here, and `LoginEndedDialog` covers the page. Until the user decides, `isLoggedIn` stays as it was, so forms, photos and open dialogs below are kept
- Noticed by a timer on the session's expiry (`src/lib/sessionCheck.ts`), when the tab becomes visible again (better-auth), and when a server function answers `UNAUTHORIZED` (`errorMiddleware`). No polling, as that would keep a forgotten tab logged in
- The login opens in a second tab, ends at `/login/done`, tells the first tab and closes itself. If the browser refuses that, the page asks to close the tab
- `/login?redirect=…` returns to the page the user came from; only paths of the app are accepted (`src/lib/loginReturn.ts`)
- The e2e tests run without the login service; logging in again through Kanidm was checked in production on 2026-12-08

---

### UX-034: Clear message when a photo or entry is too large ✅ COMPLETED 2026-12-08
**Priority:** Medium

**Description:**
When a photo or other data is too large to be saved, the save fails without a message the user can understand, or without any message at all. The user doesn't know what went wrong or what to do, and may lose what they entered. A too-large upload should be stopped with a clear message.

**Acceptance Criteria:**
- [x] When a photo or entry is too large, the user sees a message saying so and what to do
- [x] The rest of the input is kept, so only the too-large part has to be changed
- [x] The message appears on all devices, including phones
- [x] Where the app can make a photo smaller on its own, it does so instead of failing

**Implementation notes:**
- `fetchWithinLimit` (`src/lib/requestSize.ts`) is the browser's `fetch` for all server functions: requests over 10 MB aren't sent, and a 413 from the proxy becomes an `AppError` with the code `TOO_LARGE`
- Creating and editing a location and adding its image now show failed saves. After `TOO_LARGE`, the location picker and the marker step return to the form with its input and photo
- Text limits in `src/lib/textLimits.ts`: 500 characters for one-line fields, 50,000 for descriptions and "Weitere Infos". The item form shows them at the field and scrolls there; locations are checked on the server
- `getCroppedImg` draws straight into the small result instead of a canvas of the photo's full size, which iOS leaves empty above 16.7 megapixels (simulated in the e2e test, checked on an iPhone with 48 megapixels, 2026-12-08)
- A photo the browser can't open closes the crop dialog with a message

---

### UX-035: Text large enough to read ✅ COMPLETED 2026-12-08
**Priority:** Medium

**Description:**
Much of the app's secondary text (locations, counts, dates, hints) is smaller than the MakerSpace styleguide allows, which makes it hard to read, especially on phones and for people with weaker eyesight. Text in input fields is also smaller than the styleguide asks for, and on iPhones a small field font makes the page zoom in when the field is tapped. All text should meet the styleguide's minimum sizes.

**Acceptance Criteria:**
- [x] No text in the app is smaller than the styleguide's minimum size
- [x] Text in input fields has the size the styleguide asks for, and tapping a field on an iPhone doesn't zoom the page
- [x] Pages still fit on a 375 px wide screen without horizontal scrolling
- [x] Hierarchy stays clear: secondary text still looks secondary

**Implementation notes:**
- Styleguide: small text at least 14 px, text in fields 16 px. `text-xs` is removed from the theme (`src/styles.css`), so it can't come back
- Secondary text is set apart by its colour and weight, no longer by a smaller size
- In the changelog on phones, when and who are below the name
- Measured on 19 pages at 375 and 1280 px, and in the menu, search and item form at 375 px (`e2e/tests/sizes.spec.ts`). On an iPhone, tapping a field doesn't zoom the page (checked 2026-12-08)

---

### UX-036: Buttons and fields easy to tap ✅ COMPLETED 2026-12-08
**Priority:** Medium

**Description:**
Buttons and input fields are smaller than the touch size the MakerSpace styleguide asks for. In the workshop, often with gloves or dirty hands, small targets are easy to miss. Buttons, fields and other controls should be at least as large as the styleguide's touch size.

**Acceptance Criteria:**
- [x] Buttons, input fields and other controls are at least the styleguide's touch size
- [x] Icon-only buttons have the same touch area, even if the icon is small
- [x] Controls placed close together can still be tapped without hitting the neighbour
- [x] Pages still fit on a 375 px wide screen

**Implementation notes:**
- Styleguide: buttons and fields 44 px high, icon buttons 44 x 44 px; on computers, too
- Tags, paths and some small links keep their look and get a larger invisible area with the `touch-area` utility (`src/styles.css`)
- `tooSmall` (`e2e/fixtures/sizes.ts`) tries out what a finger would hit around the middle of each control, so it also finds neighbours that cover each other. Links within a sentence are left out
- Not measured: the steps for replacing a location's image

---

### UX-037: Styleguide colours for changelog and statistics ✅ COMPLETED 2026-12-14
**Priority:** Low

**Description:**
The changelog and statistics pages still use their own green, blue and red, not the colours of the MakerSpace styleguide. That scheme was chosen so that people with colour blindness can tell added, changed and deleted apart. These pages should use the styleguide's colours, while staying just as easy to tell apart.

**Acceptance Criteria:**
- [x] Changelog and statistics use colours from the styleguide
- [x] Added, changed and deleted can still be told apart with the common kinds of colour blindness
- [x] The meaning is not shown by colour alone
- [x] All text meets the styleguide's contrast requirements

**Implementation notes:**
- Added, changed, deleted use the styleguide's status roles: green (`--text-gruen`/`--fond-gruen`), MINT-Blau (`--text-blau`/`--fond-mint`, new `info` colour) and red (`--text-rot`/`--fond-rot`); a highlighted changelog entry uses the selection green
- Chart lines: same text colours, plus solid, dashed and dotted lines (legend shows the pattern); grid and baseline use `--linie` and `--feld-rand`
- Checked 2026-12-14: text on its background ≥ 4.8:1, lines ≥ 5:1 against the page, both modes. Machado simulation: green and red are nearly the same for deuteranopia (ΔE ≈ 8), so the patterns and the +/−/~ signs and words carry the meaning

---

### UX-038: Finish the styleguide look ✅ COMPLETED 2026-12-14
**Priority:** Low

**Description:**
After the switch to the MakerSpace styleguide, a few parts still look like the old design: the search field in the header doesn't match the styleguide's app bar, and cards and menus cast soft shadows on the dark background, which the styleguide doesn't use. These details should match the styleguide so the app looks consistent.

**Acceptance Criteria:**
- [x] The header search field looks like the styleguide's app bar field
- [x] Surfaces on the dark background are set apart the way the styleguide describes, not with soft shadows
- [x] Menus and dialogs are still clearly separated from the page behind them

**Implementation notes:**
- Header search uses the app bar field roles (`--leiste-feld`, `--leiste-linie`, `--leiste-text`, `--leiste-leise`); focus in the app bar is Markengrün (`--leiste-fokus`), what opens from it focuses like the page
- Dark mode: one unlayered rule in `src/styles.css` sets `--tw-shadow` to none for the whole page and the app bar, so no component brings shadows back; rings stay. Light mode keeps its soft shadows
- Dialogs, search results and the location loading hint use `bg-floating` (`--vorn`): the page colour in light mode, card brightness (Tannenschwarz) in dark mode, with a line. Tanne hell was not used, because hover and secondary buttons already use it (Falk: card brightness is fine)

---

### UX-039: Group items that belong together ✅ COMPLETED 2026-12-12
**Priority:** Low

**Description:**
Some items only make sense together: a soldering station with its power supply and tips, a battery type that fits many tools of one system. Today nothing in the inventory shows that, so whoever finds one part can't find the others. Items should be put into named groups, and an item can be in several groups. A **set** belongs together physically and should be kept together; a **system** is parts that fit each other but are stored in different places.

**Acceptance Criteria:**
- [x] Logged-in users can create a group with a name and its kind (set or system), and add items to it or remove them
- [x] An item can be in several groups
- [x] The item page shows its groups with the other members, each with photo and location, and opens them
- [x] For a set, the item page points out members that are stored somewhere else than the others
- [x] A group has its own page that lists all members with their locations
- [x] Search results show which groups an item is in, linking to the group page
- [x] Deleting an item removes it from its groups; a group can be renamed and deleted
- [x] Changes to groups are traceable in the changelog

**Open Questions:**
- Does a group need a photo or description of its own?
- Should lending a set (Lending) offer to lend the whole set?

**Implementation notes:**
- `item_groups` (name, kind `set`/`system`) and `item_group_members` (migration 0005); deleting an item or group removes its memberships through the foreign keys. `ItemGroupRepository` reads a group with `memberIds`, which is also its changelog snapshot, so undo uses the same store as items and locations (entity type `itemGroup`)
- Item page: `components/group/ItemGroups.tsx`, below the location; items are added on their own page ("Zu Gruppe hinzufügen": pick a group by name or create one). Group page `/groups/$groupId` with rename, kind, remove and delete
- "Stored somewhere else" (`setPlacement`, `src/lib/itemGroups.ts`): the location most members of a set share; members elsewhere or without a location are flagged. Without a single such place the set is marked as spread
- Search results (`searchItems`) carry the item's groups; tiles link to them
- Backups include both tables (format v5); older backups restore without groups
- Not done: undoing an item's deletion doesn't put it back into its groups; the changelog shows members as item numbers

---

### UX-040: Items land where the user chose ✅ COMPLETED 2026-12-08
**Priority:** Medium

**Description:**
When placing an item, tapping a sublocation takes a moment to open it. Until it has opened, "Hier ablegen" still belongs to the location before, so a quick tap (or a slow connection) puts the item one level too high, without the user noticing. The button should always place the item where the user sees themselves.

**Acceptance Criteria:**
- [x] While a tapped location is still opening, the user can see that it is loading
- [x] "Hier ablegen" can't place the item in the previous location while the next one is opening
- [x] The same holds when moving a location into another one
- [x] On a fast connection nothing feels slower than before

**Implementation notes:**
- `useOpenLocation` (`src/hooks/useOpenLocation.ts`) marks a location as opening from the tap until it is shown; only the latest tap counts. When changing an item's location, the router's location is compared with the loaded one instead
- Meanwhile "Hier ablegen", "Auf oberster Ebene ablegen" and "Neue Location" are disabled, also while a recently used location is checked. The hint "Ort wird geöffnet" and the dimmed buttons appear after 200 ms, so nothing flickers on a fast connection
- When moving a location, going back to the form while a location is opening is no longer undone by the late answer
- Same kind of problem in the tag picker: suggestions are now filtered in the browser at once, so rows don't move away under a tap when the server answers
- E2E: `location-opening.spec.ts` holds the server's answers back

---

### UX-041: Early typing isn't lost ✅ COMPLETED 2026-12-08
**Priority:** Medium

**Description:**
On a slow device or connection, the form for an item is visible before the page has fully started. What is typed in that time disappears without a message, and the user has to notice it and type it again. What the user enters should stay, no matter how early they start.

**Acceptance Criteria:**
- [x] Text typed as soon as the form is visible is still there once the page has started
- [x] The same holds for the other forms in the app
- [x] The form doesn't appear later than before

**Implementation notes:**
- `useEarlyInput` (`src/hooks/useEarlyInput.ts`), used by `Input` and `Textarea`, passes text typed before React took over to the field's `onChange`
- A small script in the page head remembers what is typed, as React resets a textarea that already had a text. It also stops the browser from sending a form itself, which reloaded the page and cleared the form when Enter was pressed early
- Buttons still do nothing until the page has started
- Tested by holding back the page's scripts (`e2e/tests/early-typing.spec.ts`), not on a real slow phone

---

### UX-042: Usable with keyboard and screen reader ✅ COMPLETED 2026-12-13
**Priority:** Medium

**Description:**
Some parts of the app only work with a mouse or finger, or tell a screen reader too little. A marker on a location photo can't be placed with the keyboard. In the image cropper, choosing a picture when none is set can't be reached with the keyboard, and the edit buttons have no proper name. When a form has errors, the page scrolls to the first message, but focus stays where it was and the message isn't tied to its field. In the category picker, a screen reader doesn't hear which option is highlighted. The close button of dialogs is announced in English on a German page. Members who use a keyboard or a screen reader should be able to do everything others can. (Found in a review against Chrome's Modern Web Guidance, 2026-12-10.)

**Acceptance Criteria:**
- [x] A marker on a location photo can be placed and moved with the keyboard alone
- [x] Choosing, replacing and editing a picture in the cropper works with the keyboard, and every button is announced with a German name
- [x] After sending a form with errors, focus is on the first invalid field, and a screen reader reads its error message together with the field
- [x] In the category picker, a screen reader announces the highlighted option while moving with the arrow keys
- [x] The close button of dialogs is announced in German
- [x] Checked with keyboard only and with VoiceOver on the add-item page, the location page and the category picker

**Implementation notes:**
- `PlacementSurface` takes `at` for the keyboard: Enter places in the middle, arrows move (`nudge` in `src/lib/loupe.ts`), Shift in steps of 10 %, the position is announced
- `MyCropper`: real buttons, German names, focus back on the picture's button after the crop dialog; `CropDialog` labels the crop area and has a zoom slider
- Add-item form: `errorProps` ties each message to its field, `focusFirstError` on sending with errors
- `CategoryCombobox` uses `aria-activedescendant`; the dialog close button says "Schließen"
- `e2e/tests/keyboard.spec.ts`; headless Chromium doesn't reliably report file pickers, so the test counts clicks on the file field

---

### UX-043: Lists and previews load small images ✅ COMPLETED 2026-12-12
**Priority:** Medium

**Description:**
Small previews (the location browser, search results, item lists of a location, thumbnails on the item page) load each photo at full size, although the app already offers smaller versions. On a phone over mobile data this makes pages slow and uses data for nothing. The main photo of an item page also isn't treated as the most important image, so it may show up later than it could. Pages with many photos should load quickly and only fetch what they show. (Found in a review against Chrome's Modern Web Guidance, 2026-12-10.) Related: OPS-007 is about how large photos are stored; this item is about which size is shown.

**Acceptance Criteria:**
- [x] Every preview and thumbnail loads an image no larger than it needs to look sharp, also on high-density screens
- [x] Photos further down a long list only load when they come near the screen
- [x] The main photo of an item page is loaded first and the page doesn't jump when it appears
- [x] A location page with many items transfers clearly less image data than before (measured before and after)
- [x] The full-size photo is still available where a user opens or zooms it

**Implementation notes:**
- `src/lib/imageUrls.ts` builds image URLs per size (`s` 200 px, `m` 600 px, full 1000 px); the image route reads its sizes from the same place. `responsiveImage()` gives `src`/`srcSet`/`sizes`, so the browser picks the smallest sharp version
- Thumbnails up to 64 px use `s`; grids and the location photos on the item page use `srcSet`; enlarged location photos and the marker editor keep the full size
- Grid and list images load lazily; the item page's main photo has `fetchpriority="high"` and a fixed width and height
- Measured on local data at 375 px, 3x: a location with 43 items went from 4,574 KB to 539 KB on load (1,606 KB scrolled to the end), an item page with 2 photos from 680 KB to 295 KB
- E2E: with `srcset`, `naturalWidth` is scaled by the width descriptor; tests that tell photos apart by width load `currentSrc` on its own

---

### UX-044: Item page shows where it is first ✅ COMPLETED 2026-12-12
**Priority:** Medium

**Description:**
Most people open an item page because they want to find the thing, often after scanning its label. Today the page shows name, a large photo, the description, details and tags first; "Wo finde ich es?" only starts after one and a half phone screens, followed by five equally large location photos. Edit, delete, label printing and the QR code compete with that for space. The page should answer "where is it?" on the first screen and keep everything else within reach but out of the way.

Design: [Itemseite: Entwürfe](https://claude.ai/artifact/Uv5jNBaCAJqL2UCedNSivQ), draft D and the views next to it.

**Acceptance Criteria:**
- [x] On a phone, name, a small item photo and the photo of the innermost location with its marker are visible without scrolling
- [x] The outer levels of the location appear as a small strip of named pictures, from the building inwards, each opening its location
- [x] Groups the item belongs to appear right below the location, with a hint when the other parts of a set are stored elsewhere or in the same place
- [x] Description stays visible; manufacturer, model, category, links and further information can be unfolded; tags come last
- [x] The actions logged-in users need most stay at the bottom of the screen while scrolling; editing is one of them, the rarer ones (labels, QR code, groups, removing the location, deleting) are in a "more" menu
- [x] Changing the location is possible straight from the location photo
- [x] Items without photo, without location or without groups don't leave empty space

**Implementation notes:**
- Page composed in `components/item/ItemDetail.tsx` from `ItemHeader` (name, sub-line, 88 px photo opening `ItemPictures` in a dialog), `ItemMissing`/`ItemUsedUp` (notices only), `ItemWhere`, `ItemGroups`, a `<details>` around `AdditionalInfo`, and `Tags`
- `ItemWhere`: innermost location photo in a 4:3 frame filling the width, cropped around the marker by `src/lib/cropAround.ts` (pure, unit-tested); without a photo a one-line row. Pencil on the photo changes the location. Outer levels as a strip, four per row, names hyphenated
- `ItemActionBar`: sticky bottom bar (Nachbestellen / Nicht da, Bearbeiten, Mehr); "Mehr" dialog holds QR code and label, add to group, remove location, delete. Delete, remove-location and add-to-group dialogs are now controlled (`ItemDeleteDialog`, `ItemLocationDeleteDialog`)
- Group members in the same place say "Am selben Ort: …" (`GroupMemberRow` `samePlace`)
- The page fills the screen so the bar sits at its bottom; the app bar's height is `--app-bar-height` in `src/styles.css`. Item and group pages no longer add padding on top of the layout's
- E2E: `e2e/tests/item-page.spec.ts`, menu helper `e2e/fixtures/itemPage.ts`

---

### UX-045: Photos full screen with zoom ✅ COMPLETED 2026-12-13
**Priority:** Medium

**Description:**
On a crowded shelf the marker is hard to place in a photo a few centimetres wide, and details of an item (labels, connectors, model plates) are too small to read. Item photos and location photos should open full screen and allow zooming.

Design: [Itemseite: Entwürfe](https://claude.ai/artifact/Uv5jNBaCAJqL2UCedNSivQ), draft D and the views next to it.

**Acceptance Criteria:**
- [x] Tapping the item photo opens all photos of the item full screen; swiping or arrows go to the next one
- [x] Tapping a location photo opens it full screen with its marker
- [x] Both can be zoomed with two fingers, by double tap and with buttons; a zoomed location photo zooms towards the marker
- [x] The marker stays visible and the same size while zooming
- [x] Closing returns to the same place on the page

**Implementation notes:**
- `components/photo/PhotoViewer.tsx`: full-screen Radix dialog that owns its trigger (so focus returns to it on close); one `ZoomStage` per photo with pointer gestures (pinch, double tap, pan, swipe), wheel, − / + buttons, dots and arrows. The marker is drawn outside the zoomed photo, so it keeps its size
- Zoom math in `src/lib/zoomView.ts` (pure, unit-tested): fit, clamp, zoom at a point, zoom to the marker, pan, marker on screen
- The item photo in `ItemHeader` and the cropped location photo in `ItemWhere` open it; `components/ItemPictures.tsx` is gone. The viewer loads the full-size file
- Fixed during testing: a first tap right after page load counted as a double tap (last tap started at 0)
- E2E: `e2e/tests/photo-viewer.spec.ts` (pinch through synthetic pointer events), browsing in `item-pictures.spec.ts`

---

### UX-046: Show the whole way to an item ✅ COMPLETED 2026-12-13
**Priority:** Low

**Description:**
The item page shows only the innermost location large (UX-044). Someone new to the space may need the whole way: building, floor, room, row, cupboard. It should be possible to see all steps at once, in walking order, each with its photo and the marker that leads to the next step.

Design: [Itemseite: Entwürfe](https://claude.ai/artifact/Uv5jNBaCAJqL2UCedNSivQ), draft D and the views next to it, view "Ganzer Weg".

**Acceptance Criteria:**
- [x] From the item page, one tap opens the whole way, from the outermost location to the innermost
- [x] Each step shows its name and photo; the marker shows where the next step is
- [x] Each step opens its location page; going back returns to the item
- [x] Each small location picture on the item page opens the whole way at that step (added on request)

**Implementation notes:**
- Steps from `wayToItem` (`src/lib/wayToItem.ts`, unit-tested): the chain reversed, each step's marker taken from the location inside it, the last one's from the item
- `components/item/WholeWay.tsx`: full-screen dialog, opened from "Ganzen Weg zeigen" or a strip picture (`at` = location id). `keepInView` holds the tapped step at the top while photos above it load, until the user scrolls or touches. Tapping a step closes the dialog at once, so "back" from a slow location page doesn't find it still open
- E2E: `e2e/tests/whole-way.spec.ts`

---

### UX-047: Clearer reports for missing and used-up items ✅ COMPLETED 2026-12-13
**Priority:** Medium

**Description:**
"Nicht da" reports an item as missing with one tap, even when it was only put somewhere else. The reports themselves ("Vermisst", "Leer") appear between the location heading and its photos, where they are easy to miss. Visitors who aren't logged in see nothing they can do. Reports should be clear for everyone, and reporting should ask what happened.

Design: [Itemseite: Entwürfe](https://claude.ai/artifact/Uv5jNBaCAJqL2UCedNSivQ), draft D and the views next to it, views "Nicht da", "Vermisst", "Verbrauchsmaterial", "Leer" and "Ohne Anmeldung".

**Acceptance Criteria:**
- [x] "Nicht da" first asks: not found (report as missing) or stored somewhere else (choose the new location)
- [x] A missing or used-up item shows its report right below the name, with when it was reported
- [x] For a missing item the location reads as the place it was last seen; the actions to resolve it ("Wieder da", "Woanders") take the place of the usual ones
- [x] For consumables, "Nachbestellen" is the main action; once reported, "Wieder aufgefüllt" is
- [x] Visitors who aren't logged in see a short note that they can report problems after logging in, with a way to log in

**Implementation notes:**
- Which buttons the bar shows is one pure function, `barButtons` in `src/lib/itemBarActions.ts` (table-tested): a missing item gets "Wieder da" / "Woanders", a used-up one "Wieder aufgefüllt", a consumable "Nachbestellen" first. `ItemActionBar` renders from it
- "Nicht da" opens `NotHereDialog`: "Ich finde es nicht" reports it missing, "Es liegt woanders" opens the location choice
- `ItemMissing` / `ItemUsedUp` are text-only notices (`ReportNotice`) below the name. For a missing item `ItemWhere` heads the location "Zuletzt hier gesehen" and fades its photo
- Visitors get `VisitorBar` with a login link that returns to the item. The missing item's bar keeps "Mehr" (not in the design), so deleting or printing still works

---

### UX-048: Find an item by its ID ✅ COMPLETED 2026-12-13
**Priority:** Medium

**Description:**
Every label shows the item's ID, but typing that number into the search doesn't find the item. Someone holding an item with a damaged QR code, or reading an ID from a list, should get to the item by entering its number.

**Acceptance Criteria:**
- [x] Entering an item's ID in the search shows that item first
- [x] Items whose name or description contains the number are still found as before
- [x] An ID that doesn't exist finds nothing special and no error

**Implementation notes:**
- `itemIdIn` in `src/lib/searchQuery.ts` (table-tested) reads "1585", "#1585" and "ID: 1585"; `ItemRepository.search` then also matches that id and sorts it first
- `/items` accepts a numeric `?q=` (the router parses it as a number); the empty result text is German now
- Two traps recorded in `docs/runtime-traps.md`: no constant in `ORDER BY`, numeric search parameters

---

### UX-049: One item in several places
**Priority:** Low

**Description:**
Some things exist many times and are kept in several places: batteries, cutters, tape. Entering each copy as its own item clutters the inventory, but an item can only have one location. Such an item should be able to have several locations, so everyone finds the nearest one.

**Acceptance Criteria:**
- [ ] An item can have more than one location, each with its own place in the photo
- [ ] The item page shows all its locations, and each one can be opened
- [ ] Every location page lists the item
- [ ] Locations can be added to and removed from an item one by one
- [ ] Reporting an item as missing says at which of its locations it wasn't found

---

### UX-064: Product details for barcodes UPCitemdb doesn't know
**Priority:** Low

**Description:**
The barcode lookup (UX-050) only asks one product database, which knows many electronics but misses other products, such as some power tools sold in Germany. OpenGTINDB, a free German product database, may know some of these. When the first database doesn't know a barcode, the second should be asked before the user is told it's unknown.

**Acceptance Criteria:**
- [ ] A barcode the first database doesn't know is looked up in OpenGTINDB
- [ ] What OpenGTINDB knows is offered as suggestions, the same way as today
- [ ] Only when neither knows it does the user hear that the barcode is unknown
- [ ] Without access to OpenGTINDB set up, scanning works as before

---

### UX-050: Item details from a product barcode ✅ COMPLETED 2026-12-14
**Priority:** Low

**Description:**
Many bought items carry a product barcode (EAN). Typing manufacturer, model and description by hand takes time, and the AI analysis of a photo doesn't always get the exact model right. When adding an item, scanning its barcode should fill in what is known about the product.

**Acceptance Criteria:**
- [x] When adding or editing an item, the barcode can be scanned with the phone camera or typed in
- [x] Known products fill in name, manufacturer, model and a description, which can be changed before saving
- [x] An unknown barcode says so and leaves the form as it was
- [x] Nothing that was already typed is overwritten without asking

**Implementation notes:**
- "Barcode scannen" next to the AI analysis (also without a photo): camera (`zxing-wasm`, shared `CameraScanner` with the QR scanner) or typed number, checked as EAN-13/8 or UPC-A (`src/lib/ean.ts`)
- Product data from UPCitemdb's free API (`src/lib/productLookup.ts`, 100 lookups a day, no key; Open Food/Products Facts knew none of the tested items); the AI writes the German details from it and the photos (`describeBarcodeFn`); they show as the usual suggestions, nothing is overwritten (Falk's choices); "EAN" is suggested as the first property
- Unknown code: says so in the dialog, form unchanged. The CSP allows `'wasm-unsafe-eval'` (WebAssembly only); the `.wasm` is served by the app
- Fixed on the way: the dialog's form passed its submit on to the item form, which saved the item. Checked with the real database and AI on dev (Arduino Uno); the phone camera still to be tried by Falk

---

### UX-051: Start the photo search from the search field ✅ COMPLETED 2026-12-13
**Priority:** Low

**Description:**
The photo search is a separate button next to the search field, so many people don't notice that they can search with a photo. It should be where people search anyway: inside the search field.

**Acceptance Criteria:**
- [x] The search field has a camera icon that starts the photo search
- [x] The icon is easy to hit on a phone and has a clear name for screen readers
- [x] Without an AI model configured, the icon isn't shown

**Implementation notes:**
- `components/header/HeaderSearch.tsx`: with `photoSearch`, a 44 px camera link "Mit Foto suchen" at the end of the field; the separate header button is gone
- `useCanPhotoSearch` in `src/routes/__root.tsx`: logged in and an AI model configured, as before

---

### UX-052: Groups on the item page as in the design ✅ COMPLETED 2026-12-13
**Priority:** Low

**Description:**
The groups on the item page (UX-039) still look like the first version, not like the calmer design chosen for the item page. They should match it, and the group itself should lead to its page.

Design: [Itemseite: Entwürfe](https://claude.ai/artifact/Uv5jNBaCAJqL2UCedNSivQ), draft D.

**Acceptance Criteria:**
- [x] The groups on the item page look like in draft D
- [x] Each group's name opens the group page
- [x] Long group and item names still fit on a phone

**Implementation notes:**
- `components/group/ItemGroups.tsx`: one line per group ("Teil vom Set „…“." plus a summary and a member's photo), the whole line linking to the group page
- The summary is `groupSummary` in `src/lib/itemGroups.ts` (table-tested): where a single other part is, or the count and, for a set, how many are elsewhere
- The member list and "remove from group" are on the group page only now

---

### UX-053: A clearer group page ✅ COMPLETED 2026-12-13
**Priority:** Low

**Description:**
The group page lists its members but looks plain next to the reworked item page: it's hard to see at a glance what the group is, what belongs to it and where each part is. It should be as clear and calm as the item page.

**Acceptance Criteria:**
- [x] The group page shows its name, kind and what the kind means at the top (groups have no description of their own; decided 2026-12-13)
- [x] Each member shows its photo, name and location, and opens its page
- [x] For a set, members kept elsewhere stand out
- [x] Renaming, changing the kind and deleting are within reach but out of the way
- [x] It works on a phone without horizontal scrolling

**Implementation notes:**
- `src/routes/groups.$groupId.tsx`: one column like the item page; for a set the heading adds where the parts are ("alle am selben Ort", "1 davon woanders", "an verschiedenen Orten"). Editing and deleting under "Gruppe verwalten" at the bottom
- `components/group/GroupMembers.tsx`: a row per item with photo, name and place, linking to it; a stray part of a set is marked in warning colour; logged-in users remove an item with ✕

---

### UX-054: Ask before removing an item from a group ✅ COMPLETED 2026-12-13
**Priority:** Low

**Description:**
One tap removes an item from a group, without a question. A slip of the finger quietly breaks a set, and nobody notices until a part is missing.

**Acceptance Criteria:**
- [x] Removing an item from a group asks first, naming the item and the group
- [x] Cancelling leaves the group as it was
- [x] The removal can still be undone in the changelog

**Implementation notes:**
- `RemoveMember` in `components/group/GroupMembers.tsx`: the ✕ on the group page opens "Aus der Gruppe entfernen?" naming item and group; removal stays a group change in the changelog, so undo works as before

---

### UX-055: A set is used and lent together ✅ COMPLETED 2026-12-13
**Priority:** Low

**Description:**
A "set" (UX-039) is defined as parts that are stored together, and the item page warns when one is kept somewhere else. In practice what matters is that the parts are used and lent together; where each one is kept can differ. The meaning of a set should change to that.

**Acceptance Criteria:**
- [x] Where the kind of a group is chosen, a set is explained as parts that are used and lent together
- [x] Parts of a set in different places are shown with their places, not as a problem
- Moved to LEND-001 (2026-12-13): lending a part of a set offers lending the whole set

**Implementation notes:**
- `GROUP_KIND_HINT` in `src/lib/itemGroups.ts`: a set is "zusammen benutzt und verliehen", a system "einzeln benutzt"
- The "where most of the set is" logic (`setPlacement`) and every "liegt woanders" warning are gone; the group page lists each part with its place, and the item page's group line only says when all parts are in the same place

---

### UX-056: Smaller captions on location photos ✅ COMPLETED 2026-12-13
**Priority:** Low

**Description:**
On the item page, the text on the location photos is too large. It covers much of the photo, which is what shows where the item is.

**Acceptance Criteria:**
- [x] The captions on the location photos are smaller and cover less of the photo
- [x] They stay readable on a phone

**Implementation notes:**
- The location's name on the item page's photo is a small label (14 px semibold instead of 18 px bold, less padding, closer to the corner); the pencil button is 32 px. Both keep a 44 px tap area as an invisible frame around them (`PhotoCaption`, `ChangeLocationOnPhoto` in `ItemWhere.tsx`)
- Checked at 375 px with phone emulation over CDP: the whole name now fits where the old label cut it off

---

### UX-057: Extra details that only some items have ✅ COMPLETED 2026-12-13
**Priority:** Medium

**Description:**
Many items have details that matter only for their kind: a computer's operating system and RAM, a drill bit's diameter, a part's weight, a cable's length. Today these end up in the free text, where they are hard to find and compare, so a member looking for "a 6 mm drill bit" or "a laptop with 16 GB" has to read through descriptions. The empty column removed in ARCH-016 was probably once meant for this.

**Acceptance Criteria:**
- [x] An item can have any number of named details with a value, for example "Durchmesser: 6 mm"
- [x] Details that already exist on other items are suggested, so the same detail gets the same name
- [x] The search finds items by these details
- [x] The item page shows the details, and items without any look as before
- [x] Details are recorded in the changelog and kept in backups like other fields

**Implementation notes:**
- Stored as `items.properties`, a jsonb list of `{name, value}` in the order entered (migration 0020); checked by `propertiesSchema` (`src/lib/itemProperties.ts`): name and value required, each name once ignoring case, at most 30
- Form section `components/form/ItemPropertyFields.tsx`; on the item page the first lines in "Details", and the closed box shows them in one shortened line (the box needed `min-w-0`, else the line widened the page on phones)
- Step 2: names and values come from `PropertiesRepository.findUsage` (most used first, names that differ only in case as one, in their most used spelling); the fields use `SuggestInput`, the category field's dropdown made general (`CategoryCombobox` now builds on it); a name entered in another row isn't offered again
- Step 3: names and values count in the search like manufacturer and model (`item_properties_text`, migration 0021, rebuilds both search columns); filter `eig:"Name: Wert"` or `eig:Name` (`searchQuery.ts`), shown as a chip; on the item page each value links to that filter, each line 44 px tall to tap; a `"` in a value becomes `*` in the filter

---

### UX-063: Carry existing details over into properties ✅ COMPLETED 2026-12-13
**Priority:** Low

**Description:**
Some items keep details as "Name: Wert" lines in their further notes, e.g. an oscilloscope's bandwidth and sample rate (15 items on 13.12.2026). Once items have properties (UX-057), these details should become properties, so they are found and compared like those of new items.

**Acceptance Criteria:**
- [x] The "Name: Wert" lines of existing items are properties, with the names other items use
- [x] The notes keep only what isn't a property
- [x] Each change is in the changelog and can be undone
- [x] It is tried on a few items and checked before all are changed

**Implementation notes:**
- A one-off data job on live over MCP (`update_item`), no code change: 11 of the 12 items with "Name: Wert" notes got properties, written by hand per item instead of a regex, because the notes mix data and prose; item 1461 kept its notes ("Aufdrucke" is label text, not a property to compare)
- Names aligned across items (e.g. "Analoge Bandbreite" → "Bandbreite", "Eingang"/"Ausgang" → "Eingangsspannung"/"Ausgangsspannung"); clear data from the prose taken too ("2 Kanäle")
- Plan shown to Falk, then 2 test items (1572, 1286), then the other 9; each write checked right after, a second run changes nothing; checked afterwards with `eig:` searches on live

---

### UX-058: A home page that helps instead of counting ✅ COMPLETED 2026-12-13
**Priority:** High

**Description:**
The home page shows four totals and the most viewed items. Nobody acts on those numbers, so the page helps no one find, use or look after anything. It should be a starting point: what a person is looking for, what concerns them right now, and small ways to keep the inventory useful. Designs: https://claude.ai/artifact/J6nTHTjpfVUqaHQqTPVSK2

**Acceptance Criteria:**
- [x] Searching, also with a photo, is the first thing on the home page
- [x] The header doesn't show a second search field on the home page; other pages keep theirs
- [x] Logged-in members see what they have borrowed, overdue items first, and can return them from there
- [x] An unfinished lending list is offered for completion
- [x] All members see which items are missing or used up, so anyone who sees one can report it
- [x] Logged-in members get a few small jobs, such as an item without a photo or without a location; they can hide them, and no backlog totals are shown
- [x] Recently added items are shown with their photos
- [x] Lending admins see how many lendings are overdue or due today, without names
- [x] Visitors who are not logged in learn what the inventory is and what logging in allows
- [x] Sections with nothing to show are left out; the four totals are gone
- [x] Works on a phone at 375 px and with keyboard and screen reader

**Implementation notes:**
- `src/routes/index.tsx` loads per role from the router context; `src/actions/homeActions.ts` with `HomeRepository` (reports, newest items, random small jobs, open lending times)
- `lendingCounts` in `src/lib/homePage.ts` counts overdue and due-today lendings in Bonn time, without who has them (unit tests)
- The header search has a `page` size and is left out of the header on `/`; `MyLendingRow` is shared with "Meine Ausleihen"
- "Kurz mithelfen" is hidden per device (localStorage); the small jobs link to the item page, where photo and location are edited
- Missing and used-up reports are shown to everyone, as members without a login use the app too
- `e2e/tests/homepage.spec.ts` covers visitors, members, small jobs and lending admins

---

### UX-059: Redesign the links of an item ✅ COMPLETED 2026-12-13
**Priority:** Medium

**Description:**
An item's links (product page, manual, datasheet, video) sit as a plain list folded away in the details, all looking alike. A member at the machine who wants the manual has to open the details and guess which link is which. The links should be easy to find on the item page and say what they lead to, and adding or changing them should be just as clear.

**Acceptance Criteria:**
- [x] The links of an item are easy to find on its page, without opening the details
- [x] Each link shows what kind it is (for example manual, product page, video) and where it leads, so members can tell them apart before opening one
- [x] Items without links show nothing for them
- [x] Adding, naming, changing and removing a link is clear on a phone
- [x] Works on a phone at 375 px and with keyboard and screen reader

**Implementation notes:**
- Links have their own section "Links" on the item page (`components/item/ItemLinks.tsx`), no longer inside the folded "Details"; each row shows an icon for its kind, its name, the kind and the site ("Anleitung · wiki.creality.com")
- Kinds in `src/lib/itemLinks.ts`: manual, product, datasheet, video, shop, other; older links without a kind get one from their name or address (YouTube → video) when shown and in the form, saved on the next edit
- Form: one card per link with "Art", "Adresse", optional "Bezeichnung" and a remove button; an address without `https://` is completed, one that isn't a web address is refused (`itemSchema`)
- The AI suggests up to 5 links of every kind, each with its kind (`links` in the answer schema, replacing `bedienungsanleitungen`); the suggestion box shows the kind, links are still checked (AI-005)
- Tests: `itemLinks.test.ts`, `e2e/tests/item-links.spec.ts`, `ai-links.spec.ts` checks the kinds

---

### UX-060: Printing a label is its own action ✅ COMPLETED 2026-12-13
**Priority:** Medium

**Description:**
On an item, printing a label is hidden behind "QR-Code und Etikett", together with showing and downloading the QR code. Members who want a label for the shelf don't expect it there, and those who only want the QR code get the printing options too. Printing a label should be an action of its own, separate from the QR code.

**Acceptance Criteria:**
- [x] Printing a label is its own entry in the item's actions and in the location's, named as such
- [x] Showing and downloading the QR code is separate from printing
- [x] Visitors still see the QR code but aren't offered printing
- [x] Works on a phone at 375 px and with keyboard and screen reader

**Implementation notes:**
- `QRCodeLabel` split into `QrCode` (look at and download as PNG) and `PrintLabelDialog` (printer choice, preview, "Drucken"); both take a `LabelContent` from `itemLabel`/`locationLabel` (`src/lib/labelContent.ts`)
- Item: "Mehr" has "Etikett drucken" (straight into the print dialog) and "QR-Code"; location: a printer button "Etikett drucken" at the top, the QR code at the bottom only downloads (Falk's choices)
- The print action says "Etikett" ("Etikett drucken?", "Etikett gedruckt"); "Labeldrucker" stays the device name. Visitors as before: the QR code on location pages, no printing, no item menu

---

### UX-061: The search understands tags like words ✅ COMPLETED 2026-12-13
**Priority:** Medium

**Description:**
A search finds an item by a tag only when the whole search text is part of one tag. "Batterien" doesn't find items tagged "Batterie", a search with two words like "Kabel USB" finds nothing through tags, and tags don't make an item rank higher. Members who search the way they talk miss items that are tagged exactly for that. Tags should count in the search like the words of the name and description do.

**Acceptance Criteria:**
- [x] A search for the plural or singular of a tag finds the items with that tag ("Batterien" finds "Batterie")
- [x] A search with several words finds items whose tags and texts together contain them
- [x] An item whose tag matches ranks above one that only mentions the word in passing
- [x] Searching by `tag:` works as before

**Implementation notes:**
- Tags are part of `search_vector` and `searchable_text` (migration 0017). `item_tags_text(text[])` joins them: `array_to_string` is only STABLE, which a generated column refuses. The migration recreates both search indexes, which go with the dropped columns
- Weights for `ts_rank`: name A, tags B, category, manufacturer and model C, description and notes D; the separate tag `ILIKE` in the search is gone, as the searchable text has the tags
- Dev only: "Gewichtung zeigen" under the search results (`components/SearchRanking.tsx`, `fetchSearchRanking`, `ItemRepository.explainRanking`) shows each result's shares, text rank, similarity and score; refused outside the dev server (`serverConfig().development`)
- `bun db:push` keeps the old formula of a generated column (runtime traps)
- e2e in `e2e/tests/tag-search.spec.ts` ("Tags in a free-text search"), with letter-only `uniqueWord`s, as words with digits aren't stemmed

---

### UX-062: The search knows other names ✅ COMPLETED 2026-12-13
**Priority:** Medium

**Description:**
People call the same thing by different names: Schraubenzieher and Schraubendreher, Steckbrett and Breadboard, Schieblehre and Messschieber. Today a search finds an item only by the name its text or tags use, so items carry extra tags just to be found by another name, and every new item needs those tags too. The search should know which words mean the same, so a search for one finds items that use the other, without extra tags.

**Acceptance Criteria:**
- [x] Admins keep a list of words that mean the same, and can add, change and remove entries
- [x] A search for one word of an entry also finds items that only use another word of it
- [x] Items that use the searched word itself still come first
- [x] Changes to the list are recorded in the changelog and kept in backups
- [ ] Once it works, the tags that only stood for another name can be removed without items getting harder to find
- [x] Assistants read the list over MCP; admins' tokens change it too (added on request)

**Implementation notes:**
- Table `search_synonyms` (migration 0018): one row per group of words or short phrases; a word is in one group only, compared without case. Kept on the settings page ("Synonyme in der Suche") and over MCP (`list_synonyms`, `create_/update_/delete_synonym_group`; admin rights checked with `isAdminUser`, as for a session)
- The search splits its text into parts (`expandSearchText`, longest phrase first, whole words); each part with synonyms becomes `(plainto_tsquery(word) || plainto_tsquery(synonym) …)`, the parts joined with `&&`. The `ILIKE` fallback tries the text with each synonym in place
- Order: with synonyms, items that have the searched words themselves come first, then by score (Falk's decision 2026-12-13): a mention of the word in a description ranks above a synonym in the name, e.g. jumper cables above breadboards for "Steckbrett"
- "Auch gesucht: …" under the result count (`fetchAlsoSearched`); the dev ranking view marks "(nur Synonym)"
- Changelog entity `searchSynonym`, undoable; backup format 7 carries the list, older backups keep the current one
- Open: removing the tags that only stood for another name (last criterion) is data work on live, once synonyms are there

---

### UX-082: Consumables can be told apart ✅ COMPLETED 2026-12-16
**Priority:** Medium · **Size:** S

**Description:**
Whether an item is a consumable (glue, screws, filament) only shows through its "Nachbestellen" button, which visitors don't see. Members looking for something to use up, or checking what may need reordering, can't tell consumables from tools at a glance. (From IDEAS.md, 2026-12-16.)

**Acceptance Criteria:**
- [x] The item page says that an item is a consumable, for visitors too
- [x] Search results and item lists mark consumables
- [x] The search can be limited to consumables
- [x] Works at 375 px without crowding the tiles

**Design:** direction A "Etikett" chosen 2026-12-16: an angular label in blue on mint with a refill icon, "Verbrauchsmaterial" on the item page, "Verbrauch" on tiles and rows; statuses keep their round pills ([canvas](https://claude.ai/artifact/6PhgxNgcbnconVHv7sqAqf))

**Implementation notes:**
- `ConsumableTag`: info colours, cut corner by `clip-path`, punched hole in the card colour; `short` shows "Verbrauch" with "Verbrauchsmaterial" for screen readers. On the item page under the name; on tiles, rows and the header search first in `StatusPills`
- Search flag `ist:verbrauch` ("Nur Verbrauchsmaterial" under "Mehr…"), counted like the other on/off filters

---

### UX-083: Places show up in the search
**Priority:** Medium · **Size:** M

**Description:**
The search field finds items only. Whoever looks for a place ("Werkbank", "Regal 3", "Lasercutter-Ecke") has to go through the location tree instead. Places should be found from the same search field. (From IDEAS.md, 2026-12-16.)

**Acceptance Criteria:**
- [ ] Searching a place's name shows that place among the results, set apart from items and with its path
- [ ] Choosing it opens the place's page
- [ ] Items still come first when the text matches items better
- [ ] Works the same in the header search and on the search page, also at 375 px

---

### UX-084: The logo in the header works as a link across its whole width ✅ COMPLETED 2026-12-16
**Priority:** Low · **Size:** S

**Description:**
On wider screens the header shows the logo with the text "MakerSpace Bonn". Clicking on the text part selects it instead of going to the home page, and the pointer doesn't turn into a hand there, so it doesn't look like a link. (From IDEAS.md, 2026-12-16.)

**Acceptance Criteria:**
- [x] The whole logo, cube and text, leads to the home page and shows the link pointer
- [x] Clicking the logo doesn't select its text
- [x] On phones, the cube alone still leads home

**Implementation notes:**
- Seen in Safari only; Chrome and Playwright's WebKit already behaved. The logo link has `cursor-pointer select-none`, its pictures `pointer-events-none` and `draggable={false}`, so clicks land on the link itself; the wide logo has its width and height set
- E2E: `header-logo.spec.ts` double-clicks the end of the text (Chromium, so it guards the fix rather than reproducing the Safari bug)

---

### UX-085: How-to videos in the inventory ✅ COMPLETED 2026-12-30
**Priority:** Medium · **Size:** M

**Description:**
Short videos show how to use the inventory on a phone: adding an item, reordering and lending. Members and visitors should find them in the inventory itself, without having to ask for a link.

**Acceptance Criteria:**
- [x] A page "Anleitungen", reachable from the menu, lists all videos: Einstellen, Nachbestellen, Ausleihen last
- [x] The videos are visible to everyone, without login
- [x] The home page offers the videos and lets people hide them
- [x] A video that was watched is no longer offered on the home page, but stays on the page "Anleitungen"
- [x] The pages fit at 375 px

**Implementation notes:**
- The videos are in `guides/`, listed in `src/lib/guides.ts`; each has its own image layer before the packages, so a release without new videos doesn't ship them again. A new video needs its three files (mp4, jpg, vtt), a list entry and a line in the `Dockerfile`; a unit test checks this
- Hidden and watched (90 %) videos are remembered in the cookie `msb-guides-seen` for a year, described in `docs/Datenschutz.md`
- `/guides/<file>` answers range requests, which Safari needs to play videos; not tried on a real iPhone
- E2E's Chromium can't play H.264, so `guides.spec.ts` reports the end of a video itself; playing was checked by hand in Chrome

---

### UX-086: A how-to video for printing labels
**Priority:** Medium · **Size:** M

**Description:**
The how-to videos show the phone's screen only. Printing a label happens at the printer and the shelf, so it needs real footage. The same filming session can add short real scenes to the three existing videos, which makes them easier to connect with the space. Falk films; landscape, 4K at 30 fps, about 10 seconds per shot with 2 seconds of calm before and after, hands only, no faces or names.

**Shots for the label video:**
- [ ] 1: Tap "Etikett drucken" on the phone, with the printer in view
- [ ] 2: Close up: the label comes out of the printer
- [ ] 3: Peel the label off and stick it on a box
- [ ] 4: Scan the label with the phone until the item opens
- [ ] 5: Put the box into the Teileregal, then show the whole shelf

**Optional shots for the existing videos:**
- [ ] 6: Einstellen: photograph the magnifier with the phone
- [ ] 7: Nachbestellen: reach into the empty Isolierband box
- [ ] 8: Nachbestellen: put new rolls into the box
- [ ] 9: Ausleihen: take the multimeter off the wall and hang it back

**Acceptance Criteria:**
- [ ] A video "Etikett drucken" shows the way from the item to the labelled box on the shelf, with the same voice and look as the others
- [ ] It is on the page "Anleitungen" and offered on the home page like the others
- [ ] Optional shots that were filmed are part of the existing videos
- [ ] No faces or names can be seen

---

## AI Features

Item recognition and suggestions with generative AI.

### AI-004: Choose the AI provider ✅ COMPLETED 2026-12-08
**Priority:** Low

**Description:**
Item descriptions and photo search only work with Google Gemini. Being able to use other AI providers (other cloud services or a locally hosted model) avoids depending on one vendor and lets the space choose by cost, quality or privacy.

**Acceptance Criteria:**
- [x] The AI provider can be chosen in the configuration
- [x] Item descriptions and photo search work with every supported provider
- [x] Without a configured provider, the AI features are hidden and the rest of the app works
- [x] Setup documentation describes how to configure each provider

**Implementation notes:**
- `AI_MODELS` lists models as `provider/model`; they are tried in order until one gives a usable answer (`src/lib/aiClient.ts`). Settings are read and checked at startup (`src/lib/aiConfig.ts`); with only `GEMINI_API_KEY`, Gemini is used as before
- All providers are called through the OpenAI chat completions API; the Gemini SDK is gone (see [DECISIONS.md](./DECISIONS.md)). Tested with Gemini and OpenWebUI; OpenAI and Ollama use the same API but weren't tried
- The zod schema of the answer is sent as JSON schema and checks the reply (`itemAnswerSchema`)
- Without a model, `aiAvailable` in the router context hides the photo search and "KI-Analyse"
- E2E: `scripts/fake-ai.ts` stands in for the provider; its first model always fails, so the AI tests cover the fallback too
- Setup, time limit and measurements: [AI.md](./AI.md). Production stays on Gemini for now (decided 2026-12-08)

---

### AI-005: Check suggested links ✅ COMPLETED 2026-12-12
**Priority:** Medium

**Description:**
The AI suggests links for an item, such as the manufacturer page or a manual, but it sometimes suggests addresses that don't exist. Users only notice when they open a link later. Suggested links should be checked before they are offered, so only working links end up on an item.

**Acceptance Criteria:**
- [x] Links suggested by the AI are checked to see whether they exist
- [x] Links that don't exist are not offered, or are clearly marked
- [x] A slow or failing check doesn't block the rest of the AI analysis

**Implementation notes:**
- `checkSuggestedLinks` (logged-in, at most 10 links) runs after the analysis; `components/form/LinkSuggestions.tsx` shows each link as "wird geprüft …", "gefunden", "existiert nicht" (crossed out, left out of "Übernehmen") or "nicht prüfbar" (still offered)
- `src/lib/linkCheck.ts`: HEAD, GET when HEAD is refused, follows up to 5 redirects, 5 s per link. 404/410 and unknown domains are "missing"; 401/403/429/5xx and timeouts "unknown"
- Only public addresses on the default ports are contacted, checked again on every redirect; `LINK_CHECK_ALLOWED_HOSTS` lists internal hosts that may be checked anyway (the e2e fake AI serves its manuals that way). The address is resolved before the request, so a domain changing its address in between could still make one blind request inside the network; closing that needs an HTTP client with a fixed address
- A site that redirects unknown pages to its home page counts as found

---

### AI-006: Change the inventory from Claude Code ✅ COMPLETED 2026-12-13
**Priority:** Low

**Description:**
Larger changes to the inventory, like sorting many items into new locations, tidying categories and tags, or filling in missing details, take many clicks one item at a time. An AI assistant such as Claude Code could do them from a conversation, if the inventory offered a way to read and change it (an MCP server). Changes made that way must be as safe and traceable as changes in the app.

**Acceptance Criteria:**
- [x] An AI assistant can search and read items and locations
- [x] It can create and change items and locations, with the same checks as the app
- [x] It acts for a person who allowed it, with that person's rights, and that access can be taken back
- [x] Its changes show in the changelog under that person and can be undone like any other
- [x] Nobody else can use the access

**Implementation notes:**
- MCP server at `POST /api/mcp` (`@modelcontextprotocol/sdk`, web-standard Streamable HTTP, stateless, JSON answers), route `src/routes/api/mcp.ts`, tools in `src/mcp/inventoryServer.ts`: `search_items`, `get_item`, `list_tags`, `create_item`, `update_item`, `search_locations`, `get_location`, `create_location`, `update_location`; no deleting
- Login with a personal token (`msb_…`) from the page "KI-Zugang" (`/ai-access`, in the menu); only its SHA-256 is stored (`access_tokens`, migration 0016), it is shown once; members list and revoke their own; banned members' tokens stop working; not in backups
- Changes go through the app's own saving, moved into `src/lib/itemWrites.ts` and `src/lib/locationWrites.ts`, so they have the same checks and changelog entries under the member; a move resets the marker on the old location's photo
- `list_tags`: tags with counts, uncached (`TagsRepository.countTags`)
- Setup in `docs/AI.md`; e2e in `e2e/tests/ai-access.spec.ts`

---

### AI-007: Fewer tags that help the search ✅ COMPLETED 2026-12-13
**Priority:** Medium

**Description:**
The AI suggests many tags per item, and most become one-offs: of 1,276 tags in the inventory, 985 are on a single item (13.12.2026). Half of all tags repeat words already in the name or description, some describe the photo instead of the thing (the background, the table it stands on, a computer next to it), and some are bare values like "36V" or "320". They crowd the tag list and suggestions and make searches find the wrong items. The AI should suggest a few tags that people would search for and that the text doesn't already say, reusing the tags the inventory has.

**Acceptance Criteria:**
- [x] The AI suggests at most about five tags per item
- [x] It prefers tags the inventory already uses, in their existing spelling
- [x] It doesn't suggest words already in the item's name or description, colors, things in the background of the photo, or bare values
- [x] It suggests words people search for that the text lacks, such as a common other name for the thing
- [x] No very general words, no very specific ones like part numbers (added on request)

**Implementation notes:**
- Prompt (`aiItemPrompt.ts`): at most 5 tags, preferably fewer, none from name or description; other common names welcome; no background things, bare values, very general or very specific words. The 150 most used tags are given to reuse in their spelling
- Safety net (`suggestedTags` in `tagRules.ts`) on the AI's answer: drops bare values (also plain numbers like 18650, Falk's decision), words of name and description, and words the search finds through a synonym group of a word in the text (Falk's decision); existing tags first in their usual spelling; at most 5. "Werkstatt", "Handwerk" and "Elektrotechnik" joined the general words
- Checked with the real AI on four dev photos: 3–5 tags each, none of the old kind (150mm, 36V, Dunkelblau, Werkstatt)

---

### AI-008: The AI fills in an item's properties ✅ COMPLETED 2026-12-13
**Priority:** Medium

**Description:**
The AI reads technical data from the photo and the type plate (memory, voltage, diameter, operating system) but writes it into the further notes as free text. Once items have properties (UX-057), the AI should suggest them as properties instead, with the names the inventory already uses, so new items can be found and compared by them without typing.

**Acceptance Criteria:**
- [x] The AI suggests properties with a name and a value, which can be changed or removed before saving
- [x] It uses the property names other items already have, in their spelling
- [x] It suggests only properties it can read or knows for sure, not guesses
- [x] Technical data that became properties isn't repeated in the further notes

**Implementation notes:**
- The AI answer has `eigenschaften` (name, wert); the prompt lists the 100 most used property names (`PropertiesRepository.findNamesByUsage`), asks for read or known values only, and keeps them out of `zusatzinfos`
- `suggestedProperties` drops unknown values ("unbekannt", "k. A.", empty), keeps each name once in its known spelling, at most 10; new names are allowed (Falk) and marked "(neu)" in the suggestion box (`PropertySuggestions`)
- "Übernehmen" adds only names not entered yet (`withSuggestedProperties`)
- Checked with the real AI on five dev photos (Messschieber, E-Bike-Akku, two oscilloscopes, ATX-Netzteil): fitting properties, the known name "Messbereich" reused

---

## Lending

Borrowing items from the space.

### LEND-001: Borrow and return an item ✅ COMPLETED 2026-12-13
**Priority:** Low

**Description:**
Members borrow things from the space, but nobody knows who has what or when it comes back. As a first step, a member records on the item's page that they take it, until when, and later that they brought it back. Everyone then sees that the item is away and until when.

This is the first of several lending stories (LEND-002 to LEND-007); together they replace the earlier, larger LEND-001 (split 2026-12-13).

**Acceptance Criteria:**
- [x] A logged-in user can record on an item's page that they borrow it now, with the date and time they'll bring it back
- [x] The borrower confirms that end date when recording the lending
- [x] An item that is lent out can't be borrowed by someone else at the same time
- [x] An item's page shows that it's lent out and until when, without saying who has it; the borrower sees that it's theirs
- [x] Users see an overview of the items they borrowed
- [x] Returning an item ends the lending

**Open Questions:**
- Can a lending be extended?
- Should past lendings stay visible as history?

**Implementation notes:**
- Table `lendings` (migration `0006_lendings`): one open lending per item via a partial unique index; returned lendings stay as history, not shown yet. Not in the changelog: the lending row is its own record. In backups from format 6
- `src/lib/lending.ts` (tested across DST): datetime-local values are Bonn time, stored as UTC; default end tomorrow 18:00
- `LendingRepository`, `src/actions/lendingActions.ts`; the item loader returns only `{ dueAt, mine }`, never who has it
- UI: "Ausleihen" in the "Mehr" menu (`LendDialog`), notice `ItemLent` with "Zurückgeben", page `/lendings` "Meine Ausleihen" in the menu
- `authGuardMiddleware` now hands handlers `userId` as a string

---

### LEND-002: Lending rules per item ✅ COMPLETED 2026-12-13
**Priority:** Low

**Description:**
Some items must stay in the space, and others should only be away for a limited time.

**Acceptance Criteria:**
- [x] Items can be marked as not lendable; this is visible on the item's page, and they can't be lent
- [x] A maximum lending period can be set per item; by default it's 7 days, and "no limit" is chosen on purpose (changed 2026-12-13)
- [x] An end date beyond the maximum is not accepted
- [x] The date picker offers only days the lending may end on (added 2026-12-13)
- [x] A new lending ends a week later at the end of the day, or at the latest the item allows (added 2026-12-13)

**Implementation notes:**
- Columns `items.lendable` (default true) and `items.max_lending_days` (default 7, null = no limit; migration `0007_lending_rules`); in the item form under "Kann ausgeliehen werden", with "Ohne Grenze"
- The limit counts Bonn calendar days: back by the end of the last day (`latestDue`, `dueWindow` in `src/lib/lending.ts`, table-tested)
- Borrow dialog: calendar `components/ui/calendar.tsx` (react-day-picker 10, own wrapper; the shadcn CLI added unrelated packages) plus a time field; the server checks the rules again
- Not lendable: note on the item page, no "Ausleihen" in the menu, refused by the server

---

### LEND-003: Lending admins ✅ COMPLETED 2026-12-13
**Priority:** Low

**Description:**
Someone has to keep track of everything that's lent out and step in when things aren't returned. Lending admins are people with the right to manage lendings; they aren't necessarily admins of the inventory.

**Acceptance Criteria:**
- [x] The right to manage lendings can be given to users independently of the admin role; admins have it anyway
- [x] Only lending admins see who borrowed an item and their contact details; borrowers see their own lendings
- [x] Lending admins see an overview of all current and announced lendings, with overdue ones highlighted (announced since LEND-004)
- [x] A lending admin can allow an end date beyond an item's maximum lending period, by changing a lending's end

**Decided 2026-12-13:** no approval; members borrow directly.

**Implementation notes:**
- Column `users.can_manage_lendings` (migration `0008_lending_admins`), switched on the account page; `mayManageLendings`/`requireLendingAdmin` in `src/lib/access.ts`, carried in the session context as `canManageLendings`
- Page `/lendings/all` (`lendings_.all.tsx`), `ChangeDueDialog`; the calendar and time field are shared as `components/lending/DuePicker.tsx`
- E2E helpers for lendings in `e2e/fixtures/lending.ts`; the `authenticatedPage` and `adminPage` fixtures share one browser context, so a second person needs a context of their own

---

### LEND-004: Announced lendings ✅ COMPLETED 2026-12-13
**Priority:** Low

**Description:**
Lendings can be planned ahead, for example when printers and computers go to an event on a specific date. Everyone can then see in advance that these items won't be available.

**Acceptance Criteria:**
- [x] Every lending has a start and an end, each with date and time; the start can be in the future
- [x] The borrower confirms the end date when the lending is planned
- [x] An item can't be lent twice for overlapping times; the calendar offers only free days
- [x] An item's page shows announced lendings; the borrower or a lending admin can call one off
- [x] "Meine Ausleihen" and "Alle Ausleihen" show announced lendings too

**Decided 2026-12-13:** every member can announce; a lending starts on its own at its start (no pickup step); one item per announcement, several together moved to LEND-006. Borrowing: "Jetzt" or "Später" side by side; nothing is preselected, "Später" picks pickup and return day in one calendar.

**Implementation notes:**
- A lending with `started_at` in the future is announced; the unique index on open lendings is replaced by an overlap check with the item row locked (`LendingRepository.lend`, migration `0009_announced_lendings`)
- Rules in `src/lib/lending.ts`: `checkLending`, `overlaps` (an overdue lending blocks only "now"), `nextBooking`, `busyDays`, `startWindow`
- `components/lending/PeriodPicker.tsx` (range calendar for later), `DuePicker` (end from today), `CancelLendingButton`, `components/item/ItemAnnounced.tsx`

---

### LEND-005: Lending to external parties ✅ COMPLETED 2026-12-13
**Priority:** Low

**Description:**
Other associations, events and partners borrow things too, without an account in the inventory.

**Acceptance Criteria:**
- [x] A lending to an external party can be recorded, with a name and a way to contact them; they don't need an account
- [x] Only lending admins see who an external party is and how to reach them; members see that the item is away
- [x] A lending admin can take an item back from anyone, external parties included

**Decided 2026-12-13:** only lending admins record lendings to external parties; the item's lending rules apply to them too. How long their name and contact are kept: PRIV-008.

**Implementation notes:**
- `lendings.user_id` is now optional; `external_name`, `external_contact` and `recorded_by` (migration `0010_external_lendings`), a check keeps member or external
- `Borrower` is a union (`member` | `external`, `borrowerOf`); `LendTo` in the repository; `endLending` for lending admins; `contactHref` makes mail or phone links
- Backups restore external lendings; the privacy overview (`docs/Datenschutz.md`) lists lending data

---

### LEND-006: Lend a whole set ✅ COMPLETED 2026-12-13
**Priority:** Low

**Description:**
The parts of a set are used and lent together (UX-055). Lending one part on its own easily leaves the rest behind.

**Acceptance Criteria:**
- [x] Lending a part of a set offers lending the whole set
- [x] Several items can be lent together, for example for an event (moved from LEND-004, 2026-12-13)
- [x] The lending pages show items lent together as one group, collapsed to their photos, who has them and when they are due

**Decided 2026-12-13:** items are collected on the device, like labels for a sheet; a group is lent all or nothing.

**Implementation notes:**
- "Zum Ausleihen sammeln" in an item's "Mehr" menu; the list lives in localStorage (`src/lib/lendingList.ts`, item ids only) and shows as "Ausleihliste" in the site menu and on the lending pages
- `/lend?items=…` lends them with the shared `LendForm`: times free for all, the shortest maximum period; `lendItems` locks the items in id order and inserts all or none
- Lendings recorded together share `lendings.together` (migration `0011_lent_together`); `groupTogether` and `LendingList` group them

---

### LEND-007: Reminders for returns ✅ COMPLETED 2026-12-13
**Priority:** Low

**Description:**
Things that aren't returned in time are only noticed when someone needs them. Borrowers and lending admins should be reminded.

**Acceptance Criteria:**
- [x] Borrowers, including external ones, and lending admins are reminded when a return is due or overdue
- [x] Borrowers get a reminder email shortly before their lending ends (inbox note 2026-12-13)

**Decided 2026-12-13:** reminders go by email (SMTP). Borrowers get one the day before the return, from 8:00, and one each morning while it is overdue; lendings shorter than a day get none before the end. Lending admins get one daily overview of everything overdue. External parties get emails only when their contact is an email address; otherwise they show up only in the overview.

**Implementation notes:**
- Rules and texts are pure (`src/lib/reminders.ts`): `remindersDue`, `reminderMails` (one mail per recipient and kind), `digestMail`; times in Bonn time, tested across DST
- `sendReminders`/`sendDigest` (`src/lib/reminderJob.ts`) claim a key in `sent_reminders` (migration `0012_sent_reminders`) before sending and release it when sending fails, so each mail goes out once and failures are retried; marks older than 60 days are removed, backups leave them out
- `src/server.ts` runs it hourly (`scheduleEvery`, was `scheduleDaily`) when `SMTP_URL` and `MAIL_FROM` are set; otherwise it logs that reminders are off
- nodemailer (`src/lib/mailer.ts`, 15 s timeouts); the e2e test sends through Mailpit in Docker

---

### LEND-008: Return or call off a group at once ✅ COMPLETED 2026-12-13
**Priority:** Low

**Description:**
Items lent together usually come back together. Giving back or calling off each one on its own is tedious and easily misses one.

**Acceptance Criteria:**
- [x] Items lent together can be given back in one step, from the lending pages
- [x] An announced group can be called off in one step
- [x] Single items of a group can still be given back on their own

**Decided 2026-12-13:** lending admins can take back any group on "Alle Ausleihen" ("Alle zurückgenommen"), e.g. from an external party; members only their own.

**Implementation notes:**
- `returnTogether`/`cancelTogether` (by `lendings.together`), repository `giveBackTogether`/`cancelTogether`; members are limited to their own lendings
- `EndTogetherButton` in the `groupAction` slot of `LendingList`, shown also when the group is collapsed
- `tooSmall(page, within)` measures only a part of the page; the phone search test measures only the search, since the results panel grows with other tests' items

---

### LEND-009: Change a group's period at once ✅ COMPLETED 2026-12-13
**Priority:** Low

**Description:**
When an event runs longer, every item lent for it needs a later return. Moving each one by hand is tedious.

**Acceptance Criteria:**
- [x] A lending admin can move the return of all items lent together in one step
- [x] If one of them is taken in the new time, nothing changes and it is clear which one

**Implementation notes:**
- "Rückgabe aller ändern" on "Alle Ausleihen" for groups under way (`ChangeTogetherDueDialog`); single and group share one dialog
- `changeTogetherDue`; repository `changeDue`/`changeDueTogether` share `moveDue`: one transaction, items locked in id order, `DueChange` says changed, gone or which items are taken

---

### LEND-010: Name a lending ✅ COMPLETED 2026-12-13
**Priority:** Low

**Description:**
A group lent for an event is easier to recognise by what it is for ("Sommerfest", "Workshop Kita Nord") than by its photos.

**Acceptance Criteria:**
- [x] When lending several items together, an optional name can be given
- [x] The lending pages show the name with the group

**Implementation notes:**
- "Wofür? (freiwillig)" in `LendForm` only for several items; `lendings.title` (migration `0013_lending_title`), stored only for a group
- `LentTogether` shows it above "Zusammen ausgeliehen" and in the region's name; listed in `docs/Datenschutz.md`

---

### LEND-011: Return items by scanning them ✅ COMPLETED 2026-12-13
**Priority:** Low

**Description:**
To give an item back, a member has to find it in the app first. When bringing several things back to the space, that is tedious. Scanning the label on each item should be enough to return it.

**Acceptance Criteria:**
- [x] Scanning the label of an item the member borrowed offers to return it
- [x] Several items can be scanned one after the other and returned together
- [x] Scanning an item that someone else borrowed doesn't return it, and the member is told so

**Decided 2026-12-13:** a scanner in the app (camera page), not the phone's own camera; scanned items are collected and given back with one confirm. Lending admins take back anyone's items the same way from "Alle Ausleihen".

**Implementation notes:**
- `/lendings/scan` and `/lendings/all/scan` share `ScanReturn`; `QrScanner` reads camera frames with jsQR (`docs/stack.md`); the camera needs https
- What a scan means is pure (`src/lib/scanReturn.ts`: `itemIdOf`, `scanOutcome`); `returnItems` ends only the member's own lendings, `takeBackItems` is for lending admins
- The e2e tests fake only the camera: a canvas stream showing real QR codes

---

### LEND-012: Lendings show up in the Discord channel ✅ COMPLETED 2026-12-16
**Priority:** Low · **Size:** S

**Description:**
Members only see what is lent out if they look in the inventory. Lendings and returns should be posted automatically to a Discord channel, so everyone knows what is away and when it comes back.

**Acceptance Criteria:**
- [x] An admin can set the Discord channel's webhook; without one, nothing is posted
- [x] When an item is lent, a post shows the item name with a link, its photo and the period; not the borrower, and announcements only once they start (decided 2026-12-16)
- [x] When an item is returned, a short post says it is back
- [x] A failed post doesn't block or undo the lending or return

**Implementation notes:**
- Decided 2026-12-16: no borrower name, externals show as "an Externe"; items lent together share one post; a return deletes the lending post and posts "Wieder da" (without photo), deleted after 7 days; a partial return edits the group's post
- A reconciliation job: `planDiscord` (pure, `discordPosts.ts`) compares current lendings with the stored posts (`discord_posts`) and `syncDiscord` (`discordJob.ts`) runs the steps; it runs after each lending action and every 5 minutes, one run at a time per process (`oneAtATime`, `processQueue`), so a failed post is retried later
- Photos (up to 4, 600 px JPEG) are uploaded as attachments (multipart), since the app's image URLs aren't reachable from Discord in dev
- The webhook URL (`discord_webhook`) is never sent to the browser; only https Discord webhook addresses are accepted. Both tables stay out of backups

---

### LEND-013: Reserve an item for use in the space
**Priority:** Low · **Size:** M

**Description:**
Some things are used in the space rather than taken home, e.g. a laser or a sewing machine for an evening. Members should be able to reserve any item for a period, like a lending, except that the item stays in the space.

**Acceptance Criteria:**
- [ ] Any item can be reserved for a period with start and end
- [ ] The item page shows upcoming reservations; "Meine Ausleihen" lists your own
- [ ] Reservations and lendings of the same item can't overlap
- [ ] A reserved item isn't shown as lent out; it stays at its location
- [ ] The member or a lending admin can call a reservation off

---

## Briefings

Machines and tools that may only be used after a briefing.

### BRIEF-001: Items that require a briefing
**Priority:** Medium

**Description:**
Some machines and tools may only be used after a safety briefing ("Einweisung"). The inventory should show which items need a briefing and who has received it, so members know before using an item whether they are allowed to.

**Acceptance Criteria:**
- [ ] An item can be marked as requiring a briefing
- [ ] Items requiring a briefing are recognizable in the item list and on the item page
- [ ] It can be recorded which members received a briefing for an item, and when
- [ ] Members can see for which items they have received a briefing
- [ ] Only authorized people can record a briefing

---

## Inventory Check

Checking that the inventory matches what is really there.

### INV-001: Inventory check
**Priority:** Medium

**Description:**
Over time the inventory drifts away from reality: items get lost, moved or used up without anyone recording it. An inventory check lets members confirm what is really there, either for a whole area at once or bit by bit over time. Details still need to be discussed.

**Acceptance Criteria:**
- [ ] Members can check a location completely in one go
- [ ] Items can also be checked occasionally over time, without a full check
- [ ] It is visible when an item or location was last checked
- [ ] Items that were not found during a check are flagged
- [ ] Open details are agreed on before implementation

---

## Stock

Quantities of consumables and small parts.

### STOCK-001: Track stock of consumables
**Priority:** Medium

**Description:**
Consumables and small parts (screws, filament, …) exist in quantities. Items should optionally have a stock count: taking something out lowers it, and a warning shows when the stock falls below a minimum, so it can be reordered in time. Related to UX-017 (report an item as used up).

**Acceptance Criteria:**
- [ ] An item can optionally have a quantity
- [ ] Taking items out lowers the quantity with little effort (e.g. from the item page)
- [ ] A minimum stock can be set per item
- [ ] Items below their minimum stock are flagged and can be listed
- [ ] Changes to the quantity are traceable in the changelog

---

### STOCK-002: Shopping list for the space ✅ COMPLETED 2026-12-16
**Priority:** Medium

**Description:**
Used-up consumables can be listed with a search filter, but whoever goes shopping or places an order needs more than that: what to buy, how much, and where it is usually bought, in one place they can work through. Without that, items reported as used up stay used up until someone happens to look. Related to UX-017 (report an item as used up) and STOCK-001 (stock counts).

**Acceptance Criteria:**
- [x] A shopping list page shows every consumable that was reported as used up, reachable from the main menu
- [x] Each entry shows what is needed and where it was bought before, if known
- [x] Items can be ticked off as ordered, so two people don't buy the same thing
- [x] Bought items can be marked as refilled from the list
- [x] The list works on a phone while standing in a shop

**Implementation notes:**
- Page `/shopping-list` ("Einkaufsliste" in the menu, members only): "Zu besorgen" and "Bestellt", longest used up first; per entry maker and model, place, "Leer seit", shop links named by host (`shopsOf` in `src/lib/shoppingList.ts`), or "Bezugsquelle eintragen" (form returns to the list)
- No quantity yet: that needs STOCK-001
- `items.ordered_since` / `ordered_by` (migration `0024_item_ordered`); `setItemOrdered` and refilling are tracked in the changelog; refilling or no longer being a consumable clears the order (`NOT_NEEDED`)
- "Rückgängig" after a refill: `undoRefill` restores dates and orderer, only while it is the item's last change and by the same person (`refillUndone`, unit tested); members can't undo changes otherwise
- Home page: used-up items only for members and only while not ordered, with "Einkaufsliste (N)"; visitors see "Fehlt" only
- The phone menu scrolls now; `useSaveAndReload` takes toast options for the undo button

---

### STOCK-003: Note what to reorder ✅ COMPLETED 2026-12-16
**Priority:** Medium · **Size:** S–M

**Description:**
Whoever reports a consumable as used up often knows exactly what is needed ("blaues PLA, 2 Rollen") or where to get it, but the "Nachbestellen" button only records that it is empty. The person going shopping then has to guess. Reporting should optionally take a short comment and a shop link. Related to UX-017 (report an item as used up) and STOCK-002 (shopping list).

**Acceptance Criteria:**
- [x] When reporting "Nachbestellen", a short comment and a shop link can optionally be added; reporting without them takes two clicks, a dialog with "Melden" (decided 2026-12-16, was: one click)
- [x] The comment shows on the shopping list entry and on the item page while the item is used up
- [x] A shop link given here is kept as one of the item's sources and is shown like the existing shop links
- [x] Refilling the item clears the comment
- [x] The comment is recorded in the changelog

**Implementation notes:**
- `items.reorder_note` (max 200 characters); `reportReorder` reports or changes the note, any logged-in user may change it (decided 2026-12-16); `reorderChange` and `withShopLink` (`reorderNote.ts`) are pure
- The shop link is added as a link of kind "shop" unless the item has it already; addresses without https are completed, anything else is refused at the field
- Refill clears the note (`NOT_NEEDED`), undoing a refill restores it (`refillUndone`)

---

## Promotion

Pointing members to interesting items.

### PROMO-001: Promote items
**Priority:** Low

**Description:**
Some items are worth knowing about, but members don't find them unless they look for them. Users should be able to promote an item they find really cool, with a short text why. A Discord bot can then pick up the promoted items and tell the members about them.

**Acceptance Criteria:**
- [ ] Logged-in users can promote an item with a free text explaining why
- [ ] Promoted items can be read through an API secured with an API key
- [ ] Each promotion is picked up once, so the bot doesn't announce the same item again and again
- [ ] Promotions can be withdrawn

---

## Purchase Wishes

Collecting what members would like the space to buy.

### WISH-001: Submit purchase wishes
**Priority:** Low

**Description:**
Members have ideas for tools and materials the space should buy, but these get lost in chats and conversations. Logged-in users should be able to submit a purchase wish through a form, so wishes are collected in one place and can be reviewed. What a wish asks for (e.g. price, link, reason) will change over time, so the fields of the form should be adjustable without a new release of the app.

**Acceptance Criteria:**
- [ ] Logged-in users can submit a purchase wish through a form
- [ ] Submitted wishes can be listed and looked at
- [ ] The fields of the form can be changed without a new release
- [ ] Wishes already submitted stay readable after the form has changed
- [ ] A wish can be marked as bought or rejected

---

## Security

Hardening from the security audit of 2026-11-21.

### SEC-001: Errors don't reveal internals ✅ COMPLETED 2026-11-21
**Priority:** Medium

**Description:**
When something unexpected goes wrong on the server, the answer sent to the browser can contain technical details about the database and the server. Visitors only need to know that something failed; the details belong in the server log, where they help to find the cause.

**Acceptance Criteria:**
- [x] Unexpected server errors reach the browser only as a general message
- [x] The full details are written to the server log
- [x] Expected errors keep their specific, helpful messages
- [x] A test makes sure no internal details are sent, also for requests without login

**Implementation Notes:**
- `errorMiddleware` (`src/middleware/errorMiddleware.ts`) runs first in `src/start.ts` and wraps every server function; `toPublicError` (`src/lib/publicError.ts`) lets AppError, redirect and not-found through and turns anything else into `AppError("INTERNAL")` with an error id
- Error ids are 8 Crockford base32 characters (`K7Q2-M9XD`); the server log line starts with `[<id>]`, the user sees the id via `errorMessage`/`errorReport` (toasts, inline messages, `ErrorPage`)
- E2E: `e2e/tests/errors.spec.ts` (page with an item id beyond the integer range, without login)

---

### SEC-002: Browsers protect the app's pages ✅ COMPLETED 2026-11-21
**Priority:** Medium

**Description:**
The app doesn't tell browsers which protections to apply, e.g. that its pages must not be shown inside other websites, that it is only used over HTTPS, or which sources may load content. These protections make whole classes of attacks harder.

**Acceptance Criteria:**
- [x] Pages can't be embedded in other websites
- [x] Browsers are told to use HTTPS only
- [x] The sources the pages may load content from are limited
- [x] The app works as before, including photos, the camera and label printing
- [x] A test checks that the protections are sent

**Implementation Notes:**
- Header rules in `src/lib/securityHeaders.ts`; `src/server.ts` adds them to pages, server functions and API routes, `server.ts` to static files (the Dockerfile copies the module)
- CSP with a per-request nonce: `src/server.ts` creates it, `src/router.tsx` passes it to TanStack (`ssr.nonce`) for its inline scripts; CSP and HSTS only in the production build (Vite's dev scripts have no nonce)
- `style-src` keeps `'unsafe-inline'` for React style attributes (marker positions)
- Photo search compresses without a web worker (the worker loaded its code from a CDN); zod runs jitless (`src/lib/zodConfig.ts`, imported first) so no `'unsafe-eval'` is needed
- E2E: `e2e/tests/security-headers.spec.ts` checks the headers, the nonce on every inline script, and listens for `securitypolicyviolation` on the main pages

---

### SEC-003: Trustworthy build pipeline ✅ COMPLETED 2026-12-09
**Priority:** Medium

**Description:**
The automated build uses third-party building blocks by version name, which their authors can change later, and it hands them the credentials for publishing the image. It also has more permissions than it needs. A compromised building block could publish a manipulated app.

**Acceptance Criteria:**
- [x] Third-party building blocks are fixed to an exact, reviewed version
- [x] Each build job has only the permissions it needs
- [x] Publishing the image uses a credential that can do nothing else
- [x] Updates to the building blocks still arrive as reviewable proposals

**Implementation notes:**
- Actions are pinned to commits, and workflows can only read by default; `scripts/workflows.test.ts` checks this. Actions that weren't needed are gone (Docker's, and the test reporter)
- The image is published to `ghcr.io/makerspacebonn/msb-inventory` with the token GitHub makes for each run, using the runner's own docker. Docker Hub gets no new versions (`docs/DECISIONS.md`, SEC-003)
- Renovate proposes updates, also for the pinned actions, on Monday mornings; its overview is the issue "Dependency Dashboard". Nothing is merged automatically

---

### SEC-004: Local database stays on the developer's machine ✅ COMPLETED 2026-12-08
**Priority:** Medium

**Description:**
The development database can be reached from the whole network the developer's computer is in, e.g. the makerspace Wi-Fi, and its password is in the public repository. Anyone nearby could read or change the local data.

**Acceptance Criteria:**
- [x] The development database is only reachable from the developer's own computer
- [x] Its password is not in the repository
- [x] Setting up a new clone stays documented and simple

**Implementation notes:**
- The port is only published on `127.0.0.1`, and the password comes from `.env`; without one, the start stops with a hint (`docker-compose.yml`)
- `scripts/devDatabase.test.ts` checks both. Existing clones have to change their password once, see `docs/Development.md`
- The dev server itself stays reachable in the network, for testing on a phone. With `DEV_LOGIN=true`, anyone nearby can log in there as admin

---

### SEC-005: Limits against misuse and runaway costs ✅ COMPLETED 2026-12-08
**Priority:** Medium

**Description:**
Some requests are costly (AI analysis, photo search, large uploads, long lists) or feed statistics, and nothing limits how often or how much one person can request. One user or script could run up AI costs, fill the disk, slow the app down or distort the statistics.

**Acceptance Criteria:**
- [x] AI requests per user are limited, with a clear message when the limit is reached
- [x] Uploaded photos have a maximum size and must really be images
- [x] Lists can't be requested in arbitrary length
- [x] Search and view counts can't be inflated by repeated requests
- [x] Normal use is not affected

**Implementation notes:**
- `RateLimit` (`src/lib/rateLimit.ts`) counts in memory over sliding windows; a restart resets it. The limits per person are in `src/lib/usageLimits.ts`: 60 AI requests per hour and 200 per day, 300 uploaded photos per hour and 1000 per day. Chosen from the real data: at most 24 new items per person and hour, 76 per day
- `readImageUpload` (`src/lib/imageUtils.ts`) goes by the content (sharp), not the claimed type: at most 2 MB and 25 megapixels. It also checks photos for the AI, where any address could be sent before
- Pages of a list have at most 100 entries, searches by filters only at most 1000 results (`src/lib/listLimits.ts`)
- Statistics count at most 60 searches per person and hour, and 300 searches and views per address and hour for visitors. The address is the last one in X-Forwarded-For, which the proxy adds; the ones before can be made up. With a second proxy in front, this has to change
- Not limited: the total AI costs of all people together; that takes a budget at the provider (see [AI.md](./AI.md))

---

### SEC-006: Every input is checked on the server ✅ COMPLETED 2026-12-12
**Priority:** Low

**Description:**
Several server functions accept what the browser sends without checking it, and some data from outside (AI answers, restored backups) is used without being checked either. Unchecked input can cause confusing errors, break pages or show manipulated content to other visitors.

**Acceptance Criteria:**
- [x] Every server function checks its input and rejects invalid values with a clear message
- [x] Positions of markers on location photos only accept valid positions
- [x] AI answers are checked before they are used, and a slow AI service doesn't block the request forever
- [x] A restored backup is checked before it replaces any data
- [x] A test makes sure new server functions can't skip the check

**Implementation Notes:**
- Every server function validates with `.validator(input(schema))` (`src/lib/input.ts`): invalid input is refused as INVALID_INPUT with zod's German message and the field. Before, 18 validators were typed pass-throughs, and zod's own failures reached users as unexpected errors
- Markers use one schema everywhere (positive id, x/y 0–100). AI answers (schema + timeout, AI-004) and restored backups (`parseBackupData`) were already checked
- `serverFnMethods.test.ts` fails on a validator that doesn't use `input()`

---

### SEC-007: Missing settings are reported at startup ✅ COMPLETED 2026-12-12
**Priority:** Low

**Description:**
When a required setting is missing or wrong, the app still starts and fails later in confusing ways, e.g. with empty links or a failing AI analysis. It should refuse to start and list everything that is missing, so a broken deployment is noticed right away.

**Acceptance Criteria:**
- [x] The app checks all its settings when it starts
- [x] If anything required is missing or invalid, it doesn't start and lists every problem at once
- [x] Optional settings keep working when they are left out
- [x] The settings are documented in one place

**Implementation Notes:**
- `src/lib/settings.ts` checks every setting; `src/server.ts` calls it at startup instead of the AI-only check, and the server exits listing all problems (names only, no values)
- Required: `DATABASE_URL`, `BASE_URL`, `SAVE_PATH`; in production also `BETTER_AUTH_SECRET` (32+ characters) and `BETTER_AUTH_URL`. Kanidm all three or none; MQTT, `DEV_LOGIN`, `PORT`, `LOG_LEVEL` and AI checked when set. Documented in `.env_example`
- A missing `DATABASE_URL` still fails first in the migration, before the list

---

### SEC-008: App runs without administrator rights ✅ COMPLETED 2026-12-12
**Priority:** Low

**Description:**
Inside its container the app runs with full administrator rights. If an attacker ever found a way to run code in the app, those rights would make further damage easier.

**Acceptance Criteria:**
- [x] The app runs as a normal user in its container
- [x] Uploads, backups and migrations keep working
- [x] Existing deployments can be updated without manual steps, or the steps are documented

**Implementation Notes:**
- `run.sh` starts as root only to hand `SAVE_PATH` to the user `bun`, then runs migrations, maintenance and the server as `bun` via `su-exec` (no capabilities left). Files root wrote earlier are handed over at each start, so updating needs no manual step
- The image starts `run.sh` with `/bin/sh` (the base image ran it in Bun's shell, which has no `exec`). Commands that write files in the container run with `docker compose exec -u bun` (`docs/runtime-traps.md`)

---

### SEC-009: Test helpers can't be switched on in production ✅ COMPLETED 2026-12-12
**Priority:** Low

**Description:**
Some routes exist only for the automated tests. They are off in production, but one wrong setting would switch one of them on without any login. Test helpers shouldn't be part of the production app at all.

**Acceptance Criteria:**
- [x] Routes for tests are not available in the production app, whatever its settings
- [x] The automated tests keep working

**Implementation Notes:**
- The test routes under `/api/e2e/` are removed: one was unused, the other's test now writes to the database itself (`e2e/tests/changelog.spec.ts`); `E2E_TEST_API` is gone
- `scripts/testRoutes.test.ts` fails on a route made for tests or switched on by a test setting

---

### SEC-010: Admin rights end when admin membership ends ✅ COMPLETED 2026-12-09
**Priority:** Low

**Description:**
A member's admin rights are only updated when they log in. Someone removed from the admin group keeps admin rights as long as their login stays active. Removing someone should take effect promptly.

**Acceptance Criteria:**
- [x] After removal from the admin group, admin rights end within a short, known time
- [x] Members who are still admins notice no difference
- [x] The time until a change takes effect is documented

**Implementation Notes:**
- Kanidm's answer counts for 15 minutes; the next admin request after that refreshes the member's Kanidm token and takes the role from the new id token's groups (`src/lib/adminSession.ts`, `src/lib/sessionAccess.ts`). Only one refresh per member at a time: Kanidm ends the login when a refresh token is used twice
- Not confirmed (removed, refused, no answer in 10 seconds) means member until the next login. Kanidm keeps a refresh token 16 hours after its last use, so an admin idle longer logs in again
- The admin plugin's own endpoints (`/api/auth/admin/*`) answer 404; they skipped the app's checks
- Decision in `docs/DECISIONS.md`, time in `.env_example`. Tried against Kanidm's source, not yet against the real server

---

### SEC-011: Logins tied to the member's identity, not their email ✅ COMPLETED 2026-12-10
**Priority:** Low

**Description:**
A Kanidm login is matched to an app account by email address. If an email address could be changed or reused, a login might end up in someone else's account. The match should rely on the member's permanent identity.

**Acceptance Criteria:**
- [x] A Kanidm login always belongs to the same app account, even if the email changes
- [x] Existing members keep their accounts and history
- [x] It is documented which Kanidm settings the app relies on

**Implementation Notes:**
- better-auth 1.7.30 already finds a login by Kanidm's `sub` first; email only links an identity it doesn't know. A `create.before` hook on accounts (`allowKanidmLink` in `src/lib/auth.ts`, rule in `src/lib/kanidmBinding.ts`) allows that only for accounts without a Kanidm link
- A refused login returns to `/login` with a German message; an admin removes the old link on the person's page ("Lösen"), and the next login links again. Members not logged in since the July 2026 id change are refused once
- Kanidm settings the app relies on: `docs/Development.md`; decision: `docs/DECISIONS.md`

---

### SEC-012: Current security updates in the image ✅ COMPLETED 2026-11-30
**Priority:** Low

**Description:**
The base system in the app's image has known, already fixed security issues, and some development tools pull in outdated packages with known issues. Updates should be applied, and new findings should be noticed without someone having to look.

**Acceptance Criteria:**
- [x] The security scan of the image shows no fixed-but-unapplied issues
- [x] Development dependencies have no known high-severity issues
- [x] New findings in the regular scan are reported automatically


**Implementation notes:**
- The Dockerfile runs `apk upgrade --no-cache` for all packages, so each build takes the current Alpine fixes (was: zlib only)
- `.github/workflows/audit.yml` (weekly) also scans the published `:latest` image with Trivy, pinned by digest, and fails on fixed-but-unapplied MEDIUM+ issues; `bun audit` now fails on high findings in dev dependencies too
- jimp 2.2 and shadcn 4.23.1: `bun audit` reports nothing
---

### SEC-013: The gate mentions vulnerabilities and updates ✅ COMPLETED 2026-12-27
**Priority:** Medium

**Description:**
The weekly security check found a fixed issue in the published image, and nobody noticed for six days. Whoever works on the app should see vulnerabilities and waiting updates without having to look for them.

**Acceptance Criteria:**
- [x] At the end of the gate it says whether the published image or the packages have known vulnerabilities
- [x] It names outdated Docker images and the number of outdated packages
- [x] These notes never fail the gate; a source that doesn't answer is reported as not checked
- [x] The published image is checked every day
- [x] A guide says what to do about each note

**Implementation notes:**
- `scripts/gateNotes.ts` runs next to the checks: `bun audit`, `bun outdated`, the last `audit.yml` run and Renovate's "Dependency Dashboard" (both over GitHub's public API, no login)
- No tickets as in msb-homepage: one image and mostly the same fix (a new release) don't need them
- Renovate also watches Trivy and BuildKit, which are named in workflows and a script (`customManagers`)
- Guide: [Updates.md](./Updates.md)

---

## Privacy

What the app stores about people. Background: [Datenschutz.md](./Datenschutz.md)

### PRIV-002: Delete an account ✅ COMPLETED 2026-12-08
**Priority:** Medium

**Description:**
Members can ask to see or delete what the makerspace stores about them (Art. 15 and 17 DSGVO). The app has no way to delete an account; today it's only possible directly in the database. Admins should be able to handle such a request in the app.

**Acceptance Criteria:**
- [x] An admin can see what the app stores about a person
- [x] An admin can delete an account, after a confirmation
- [x] The person's sessions and login connections are removed with it
- [x] Changes the person made stay in the changelog, shown as "Gelöschter Benutzer"
- [x] It is clear what happens with backups that still contain the account

**Implementation notes:**
- "Konten" in the menu, for admins only (`src/routes/users.tsx`, `src/routes/users_.$userId.tsx`). Tokens and passwords are never sent to the page
- The database removes sessions, login connections and the label sheet together with the account (`src/repositories/UserRepository.ts`). A new table with personal data has to be added to `findStoredData` there
- Admins can't delete their own account. Open browsers of a deleted person stay logged in for up to 5 minutes (session cookie cache)
- Existing backups keep the account, and restoring one brings it back; the app says so when deleting and when restoring
- The access at the login service stays: logging in again creates a new account
- A person's changes are shown as a number and a period, not one by one

---

### PRIV-003: Remove expired sessions ✅ COMPLETED 2026-12-08
**Priority:** Medium

**Description:**
Login sessions store the IP address and browser of a member. When a session expires, it stays in the database forever, so these details pile up without any use. Expired sessions should be removed after a while.

**Acceptance Criteria:**
- [x] Sessions are removed some time after they expired
- [x] Active sessions are never affected
- [x] The time they are kept is written down in the privacy information

**Implementation notes:**
- Sessions are removed 30 days after they expired, at the start of the app and then once a day (`src/lib/sessionCleanup.ts`, started in `src/server.ts`). A failed run is logged, and the next one catches up
- Which sessions are removed is tested with the e2e database (`e2e/tests/session-cleanup.spec.ts`)
- `docs/Datenschutz.md` names the 30 days, also in the suggested text for the privacy policy. Backups don't contain sessions

---

### PRIV-004: Check the terms for the AI service ✅ COMPLETED 2026-12-08
**Priority:** Medium

**Description:**
Photos are sent to Google Gemini for the AI description and the photo search. Depending on the kind of access, Google may use what is sent to improve its services, and the data leaves the EU. The makerspace needs to know the terms that apply, to decide whether they are acceptable and what the privacy notice has to say.

**Acceptance Criteria:**
- [x] It is known which kind of access and which terms the app uses
- [x] It is decided whether a data processing agreement is needed and, if so, it exists
- [x] The privacy notice names the transfer and where the data goes
- [x] If the terms aren't acceptable, a way to change them is decided (e.g. a different access or provider, see AI-004)

**Implementation notes:**
- Paid API access (confirmed 2026-11-30). Under the terms of 2026-03-23, checked 2026-12-08, Google doesn't use photos and answers to improve its products, and logs them for a limited time to detect misuse
- Google's data processing agreement is part of these terms, so no separate one is needed
- `docs/Datenschutz.md` names the transfer, also in the suggested text for the privacy policy. It only covers Gemini: with other models in `AI_MODELS`, their providers have to be added

---

### PRIV-005: Keep server logs only as long as needed ✅ COMPLETED 2026-12-09
**Priority:** Low

**Description:**
The server keeps the app's output and access logs, which can contain IP addresses. Until recently, the app's output also contained names, email addresses and session tokens. How long logs are kept should be decided and set up, and the old logs with personal data removed.

**Acceptance Criteria:**
- [x] The logs written before the logging fix are deleted
- [x] It is decided how long logs are kept, and the server keeps them only that long
- [x] The privacy notice states how long logs are kept

**Implementation Notes:**
- About 14 days for the app, the database and the proxy, through journald on the server; setup in `docs/Logs.md`
- The old logs belonged to the replaced containers and were deleted with them
- `docs/Datenschutz.md` names the period, and now also the proxy's access logs with IP addresses, which its suggested text had left out

---

### PRIV-006: Keep backups only as long as needed ✅ COMPLETED 2026-12-09
**Priority:** Low

**Description:**
Backups contain accounts and the changelog, and they stay until an admin deletes them. Deleting an account doesn't reach older backups, and restoring one brings deleted accounts back. How long backups are kept should be decided, and backups older than that should go away.

**Acceptance Criteria:**
- [x] It is decided how long backups are kept
- [x] Older backups are removed, or admins are reminded to remove them
- [x] Restoring a backup doesn't silently bring back accounts that were deleted on purpose
- [x] The privacy notice states how long backups are kept

**Implementation Notes:**
- Backups are removed after 90 days, at the start and once a day; the newest three always stay (`src/lib/backupRetention.ts`). The age comes from the file name, and only files the app made are removed. Not on development machines
- Deleting an account remembers its random id (`deleted_users`), which is also part of backups (format 4). Restoring leaves these accounts out and says how many
- Accounts deleted earlier were added if they had changes in the changelog; others can't be found any more
- `docs/Datenschutz.md` names the period. Downloaded copies are up to whoever made them

---

### PRIV-007: Names in the changelog
**Priority:** Low

**Description:**
The changelog stores who changed what and shows it to all logged-in members, without a time limit. The makerspace should decide on what basis this is done and whether old entries, or the names in them, should be removed after some time, so the changelog keeps its purpose without storing more than needed.

**Acceptance Criteria:**
- [ ] The legal basis for storing and showing names in the changelog is decided
- [ ] It is decided whether and when old entries or the names in them are removed
- [ ] The app follows that decision
- [ ] The privacy notice describes it

---

### PRIV-008: Forget external borrowers
**Priority:** Low

**Description:**
Lendings to external parties keep their name and contact without a time limit. Once an item is back and some time has passed, the makerspace no longer needs to know who had it or how to reach them.

**Acceptance Criteria:**
- [ ] The makerspace decides how long the name and contact of an external borrower are kept after the item came back
- [ ] After that time they are removed; the lending itself stays in the history
- [ ] The privacy notice describes it

---

### PRIV-009: Admins decide whether visitors see where things are ✅ COMPLETED 2026-12-13
**Priority:** High

**Description:**
Anyone without a login can see where every item is kept. In future that should be for members only. Today not every member has a login yet, and they still need to find things, so for now an admin decides whether visitors who are not logged in see locations.

**Acceptance Criteria:**
- [x] An admin can switch on or off whether visitors who are not logged in see locations
- [x] When it is off, visitors see no locations: not on item pages, in search results, on the location pages or through a label's link
- [x] When it is off, a visitor who opens a location is asked to log in instead
- [x] Members who are logged in always see locations
- [x] The setting is kept when the app restarts, and changing it is recorded in the changelog

**Implementation notes:**
- `settings` table with one row (migration `0015_settings`), `SettingsRepository`; changes go through `tracked("settings", …)`, so they are in the changelog and can be undone
- `/settings` (admins) with `VisitorLocationsSwitch`; on by default
- `locationAccessMiddleware` adds `seesLocations`; location functions refuse with `locationsNeedLogin`, item, group and most-viewed functions leave locations out (`src/lib/hiddenLocations.ts`); the router context carries `seesLocations` for links and the item page
- `/img/locations/*` is refused to visitors when off and is never cached publicly
- Not in backups (`EXCLUDED_TABLES`): a restore mustn't change who sees locations
- `e2e/tests/visitor-locations.spec.ts` runs in its own Playwright project, since the setting is global

---

## Operations

Backups, releases and running the app.

### OPS-002: New version with every deployment ✅ COMPLETED 2026-12-12
**Priority:** Medium

**Description:**
Every deployment should get its own version number, shown in the app, so it's clear which state is running. The type of version change should follow from the changes since the last version (e.g. derived from conventional commits: fixes → patch, features → minor).

**Acceptance Criteria:**
- [x] Every deployment has a new, unique version
- [x] The running version is visible in the app
- [x] The version change type is derived from the changes since the last version
- [x] It's traceable which changes are in which version

**Implementation Notes:**
- Every deployment is a version tag; CI builds the image for it. The footer shows the version from `package.json`
- `bun run release:version` (`scripts/releaseVersion.ts`) derives the step from the commits since the last tag: breaking → major (minor below 1.0.0), `feat` → minor, else patch; `/release` uses it, takes an override and writes the changelog section for the version

---

### OPS-004: Clean up unused images ✅ COMPLETED 2026-12-12
**Priority:** Low

**Description:**
Images of deleted items and locations, and images that were replaced, stay on the server so that undoing a change from the changelog brings the image back. Over time, images that nothing can restore anymore pile up. An admin should be able to free that space without breaking anything that's still shown or can still be undone.

**Acceptance Criteria:**
- [x] An admin can remove images that no item, location or changelog entry refers to
- [x] Images that are shown or can be restored via undo are never removed
- [x] The admin sees how many images and how much space would be freed before confirming
- [x] Backups and restores keep working as before

**Implementation Notes:**
- Section "Ungenutzte Bilder" on `/backup` (`components/UnusedImages.tsx`, `src/actions/imageActions.ts`): search shows count and space, deleting asks first and works the list out again at that moment; resized copies in `.cache` go too
- Kept: every name in items, locations and changelog values (`ImageReferenceRepository`), and images younger than a day (a save stores pictures before its row). With images but no names at all, nothing is removed (`src/lib/imageCleanup.ts`)
- Backups still contain all images. On the dev copy: 99 of 631 images, 63 MB. The e2e app and runner share an uploads volume for the test

---

### OPS-007: Store smaller images ✅ COMPLETED 2026-12-12
**Priority:** Low

**Description:**
Photos taken with a phone are stored in full size, although the app never shows them that large. They fill the server, make backups bigger and take longer to load and process. Images should be stored in a size that is enough for everything the app shows.

**Acceptance Criteria:**
- [x] New item and location photos are stored no larger than the app needs to show them sharply
- [x] Photos still look sharp in the largest view, also on high-density screens
- [x] Uploading from a phone gets faster, not slower
- [x] Existing images keep working; shrinking them is optional

**Implementation Notes:**
- The browser has shrunk cropped photos to 1600 px since 2026-11-15 (`imageSize.ts`); the server now also shrinks anything larger before storing it (`src/lib/imageShrink.ts`), in its own format, upright and without EXIF data. GIFs stay as they are
- `scripts/shrink-images.ts` shrinks older stored images under their own names; it reports only unless called with `--apply` (`docs/Development.md`). On the dev copy: 390 of 631 images, 378 MB → 130 MB

---

### OPS-008: Don't publish an image whose tests fail ✅ COMPLETED 2026-12-14
**Priority:** Medium

**Description:**
After a push, the Docker image is built and published independently of the end-to-end tests. An image can be published while its tests are red, and a release may ship broken code. Building and testing should still run at the same time, so nothing gets slower, but a failing test must stop the image from being published.

**Acceptance Criteria:**
- [x] Build and tests run in parallel after a push
- [x] The image is published only when all tests passed
- [x] A failed test run is visible on the commit and says which tests failed
- [x] A release tag whose tests fail publishes no image

**Implementation notes:**
- `main.yml` (release tag): `checks` (lint, typecheck, unit tests; new `checks.yml`), `e2e-tests` (now also `workflow_call`) and `build` run in parallel; `publish` needs all three and pushes the image built by `build` (kept as artifact for a day)
- Pushes to main run checks and e2e as before, without an image. Failed e2e tests: marked on the commit by Playwright's github reporter, and listed on the run page (`scripts/ci/failed-tests.py` reads the JUnit report)
- The workflow fitness test allows the repository's own workflows (`./.github/workflows/…`). Verified with the first release after it


---

### UX-065: Location search also finds the description ✅ COMPLETED 2026-12-14
**Priority:** Medium

**Description:**
Searching for a location only looks at its name. Many locations say in their description what they hold or where exactly they are ("Schrank hinter der Tür", "Lötzubehör"), and a search for those words finds nothing. The location search should also find a location by words in its description, while locations whose name matches still come first.

**Acceptance Criteria:**
- [x] A location is found by a word that appears only in its description
- [x] Locations whose name matches are listed before those that match only by description
- [x] This works everywhere locations are searched: the location picker, the location search and the assistant
- [x] A search still answers about as fast as before

**Implementation notes:**
- `LocationRepository.search` matches name or description and sorts name matches first, then by name; the picker, the label page's location search and the MCP `search_locations` all use it
- Under 1 ms on the dev data (136 locations); e2e test in `item-location-picker.spec.ts`

---

### UX-066: "1 Etikett", not "1 Etiketten" ✅ COMPLETED 2026-12-16
**Priority:** Low

**Description:**
The label page's summary says "1 Etiketten auf 1 Bogen." when a single label is on the list. It should use the singular for one label (and one sheet).

**Acceptance Criteria:**
- [x] One label reads "1 Etikett"
- [x] Several labels and sheets read as before

**Implementation notes:**
- `sheetSummary` in `src/lib/labelSheetPrint.ts` picks singular or plural for labels and sheets; unit tested

---

### UX-067: The description of a new item behaves like the other fields ✅ COMPLETED 2026-12-16
**Priority:** Low

**Description:**
On the add-item form, the description field of a new item starts without a value while all other fields start empty. The browser warns about this, and the field may not take over what the AI analysis or a barcode suggests as reliably as the others.

**Acceptance Criteria:**
- [x] The description of a new item starts empty like the other fields, without a warning
- [x] Suggestions from the AI and from a barcode fill the description as before

**Implementation notes:**
- The description field binds `value ?? ""` like the other text fields, so it is controlled from the start

### UX-068: Stats chart axis shows each value once ✅ COMPLETED 2026-12-16
**Priority:** Low

**Description:**
On the stats page, when the highest value in a chart is 1 or 2, the value axis repeats a number (for example 0, 1, 1). It looks broken and suggests a scale that isn't there.

**Acceptance Criteria:**
- [x] With a highest value of 1 or 2, every number on the value axis appears once
- [x] The axis for larger values looks as before

**Implementation notes:**
- `niceTicks` never steps below 1, since counts are whole; unit tests for 1, 2 and 3

### UX-069: Hide and show chart lines from the legend ✅ COMPLETED 2026-12-14
**Priority:** Low

**Description:**
In the changes-per-day chart, a large line (such as changes) flattens the others. Clicking an entry in the legend should hide or show its line, so the remaining lines can be read on their own scale.

**Acceptance Criteria:**
- [x] Clicking a legend entry hides its line, clicking again shows it
- [x] The scale and the values of the chosen day follow the visible lines
- [x] The last visible line can't be hidden
- [x] Hidden entries are recognisable without colour, and screen readers announce the state

**Implementation notes:**
- Legend entries are toggle buttons (`aria-pressed`), hidden ones struck through with a faded line sample; the rule lives in `components/stats/lineChart/hiddenSeries.ts`
- The data table keeps all values; the selection isn't kept across reloads

### UX-070: The search keeps what was searched ✅ COMPLETED 2026-12-15
**Priority:** Medium

**Description:**
After pressing Enter, the results page shows an empty search field, so a search can't be refined without typing it again, and a new search drops every filter that was set. On a phone the empty field also keeps the keyboard open over the results. The search field should show the current search, and refining it on the results page should keep the filters. (From the search review, 2026-12-15.)

**Acceptance Criteria:**
- [x] On the results page the search field shows the current search
- [x] Changing the text on the results page keeps the active filters; a search started on any other page starts without filters
- [x] After a search on a phone the keyboard closes and the results are visible

**Implementation notes:**
- The header field shows the free text of `/items?q=`; `refineSearch` (`src/lib/searchQuery.ts`, unit and property tests) keeps the active filters, adds filters typed into the field, and leaves a search without active filters as typed
- The instant results while typing use the same combined query; the unchanged text opens no panel. Enter blurs the field, which closes a phone's keyboard
- Changes the UX-007 rule "a new search from the header starts without filters" for the results page only

---

### UX-071: Full-screen search on the phone ✅ COMPLETED 2026-12-16
**Priority:** High

**Description:**
On a phone the instant results under the search field are half covered by the keyboard on the home page and only just fit under the header field; the list can't be scrolled, can't be closed by touch, and doesn't say how many items were found. A row shows only the innermost place, although the place is usually the answer. On a phone, the search should open as a full screen of its own that works with the keyboard open. (From the search review, 2026-12-15.)

**Acceptance Criteria:**
- [x] On a phone, tapping the search field on the home page or in the header opens a full-screen search with a way to cancel
- [x] With the keyboard open, the results scroll on their own and the way to all results stays visible above the keyboard, with the number of results
- [x] A result shows the photo, the name, the place as a path (shortened from the left), and whether the item is missing or used up
- [x] With an empty field, logged-in members see their last searches on this device, and everyone sees "search by photo" and "scan label"
- [x] The results can be used with the keyboard and a screen reader (arrow keys, number of results announced); back closes the search
- [x] On a computer the search works as before

**Implementation notes:**
- `components/ItemSearch.tsx` turns into the full-screen search below `md` (`useIsPhone`); the open state is a history entry (`src/hooks/useSearchSheet.ts`), so back closes it and a result or "all results" replaces it
- Sized to the visual viewport above the keyboard (`useVisibleViewport`); the page behind is inert and pinned (`useModalOutside`), and swipes only scroll the result list (`useTouchScrollOnlyIn`, for iOS Safari)
- Rows in `components/search/SearchResultList.tsx` (listbox, arrow keys via `aria-activedescendant`); the place path comes with the search results (`locationPath`, hidden from visitors like the location) and is cut from the left by CSS
- Empty field: last five searches of logged-in members in local storage (`src/lib/recentSearches.ts`), "Mit Foto suchen" where allowed, "Etikett scannen" opens item and location labels (`src/lib/labelScan.ts`)
- "Alle N Ergebnisse anzeigen" and the announced count come from `src/lib/searchResultsText.ts`; a text search shows "100+" at its limit
- "Mit Foto suchen" appears only where the photo search is allowed, so visitors see only "Etikett scannen"
- Checked in Safari on an iPhone by Falk: scrolling the results leaves the page still

---

### UX-072: Search results as a list that shows where things are ✅ COMPLETED 2026-12-16
**Priority:** Medium

**Description:**
The results page shows large photo tiles: two per phone screen, with the place in small grey text, no item number, and nothing at all for items without a place. "Missing" and "used up" are plain text, there is no loading state, and a search without results ends in one grey sentence. Search results should be a compact list that answers "where is it?" in the MakerSpace styleguide's look, with clear loading and empty states. (From the search review, 2026-12-15.)

**Acceptance Criteria:**
- [x] Search results are rows with photo, name, place, status and item number; about four or five fit on a phone screen
- [x] "Missing", "used up" and "no place" look like the styleguide's status labels and can be told apart without colour
- [x] "All items" without a search keeps the photo tiles, with the same status labels
- [x] While searching, the earlier results stay or placeholder rows show
- [x] Without results, the page names the filters that cause it and offers a way out, with the number of results each way out would give
- [x] Tags look the same everywhere in the app, including on the item page

**Implementation notes:**
- `components/ItemRows.tsx`: rows with a large photo, name and the place path in quiet text; columns with a head row on a computer. The item number and the category were tried and left out (Falk, 2026-12-16)
- Status labels in `components/item/StatusPill.tsx` (Vermisst: yellow with two bars; Leer and Kein Ort: dashed with a circle), rules in `src/lib/itemStatus.ts`; "Kein Ort" only for viewers who see places. Also on the tiles and in the instant results
- While a changed search loads, the earlier results stay faded and `aria-busy` (`components/search/Pending.tsx`)
- No results: `components/search/NothingFound.tsx` names the filters and offers each way out that finds something, counted by `fetchWayOuts` (`src/lib/searchWayOuts.ts`)
- Tags on the item page on Grüner Fond without a border; the narrowing chips follow in UX-073. The photo search keeps its tiles for comparing photos

---

### UX-073: Narrow the search with tags, categories and states ✅ COMPLETED 2026-12-16
**Priority:** Medium

**Description:**
The "narrow down" suggestions show no counts, flood small result sets (3 results, 12 suggestions), stop at 12 with no way to the rest, take several rows on a phone before the first result, and offer tags that are already the search word. Categories can't be chosen at all, and rarely used filters ("without place", "missing", "used up") take the prominent spot. Narrowing should be one swipeable row of the most useful suggestions with counts, everything else one tap away. (From the search review, 2026-12-15.)

**Acceptance Criteria:**
- [x] Suggestions show how many results remain; only suggestions that leave at least two results and fewer than all are shown, none that repeat a search word
- [x] Small result sets (six or fewer) show no suggestions
- [x] Suggestions are one row that can be swiped sideways; "more" at its start opens all tags of the results with type-ahead, the categories, and the states (without place, missing, used up, and without photo once UX-010 exists)
- [x] Active filters appear as one clearly highlighted row, each removable; one action resets all filters and keeps the search text
- [x] "All items" without a search also offers narrowing by the most used tags and categories
- [x] Every filter state is in the link: reloading or sharing gives the same list, back removes the last filter
- [x] Counts are right also for searches with many results
- [x] Logged-in members find items without a place from the home page (superseded 2026-12-16: Falk removed the buttons below the home search; the way is "Alle Items" → "Mehr…")

**Implementation notes:**
- `src/lib/searchFacets.ts` counts tags, categories and states of the results (pure, unit tested); `suggestedTags` gives the chips: more than 6 results, at least 2 and fewer than all, no searched words or their synonyms
- `components/search/NarrowSearch.tsx`: `ActiveFilters` (green chips with ×, "Filter zurücksetzen" from two filters on, keeps the text) and `NarrowRow` (swipes on a phone, wraps on a computer, "Mehr…" first); the "Mehr…" dialog (full screen on a phone) has Zustand, Kategorien and Schlagworte with type-ahead, and closes once a choice changes the search
- The results page loads all matches (`searchAllItems`, up to `MAX_FILTER_RESULTS`), so counts are right; the panel while typing stays at 100
- `/items` without a search: `ItemRepository.overallFacets` (top tags, categories, state counts) via `fetchItemFacets`
- Home page: "Items ohne Ort" for logged-in members; desktop result photos grew to 128 px with `sizes`
- The chip's touch area sits on its × only, and wrapped rows keep 12 px apart, so 44 px touch areas don't overlap

---

### UX-074: Collect labels from the item's menu ✅ COMPLETED 2026-12-16
**Priority:** Medium

**Description:**
Collecting labels for a sheet needed a mode started on the label page; only then did item and location pages offer adding them. Most people never found the mode. Collecting should work like collecting items to lend: from the item's menu, any time, with the count in the main menu.

**Acceptance Criteria:**
- [x] The item's "more" menu offers collecting it for labels, and taking it off again
- [x] The main menu shows how many labels are collected
- [x] No mode has to be started or ended; the label page still lets people search and add
- [x] Collected labels kept so far stay on the list

**Implementation notes:**
- "Für Etiketten sammeln" in `ItemMoreMenu`; "Etiketten drucken (N)" in `SiteMenu`
- The collecting mode, its toggle on the label page and the header indicator are gone; `collecting` left the stored state (old states parse, the field is dropped)
- Until UX-076, the location page shows its three label buttons to members always

---

### UX-075: The location page shows the place first ✅ COMPLETED 2026-12-16
**Priority:** High

**Description:**
After scanning a box's label, its contents start below the first phone screen. Above them are a generic "Locations" heading, a second search field and the way to the place shown twice. An unknown or deleted location silently shows the top level, so an old label looks like a failed scan. The words "Location" and "Ort" are mixed. (From the location review, 2026-12-16.)

**Acceptance Criteria:**
- [x] The place's name is the page heading, with its path on one line and how many sublocations and items it holds
- [x] On a phone, the first contents are visible without scrolling after a scan
- [x] The location search is on the overview of all places only
- [x] An unknown or deleted place says so and offers the search
- [x] The app says "Ort" / "Orte" everywhere, also in the header

**Implementation notes:**
- The place's name is the h1 (`CurrentLocationCard` `headingLevel`), with `locationSummary` ("33 Unterorte · 2 Items", "Noch leer"; unit tested); the overview is headed "Orte"
- The path is one line that scrolls sideways and starts at its end, beginning with "Alle Orte" and joined with "›"; also in the pickers
- The location search shows only on the overview (`LocationBrowser` `searchable`); "Neuer Ort" sits next to "Unterorte"; "Weg zu diesem Ort" moved below the contents
- `fetchLocationView` returns `unknown` for an id that doesn't exist; the page says so above the overview
- "Location" became "Ort" in all UI texts, errors and the changelog; URLs stay `/locations`

---

### UX-076: Location actions in a bar and a "more" menu ✅ COMPLETED 2026-12-16
**Priority:** High

**Description:**
A location page shows up to seven small, mostly icon-only buttons of equal weight next to its name, and a large QR block at the end of every page. Deleting disappears without a word when the place isn't empty. The item page has a bar with the main actions and a "more" menu; the location page should match it. (From the location review, 2026-12-16.)

**Acceptance Criteria:**
- [x] Members see a bar at the bottom with "Einräumen", "Bearbeiten" and "Mehr" ("Einräumen" follows with UX-079, decided 2026-12-16)
- [x] "Mehr" holds a new sublocation, printing the label, the QR code, changing the photo, the three label-sheet entries and deleting
- [x] Deleting is always listed and says why it isn't possible when the place isn't empty
- [x] Visitors get no bar and are told what logging in offers (a bar with only that hint and "Anmelden", as on the item page, decided 2026-12-16)
- [x] On a computer, the actions sit next to the heading

**Implementation notes:**
- `LocationActionBar` (phone, `md:hidden`) and `LocationHeadingActions` (computer) in `components/location/LocationActions.tsx`; `LocationsToolbar` is gone
- Shared with the item page: `ActionBarFrame`/`VisitorBar` (`components/ActionBar.tsx`) and `MoreMenu`/`MenuEntry` (`components/MoreMenu.tsx`); `MenuEntry` takes `blockedBecause`, shown below and linked as its description
- `whyNotDeletable` in `locationSummary.ts` (unit tested); the QR block left the page, the QR code is in "Mehr" (decided 2026-12-16: visitors no longer see it)
- The image dialog opens from the menu and says "Bild ersetzen" when there is one; with markers "Bild ersetzen" goes to the three-step page as before

---

### UX-077: The location photo shows where things are ✅ COMPLETED 2026-12-16
**Priority:** High

**Description:**
The photo of a shelf or room is a small thumbnail that must be tapped. Opened, its markers are small unnamed dots that ignore taps, any tap closes the photo, and it can't be zoomed. An opened photo also stays open on the next place. Finding a box on a shelf via its photo doesn't work on a phone. (From the location review, 2026-12-16.)

**Acceptance Criteria:**
- [x] The photo is shown large on the page; on a computer it sits left of the lists
- [x] Sublocation markers are numbered like the list rows; items are told apart from sublocations
- [x] Tapping a marker names it and offers to open it
- [x] The photo opens full screen with zoom, as on the item page
- [x] Each sublocation row can show where it is on the photo
- [x] Going to another place starts with its photo closed

**Implementation notes:**
- `LocationPhotoMap`: the whole photo fills the width up to 60 % of the screen height (75 % on a computer); markers are buttons, a tap shows a bubble that leads there, a tap beside it or Escape closes it
- `collectMarkers` numbers marked sublocations in list order (unit tested); `MarkerBadge` draws numbers and item packages, the chosen one in Mitglieder-Gelb (new colour role `highlight`, decided 2026-12-16)
- Tiles carry the number and a pin "auf dem Foto zeigen" that scrolls up and opens the bubble
- `PhotoViewer` takes `spots` and `onOpenSpot`: in full screen the markers keep their size, can be tapped while zoomed and open their place
- On a computer the photo sits left (sticky), the lists right; the chosen marker is kept per place, so another place starts without one
- The touch-area check skips markers on a photo (`data-photo-markers`): they sit where things are and may cover each other

---

### UX-078: The contents of a place as rows ✅ COMPLETED 2026-12-16
**Priority:** Medium

**Description:**
Sublocations and items are name-only tiles. A full box of 45 items is eight phone screens long, shows no state such as missing or used up, and can't be narrowed. A room reports "0 items" with an empty-state icon although its cupboards are full, and sublocations don't say what they hold. (From the location review, 2026-12-16.)

**Acceptance Criteria:**
- [x] Sublocations are rows with photo and how many sublocations and items each holds
- [x] Items are rows with photo, name and state, as in the search results
- [x] From about ten items, the list can be narrowed by typing
- [x] A place with sublocations but no own items shows no empty state for items; an empty place says so calmly

**Implementation notes:**
- `LocationRepository.contentsOfChildren`: per sublocation its own sublocations and all items below it, one recursive query; `SublocationRows` shows them with number and pin (UX-077); the location pickers keep their tiles
- Items use `ItemRows` with `inPlace` (no place, phone layout also on a computer); `LocationItems` filters from `FILTER_FROM` (10) with `filterByText` (name and description, every word, ignoring case and accents; unit tested)
- Sublocations and items are sorted with `byName` (numbers in order, "Box 9" before "Box 10"; unit tested), so marker numbers stay stable
- No item section without own items; an empty place says "Hier liegt noch nichts."
- Lent items aren't marked in the rows, as in the search results

---

### UX-079: Put things away from the place you're at ✅ COMPLETED 2026-12-16
**Priority:** Medium

**Description:**
Standing at a box, there is no way to put an item into it: one has to open the item and browse back to this place. A new item can't be created here either. (From the location review, 2026-12-16.)

**Acceptance Criteria:**
- [x] "Einräumen" lets a member find an item by scanning its label or by searching, and puts it into this place
- [x] Optionally its position on the place's photo can be marked
- [x] The move can be undone right after
- [x] A new item can be created with this place already chosen

**Implementation notes:**
- `PutAwayDialog` (`components/location/`): full screen on a phone, a small camera (`frameClassName` on `QrScanner`/`CameraScanner`) above a search; the search field isn't focused on opening, and while searching the camera hides so the field sits at the top (decided 2026-12-16)
- Results say where the item is now; a tap puts it here at once, the dialog stays open with a list "Eingeräumt" (Rückgängig, and Markieren when the place has a photo); saving goes through `useSaveAndReload`
- Server fns `putItemAway` and `undoPutAway`; undo restores location, marker and missing report from the last changelog entry, only while that entry is the user's move here (`putAwayUndone` in `src/lib/putAway.ts`, unit tested)
- "Neues Item hier anlegen" (dialog and "Mehr") opens `/items/add?in=<id>`: the button reads "In „Ort“ ablegen", marks on the photo if there is one, and returns to the place; "Anderen Ort wählen" opens the picker (decided 2026-12-16)
- iPhone Safari: a dialog opened while the keyboard closes took no taps on its lower half; `closeKeyboard()` (`src/lib/closeKeyboard.ts`) runs before the add form goes on (runtime-traps, "iPhone Safari")

---

### UX-080: Edit a place in one go ✅ COMPLETED 2026-12-16
**Priority:** Medium

**Description:**
Editing a place is spread over an edit page, a photo button with two different flows and per-sublocation markers. The create form has the photo, the edit form doesn't. Save buttons sit at the end of long pages, and the phone's back gesture leaves the whole flow and drops what was entered without asking. (From the location review, 2026-12-16.)

**Acceptance Criteria:**
- [x] Name, description, parent and photo of a place are edited on one page
- [x] Saving is within reach of the thumb on a phone
- [x] Back goes one step back; leaving with unsaved changes asks first
- [x] Creating, editing and the photo steps look and behave the same

**Implementation notes:**
- `LocationEditor` (`components/location/edit/`) serves `/locations/$id/edit` and the new `/locations/new?in=<parent>`; one "Speichern"/"Anlegen" saves name, description, place, marker and photo together, in a bar at the bottom (`EditorForm`, `ActionBarFrame`)
- Steps (choosing the parent, marking, the photo) are history entries via `useStepHistory` (`?step=n`); leaving with changes asks "Änderungen verwerfen?" (`useBlocker`; `hasChanges` in `src/lib/locationDraft.ts`, unit tested). Each step runs the route's `beforeLoad`, so it waits for the login check
- The photo is a step: cropping with "Übernehmen", or over markers the three replace steps (now with the bottom bar, ending in "Übernehmen"); `updateLocation` takes the marker moves and saves all in one changelog group. The image dialog and the `/image` page are gone (the old link redirects to the edit page's photo step)
- "Neuer Ort"/"Neuer Unterort" open the page; creating a place inside the item's location picker keeps its inline form, with the same fields and bar
- Not done: removing a photo (decided 2026-12-16)


---

### UX-081: Searching part of a word puts the best matches first ✅ COMPLETED 2026-12-16
**Priority:** Medium

**Description:**
Members often type only the start of a word. A search for "multi" finds the digital multimeters, but they don't come first: items that only mention the word in passing rank above them. Whoever searches with a word start expects the items whose name begins that way at the top. (From IDEAS.md, 2026-12-16.)

**Acceptance Criteria:**
- [x] Items whose name contains a word starting with the searched text come before items that only have it in other fields
- [x] "multi" lists the digital multimeters at the top
- [x] Searching whole words ranks as before

**Implementation notes:**
- `textMatch` (`ItemRepository`) sorts by a name tier before the score: 2 a word of the name starts with the text (`\m` regex, `wordStartRegex`) or the name has it as a word (full text under weight A, so stems count), 1 the name has it inside a word (`Digitalmultimeter`, decided 2026-12-16), 0 elsewhere; the dev ranking panel shows it as "Namensstufe"
- Names with the whole word keep their order; compounds that start with the word now come before mentions in the description only ("schraube" → Schraubendreher first)
