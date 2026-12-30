# Changelog

All notable changes to MSB Inventory will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## 2026-12-30 (release 0.23.0)

### Added
- **UX-085: How-to videos** - Three short videos show how to add an item, reorder and lend on a phone; they are on the new page "Anleitungen", without login, and on the home page until watched or hidden

## 2026-12-27 (release 0.22.0)

### Changed
- **PRINT-009: Readable labels on larger rolls** - Large PM270 labels have a clean font with a bold ID, a larger QR code and the full "MakerSpace Bonn" logo across the bottom; P21 labels and the low strip look as before

### Fixed
- **UX-084: The logo in the header is one link** - Clicking anywhere on it leads home, and it can no longer be selected as text

### Security
- **SEC-013: Vulnerabilities and updates are noticed** - A daily check looks for known vulnerabilities, and the quality gate lists available updates
- **All packages and images updated** - Includes the fix for the `busybox` vulnerability in the published image

## 2026-12-16 (release 0.21.0)

### Added
- **UX-082: Consumables can be told apart** - A blue "Verbrauchsmaterial" label on the item page, in results and lists; "Nur Verbrauchsmaterial" limits the search

## 2026-12-16 (release 0.20.1)

### Fixed
- **Release 0.20.0 is published** - Two long browser tests get more time on CI, where they stopped the 0.20.0 image; contains everything listed under 0.20.0

## 2026-12-16 (release 0.20.0)

### Added
- **LEND-012: Lendings show up in the Discord channel** - With a webhook set in the settings, each lending is posted with the item's photo, link and period, never who borrows; a return replaces it with a short "Wieder da" post that disappears after 7 days
- **STOCK-003: Note what to reorder** - "Nachbestellen" asks for an optional note and shop link; the note shows on the item and the shopping list until it is refilled, the shop is kept as a source

### Fixed
- **LEND-005: Visitors aren't taken for the external borrower** - Logged out, an item lent to externals no longer shows "(du)" and "Absagen"

## 2026-12-16 (release 0.19.1)

### Fixed
- **UX-058: "Kurz mithelfen" stays hidden without flashing** - Once closed, the section no longer shows briefly when the home page loads; it comes back after seven days

## 2026-12-16 (release 0.19.0)

### Added
- **UX-074: Collect labels from the item's menu** - Labels for a sheet are added from any item or location menu, without starting a mode first; the main menu shows the count
- **UX-079: Put things away from the place you're at** - A location page puts an existing item into this place or creates a new one there

### Changed
- **UX-075: The location page shows the place first** - Name, path and contents come first after scanning a label; an unknown or deleted location says so instead of showing the top level
- **UX-076: Location actions in a bar and a "more" menu** - As on the item page; deleting a place that isn't empty explains why it can't
- **UX-077: The location photo shows where things are** - A large photo with numbered, named markers that lead to the sublocation; it can be zoomed
- **UX-078: The contents of a place as rows** - Sublocations and items as rows with photo and state, with counts that include what nested places hold, and a filter
- **UX-080: Edit a place in one go** - Name, description, parent, photo and markers on one page, saved from a bar at the bottom; back goes one step and leaving with unsaved changes asks first
- **UX-081: Word starts rank first** - Searching the start of a word ("multi") lists the items whose name has a word starting with it first, then names with it inside a word

## 2026-12-16 (release 0.18.0)

### Added
- **LEND-002: Lending rule from Claude** - Claude Code can mark an item as not lendable (and read it), e.g. when it marks consumables

### Fixed
- A unit test of the image route no longer times out under the full test run

## 2026-12-16 (release 0.17.0)

### Added
- **STOCK-002: Shopping list** - "Einkaufsliste" in the menu lists used-up consumables with where they were bought; entries can be ticked off as ordered (with who and when) and as refilled, with undo. Members see what is still to get on the home page
- **UX-073: Narrow the search** - One swipeable row of tags with counts, and "Mehr…" with all tags, categories and states; active filters are one highlighted row with "Filter zurücksetzen". "Alle Items" offers the most used tags and categories
- **UX-010: Items without a photo** - "Ohne Bild" in "Mehr…"; members add a photo from the list and come back to it
- **UX-071: Full-screen search on the phone** - With recent searches, photo search, label scanning and a clear button
- **UX-072: Search results as rows** - Larger photo, the place, and states like "Vermisst" or "Leer"; a search that finds nothing offers ways out
- **UX-070: The search keeps what was searched** - The field shows the current search, and refining it keeps the filters

### Changed
- The buttons below the home page search are gone; the menu leads to items and locations
- Migration 0024 adds who ordered an item and when (STOCK-002)
- Dependency updates (Renovate)

### Fixed
- **UX-068** - The stats axis no longer repeats a number when the highest value is 1 or 2
- **UX-066, UX-067** - Listed under 0.16.0 too early; fixed in this release
- The phone menu scrolls when it is taller than the screen

## 2026-12-14 (release 0.16.0)

### Added
- **UX-065: Location search finds descriptions** - Searching for a location also finds words in its description; locations whose name matches come first
- **UX-069: Hide chart lines** - In "Änderungen pro Tag", a click on a legend entry hides or shows its line; the scale follows the visible lines, and one line always stays

### Changed
- **UX-037: Styleguide colours in changelog and statistics** - Added, changed and deleted use the styleguide's green, MINT-Blau and red; chart lines are also solid, dashed and dotted, so they can be told apart with red-green colour blindness
- **UX-038: Styleguide look finished** - The header search field looks like the styleguide's app bar field and focuses in Markengrün; dark mode has no soft shadows, dialogs and search results are set apart by line and lightness
- Migration 0023 adds checks that the changelog only stores known kinds of entries and changes (ARCH-019)
- Code: data access in one place (ARCH-019), the largest parts split up (ARCH-018), one level of abstraction per function (ARCH-007), checks before each commit and a one-day wait for new package versions (ARCH-010)

### Fixed
- **UX-066** - The label page says "1 Etikett" instead of "1 Etiketten"
- **UX-067** - The description of a new item starts empty like the other fields
- An unsaved photo in "Bild hinzufügen" on the locations page no longer stays behind when the dialog goes away

## 2026-12-14 (release 0.15.1)

### Changed
- **OPS-008: No image without green tests** - A release builds its image while lint, typecheck, unit and e2e tests run, and publishes it only when all of them passed; failed tests are listed on the run page. Lint, typecheck and unit tests now also run on every push

## 2026-12-14 (release 0.15.0)

### Added
- **UX-050: Item details from a product barcode** - "Barcode scannen" in the item form: scan or type a product barcode, and the AI suggests name, description, manufacturer, model, tags, properties and links from the product data; the barcode is suggested as property "EAN". Nothing typed is overwritten
- **PRINT-005: Battery warning** - Below 30 % a label printer is marked "bald laden", and the print dialog says to charge it
- **PRINT-004: Printer status kept across restarts** - The printers page shows the last known status of each printer and of the broker connection right after a restart, with its age

### Changed
- The content security policy allows WebAssembly (`'wasm-unsafe-eval'`) for the barcode reader; JavaScript `eval` stays blocked
- Migration 0022 adds the table for the kept printer status

## 2026-12-13 (release 0.14.0)

### Changed
- **UX-060: Printing a label is its own action** - On an item, "Mehr" has "Etikett drucken" and "QR-Code" instead of "QR-Code und Etikett"; on a location, a printer button "Etikett drucken" sits at the top, and the QR code at the bottom only downloads
- **UX-063: Technical data became properties** - The "Name: Wert" lines in the notes of 11 items (oscilloscopes, power supplies, modules) are now properties, found and compared like those of new items

## 2026-12-13 (release 0.13.0)

### Added
- **UX-057: Properties like "Durchmesser: 6 mm"** - Items can have details that only some things have, each a name and a value, entered right under manufacturer and model. The form suggests the names and values other items use. The search finds items by them, and a property on the item page lists all items with the same one (also as the filter `eig:"Name: Wert"`). Properties are in the changelog, in backups and settable by AI assistants
- **AI-008: The AI suggests properties** - The AI analysis suggests properties it can read on the photo or knows for the model, with the names other items use, to take or dismiss; new names are marked "(neu)"

### Changed
- **AI-007: Fewer tags that help the search** - The AI suggests at most five tags, reusing existing ones, and no longer words already in the name or description, colors, values like "36V", very general words or words the search finds through a synonym
- **UX-056: Smaller captions on location photos** - The location name and the pencil on a location photo cover less of it

### Upgrade
- Two database migrations run at start: a column for properties, and the search columns rebuilt with the properties (takes a moment on a large inventory). Older backups restore as before, with no properties

## 2026-12-13 (release 0.12.1)

### Fixed
- **SEC-010: Admin rights that ended without a word** - When Kanidm's login of an admin has ended (after one day), the app can't confirm the admin rights any more. Instead of silently treating the admin as a member, it now says "Deine Anmeldung bei Kanidm ist abgelaufen" with a button to log in anew, on every page, on admin pages and to AI assistants

### Upgrade
- One database migration runs at start (a column on users)

## 2026-12-13 (release 0.12.0)

### Added
- **UX-062: The search knows other names** - Admins keep groups of words that mean the same on the settings page ("Synonyme in der Suche"), or have an AI assistant change them. A search for one word also finds items that only use another, shown as "Auch gesucht: …"; items with the searched word itself come first. Changes are in the changelog and in backups

### Changed
- **UX-061: Tags count in the search like words** - A free-text search finds tags in any form (plural, several words from name and tags together), and a tag match ranks above a mention in the description

### Fixed
- Items and locations can't be named with only spaces any more

### Upgrade
- Two database migrations run at start: the search columns are rebuilt with the tags (takes a moment on a large inventory), and a table for synonyms. Backups now have format 7; older backups restore as before and keep the current synonyms

## 2026-12-13 (release 0.11.0)

### Added
- **AI-006: Change the inventory from Claude Code** - On the new page "KI-Zugang" members create a personal access for an AI assistant such as Claude Code (MCP server at `/api/mcp`). The assistant searches and reads items and locations, lists tags, and creates and changes items and locations as that member, with the app's checks; every change shows in the changelog under the member and can be undone. It can't delete anything. Accesses can be revoked; the page explains the setup on Linux, macOS and Windows, with the token in no command
- **UX-059: Links that say what they are** - An item's links have a kind (manual, data sheet, shop, …) and show where they lead; the AI suggests links with their kind
- **PRIV-009: Visitors and locations** - Admins decide on the new settings page whether visitors who aren't logged in see where things are

### Changed
- **UX-058: A home page that helps** - Instead of totals, the home page starts with what you are looking for, what concerns you right now, and small ways to keep the inventory useful

### Fixed
- A tag chosen with the arrow keys stays chosen when suggestions arrive late

### Upgrade
- Two database migrations run at start (settings, access tokens). Access tokens are not part of backups

## 2026-12-13 (release 0.10.0)

### Added
- **LEND-001 to LEND-011: Lending** - Members borrow and return items; items have lending rules (lendable, longest time). Lendings can be announced ahead, go to external parties and cover several items at once, with a name for what they are for. Lending admins see and manage all lendings; a group can be given back, called off or moved at once. Items can be given back by scanning their labels, and reminder emails go out before returns are due (needs `SMTP_URL` and `MAIL_FROM`)
- **UX-044 to UX-047: A clearer item page** - It shows first where the item is, photos open full screen with zoom, the whole way to the item can be followed step by step, and missing or used-up items are reported more clearly
- **UX-052 to UX-055: Groups** - Groups show on the item page and on a clearer group page; removing an item from a group asks first; a set is used and lent together
- **UX-048, UX-051: Search** - Find an item by its ID, and start the photo search right from the search field
- **UX-042: Keyboard and screen reader use** across the app

### Changed
- **ARCH-013: Failures** - Every failed change says what went wrong in German, the same way everywhere
- **ARCH-017: One version of repeated screen pieces** - Confirm dialogs stay open and show progress while they work, and stay open after a failure. All searches say when they fail. Thumbnails and their placeholders look the same everywhere, every position on a photo is shown with the same green ring, and a location's page shows the way to it like an item's page does
- **ARCH-014, ARCH-015, ARCH-016** - Changes and their history are recorded in one place; settings are read in one place (the public address may now end with a slash)

### Fixed
- **ARCH-012: Bugs from the code review** - Saving, moving and deleting items and locations is all-or-nothing together with its changelog entry; times show in Bonn time everywhere; an unused public endpoint listing items is gone; the "Nicht da" dialog closes only after saving worked; the location search shows failures and ignores outdated answers
- The location delete dialog no longer claims that deleting can't be undone

### Upgrade
- Nine database migrations run at start (lending, and dropping the unused `additionalInfo` columns). Backups now use format 6; older backups still restore
- Optional new settings for reminder emails: `SMTP_URL` and `MAIL_FROM` (see `.env_example`)

---

## 2026-12-12 (release 0.9.0)

### Added
- **UX-039: Items that belong together** - Items can go into named groups, a set (kept together, like a soldering station with its power supply and tips) or a system (parts that fit together, like one battery type for several tools). An item can be in several groups. Its page shows the other items with photo and location and points out a set's parts stored somewhere else; each group has its own page, and search results name the groups. Group changes appear in the changelog and can be undone; backups include the groups. Long item and group names now wrap on phones
- **UX-017: Report a consumable as used up** - Items marked as consumable get a "Nachbestellen" button; a used-up item shows this on its page and can be found with a search filter. The AI suggests marking an item as consumable
- **AI-005: Links the AI suggests are checked** - Product and manual links the AI suggests are tried before they are offered; links that don't open are left out

### Upgrade
- Two database migrations run at start: one for consumables, one for item groups. Backups now use format 5; older backups still restore

---

## 2026-12-12 (release 0.8.0)

### Changed
- **UX-043: Pages with photos load faster** - Lists and previews load small versions of the photos, and photos further down only load when they come near the screen. A location with 43 items loads about 0.5 MB of images instead of 4.6 MB. The main photo of an item page loads first, and the page no longer jumps when it appears

---

## 2026-12-12 (release 0.7.0)

### Security
- **SEC-006: Every input is checked** - The server checks everything the browser sends and refuses invalid values with a message that names the field, instead of a general error. Marker positions only accept places on the photo
- **SEC-007: Settings checked at startup** - The server refuses to start when a setting is missing or wrong, and lists every problem at once. Required in production: `DATABASE_URL`, `BASE_URL`, `SAVE_PATH`, `BETTER_AUTH_URL` and a `BETTER_AUTH_SECRET` of at least 32 characters; Kanidm needs all three of its settings or none (see `.env_example`)
- **SEC-008: The app no longer runs as administrator** - Inside its container the app runs as the normal user `bun`. Existing image files are handed to it at start; commands run in the container that write files use `docker compose exec -u bun`
- **SEC-009: No test helpers in the app** - Routes that only the automated tests used are gone

---

## 2026-12-12 (release 0.6.0)

### Added
- **OPS-004: Remove unused images** - On the backup page, admins find images that no item, location or changelog entry needs anymore, see how many and how much space, and delete them after confirming. Images that can still be shown or restored by undo stay, and so do images younger than a day
- **OPS-002: Version follows from the changes** - A release with new features raises the middle number, one with only fixes the last; the changelog lists what each version contains

### Changed
- **OPS-007: Smaller stored images** - Photos are stored at most 1600 pixels on the longest side, enough for the largest view; larger ones are scaled down on the server, upright and without location data. Older photos can be shrunk with `scripts/shrink-images.ts` (reports only unless called with `--apply`)

---

## 2026-12-10 (release 0.5.21)

### Security
- **SEC-011: Logins belong to the member's Kanidm identity** - A Kanidm login always opens the same account, even if the email changes. A new Kanidm identity is linked by email only to an account that has no Kanidm link yet; otherwise the login is refused with a note to contact an admin. Admins can remove an old link on the person's page ("Lösen"); the next login links again. Members who haven't logged in since Kanidm's ids changed in July may need this once

---

## 2026-12-09 (release 0.5.20)

### Fixed
- **SEC-010: Admins kept losing their rights** - For members with two Kanidm accounts, the check asked Kanidm with the old one and took admin rights away, even right after a new login. It now uses the account the member logs in with. Log in again once to get admin rights back

---

## 2026-12-09 (release 0.5.19)

### Security
- **SEC-010: Admin rights end when admin membership ends** - The app asks Kanidm again whether someone is still an admin when its last answer is 15 minutes old. Whoever was removed from the admin group loses admin rights at their next admin action after that. Admins who haven't done anything for more than 16 hours log in again to get them back
- The login library's own admin functions can no longer be reached from outside; the app never used them

---

## 2026-12-09 (release 0.5.18)

### Privacy
- **PRIV-006: Keep backups only as long as needed** - Backups are deleted after 90 days, except for the newest three. Restoring a backup no longer brings back accounts that an admin has deleted
- **PRIV-005: Keep server logs only as long as needed** - The server deletes logs after about 14 days. The privacy notice names the period and the proxy's access logs

---

## 2026-12-09 (release 0.5.17)

### Changed
- **ARCH-011: Readable server logs** - All messages have one format with time, level and the id of the request. The error id people see finds everything that belongs to it. `LOG_LEVEL` sets how much is logged and replaces `DB_QUERY_LOG`
- **OPS-006: Small image updates** - When only code has changed, servers download about 2 MB for a new version instead of 77 MB. The first release with this is still large
- TypeScript 7, and Postgres 17 for development and tests, as on the production server

### Privacy
- The groups of a person are no longer logged at login. Values of database queries, email addresses and secrets are removed from the logs

---

## 2026-12-09 (release 0.5.16)

### Fixed
- **Backups with many photos** - Creating or restoring a backup no longer reports a failure when it takes longer than 10 seconds. It runs in the background, and the page waits for it, also over a lost connection
- **Slow AI answers** - Descriptions and photo searches are no longer cut off after 10 seconds

---

## 2026-12-09 (release 0.5.15)

### Changed
- Updated packages, among them better-auth 1.7.30, and Bun 1.4.5

### Security
- **SEC-003: Trustworthy build pipeline** - The image is only published at GitHub, with a credential that expires after each build. Renovate proposes updates, also for the fixed versions of third-party actions

---

## 2026-12-08 (release 0.5.14)

### Changed
- **SEC-003 (first part): Image at GitHub** - The image is now published as `ghcr.io/makerspacebonn/msb-inventory`, and to Docker Hub until the server has moved. Builds only use reviewed, fixed versions of third-party actions and have fewer permissions

### Security
- **SEC-004: Local database stays on the developer's machine** - The development database can no longer be reached from the network, and its password is set in `.env` instead of the repository. Existing clones have to change their password once (`docs/Development.md`)

---

## 2026-12-08 (release 0.5.13)

### Added
- **PRIV-002: Delete an account** - Under "Konten" in the menu, admins see what the app stores about a person and can delete the account. Changes the person made stay in the changelog as "Gelöschter Benutzer". Existing backups still contain the account; the app points this out when deleting and when restoring

### Security
- **PRIV-003: Expired sessions are removed** - Login sessions, with their IP address and browser, are deleted 30 days after they expired. Active sessions are not affected

---

## 2026-12-08 (release 0.5.12)

### Changed
- **UX-035: Text large enough to read** - No text is smaller than 14 px, and text in fields has 16 px, so iPhones no longer zoom in when a field is tapped. In the changelog on phones, names are no longer cut off
- **UX-036: Buttons and fields easy to tap** - Buttons and fields are 44 px high, and tags, paths and other small controls have a touch area of that size

### Fixed
- **UX-041: Early typing isn't lost** - On a slow device or connection, text typed before the page has fully started now stays, in all forms and the search. Pressing Enter that early no longer reloads the page and clears the form

---

## 2026-12-08 (release 0.5.11)

### Security
- **SEC-005: Limits against misuse and runaway costs** - Each person can use the AI 60 times per hour and 200 times per day; over the limit, a message says when it works again. Uploaded photos must really be images of at most 2 MB, and their number per person is limited. Lists can't be requested in arbitrary length, and repeated requests no longer inflate the search and view counts

---

## 2026-12-08 (release 0.5.10)

### Added
- **UX-033: Notice when the login has ended** - The open page says "Du bist nicht mehr angemeldet" without a reload. Logging in again happens in a second tab, and everything entered is kept, also photos; "Ohne Anmeldung weiter" hides the editing options. The normal login now returns to the page it was started from

### Fixed
- **UX-040: Items land where the user chose** - While a tapped location is still opening, "Hier ablegen" can't place an item or a location in the one before; "Ort wird geöffnet" shows that it is loading. If it can't be opened while adding an item or moving a location, a message says so
- Tag suggestions are filtered at once while typing, so they don't move away when tapping one

---

## 2026-12-08 (release 0.5.9)

### Added
- **AI-004: Choose the AI provider** - Item descriptions and the photo search work with several AI providers, also with models on an own server (e.g. OpenWebUI). Several models can be set (`AI_MODELS`); when one doesn't answer, the next one is asked. Without a model, the AI features are hidden. Setups with only a Gemini key work as before; see [AI.md](AI.md)

### Fixed
- **UX-034: Clear message when a photo or entry is too large** - A save that is too large says so and what to do, and the input is kept; before, saving a location could fail without any message. Texts that are too long are named, very large phone photos are made smaller while cropping, and a photo that can't be opened is reported

---

## 2026-12-07 (release 0.5.8)

### Added
- **UX-032: Light mode** - The app follows the device's light or dark setting; in the menu, "Darstellung" switches between Auto, Hell and Dunkel, remembered on the device. The app bar stays dark, as in the styleguide
- **UX-007: Items without a location** - "Ohne Ort" above the item list shows only items without a location, also within a search. Logged-in users can assign a location from there and return to the list afterwards
- **UX-016: Report an item as missing** - "Nicht da" on an item's page reports that it isn't at its location. The page shows since when, lists mark the item, and "Vermisst" above the item list shows all missing items. "Wieder da" or choosing a location ends the report
- **Link preview for items** - Sharing an item's link in a chat shows its name, main picture and the start of its description

### Security
- Updated packages with known vulnerabilities, among them the one behind the label printer connection

---

## 2026-12-04 (release 0.5.7)

### Changed
- **Printers page shows each label printer** - Every printer of a device gets its own section: name, model, whether it can print, Bluetooth and when it last connected or disconnected, battery and the loaded label roll. Recent print jobs say which printer printed, with the errors in German

---

## 2026-12-04 (release 0.5.6)

### Added
- **UX-031: Crop the photo for the photo search** - After taking or choosing a photo, it can be cropped to the item before searching; "Ganzes Foto" searches the whole photo, and "Ausschnitt" tries another part afterwards

---

## 2026-12-04 (release 0.5.5)

### Added
- **UX-020: Is it one of those?** - When adding an item, existing items with a similar name or like the one on the photo are shown with photo, name and location. Tapping one opens it, "Keins davon" goes on with the new item

---

## 2026-12-03 (release 0.5.4)

### Fixed
- Saving a detailed photo (e.g. a full shelf) as a location or item image failed on iOS because the upload was over the server's 1 MB limit; photos are now saved smaller until they fit

---

## 2026-12-03 (release 0.5.3)

### Changed
- **PRINT-008: Only printers with a known label size** - The print dialog shows a printer whose roll size isn't known yet as "Etikettengröße unbekannt" and doesn't offer it; printers no longer get the old job without a finished label image

---

## 2026-12-03 (release 0.5.2)

### Changed
- **PRINT-008: Printer errors in German** - When a label isn't printed, the message says what to do (printer busy, roll changed, printer not connected, no labels left) instead of showing the printer's English error text

---

## 2026-12-03 (release 0.5.1)

### Changed
- **PRINT-008: Labels fit the loaded roll** - Layouts follow the label size the printer reports: P21 14 × 30 and 14 × 40 mm rolls keep the firmware's text sizes, and the 30 mm roll fits QR code, ID, 4 name lines and the logo; PM270 30 mm labels get the QR code near the top and the logo below it
- Labels are only sent to printers that are connected

### Fixed
- Dev login and every other change failed in the local dev server since SEC-002 (requests reached the server as GET); production was not affected

---

## 2026-12-03 (release 0.5.0)

### Added
- **PRINT-008: The app lays out the labels** - The app draws each label itself and sends it as a finished image to printers that report their label size, so layouts change with an app release and the new PM270 can print. The print dialog shows a preview of exactly what is printed. Printers that don't report a size keep printing as before

---

## 2026-12-03 (release 0.4.0)

### Added
- **PRINT-001: Choose the label printer** - The print dialog lists the label printers that report their status, preselects the last used one and blocks offline ones. Labels reach the new ESP32-C3 printer (`labelprinter_horst`); a device that drives several printers is supported once its firmware reports them

---

## 2026-11-21 – 2026-11-30 (release 0.3.2)

### Added
- **PRINT-007: Label sheet on every device** - The labels collected for printing and the next free label belong to the logged-in user, so labels collected on the phone can be printed from the computer. Sheet type and printer correction stay per device; a list kept in the browser is moved over once
- **SEC-012: Weekly image scan** - The weekly security audit also scans the published image and reports security fixes that a new release would bring

### Changed
- Every image build takes the current Alpine security updates (SEC-012); development tools updated, so the dependency audit is clean
- The privacy overview (`docs/Datenschutz.md`) describes the server, the label sheet, what the logs contain and the paid Gemini access

### Security
- **SEC-001: Errors don't reveal internals** - Unexpected errors show a short message with an error ID; the details are only logged on the server under that ID
- **SEC-002: Security headers** - Every response carries a content security policy and other protective headers

### Fixed
- An activity statistics test failed now and then

---

## 2026-11-12 – 2026-11-21 (release 0.3.1)

### Added
- **ARCH-009: One command for the quality gate** - `bun run gate` runs lint, type check, unit tests, build and e2e in order, stops at the first failure and writes a summary to `logs/gate.md`

### Changed
- Uploaded photos stay sharp up to 1600 px
- E2E tests run with 6 workers by default (`E2E_WORKERS` overrides it); `bun dev:tests` runs the same unit tests as the gate in watch mode
- Project docs follow the playbook: gate, runtime traps, settings
- The app uses the MakerSpace Bonn styleguide (colours, fonts, components)

### Fixed
- Saving a cropped photo failed on iOS because the image was too large
- Production now runs database migrations at start instead of `push --force`
- Local amd64 Docker builds failed; JS stages now build natively

### Security
- Accounts can only be created through the login service
- The image route only serves uploaded item and location photos

---

## 2026-11-02 – 2026-11-12 (release 0.3.0)

### Added
- **UX-004: Photo grid** - Items are shown as a grid with larger photos
- **UX-012: Open locations from an item's path** - Each part of an item's location path opens that location
- **UX-013 – UX-015: New header** - Live search with results while typing, a compact add-item button and a menu for rarely used pages
- **UX-008 / UX-019: Search by tag and category** - Clicking a tag or category searches for it
- **UX-009: Search by photo** - Find items by taking a photo
- **UX-021 – UX-023: Front page** - Sticky header, fresher statistics, no subtitle
- **UX-024: Tags on phones** - Tags are added in an overlay
- **UX-025: Location picker on phones** - Uses the screen space better
- **UX-026: Linked changelog** - Changelog entries open the changed item or location
- **UX-027: Several pictures per item**
- **UX-028: Backup page on phones**, with a confirmation dialog before a restore
- **UX-029 / UX-030: Statistics** - Activity statistics, item views over time and a page for the most viewed items, linked in the menu
- **UX-006: Location right after adding** - The location is chosen while adding an item
- **LOC-001: Replace a location image** - Markers are kept and their positions recalculated on the new image
- **LOC-002: Precise marker placement** with a loupe
- **PRINT-002: Location labels** with a QR code
- **PRINT-003: Label sheets as PDF** - HERMA 4265, HERMA 5029 and Niceday 980467, with the first free label selectable
- **AI-003: Suggest new categories**
- **ACCESS-001: Admin-only actions** - Backups and undo are restricted to admins
- **OPS-001: Complete backups** - All inventory data is included and restored atomically
- **PRIV-001: Privacy notice** - The personal data the app stores is documented
- Location description when creating a location; locations can be edited and show their path as photos
- Grouped changes are undone together
- Dev login as a normal user
- Regular security scan (`bun run security:scan`) and Renovate for dependency updates

### Changed
- Links and tag pills use the makerspace green
- Errors are reported with `AppError` codes and shown consistently on the client (ARCH-002)
- Items and locations share one undo handler (ARCH-003); server logic moved from routes into actions (ARCH-004); shared image and changelog helpers (ARCH-001, ARCH-005)
- E2E tests fail only on broken behavior (TEST-001); scripts renamed to `test:e2e`
- Removed: the Authentik provider, the legacy Elysia app, the projects table (OPS-003), the AI description prototype, react-query and Pico CSS
- Packages updated and Docker images pinned

### Fixed
- Visitors saw location buttons they can't use
- Backups were built in memory; creating one on a phone produced several (OPS-005)
- Search and view counts included bots (STATS-001)
- Undo could not restore deleted image files
- Logging out failed when the app was opened via the network address
- Backup download paths are checked to stay inside the backup folder
- Icon-only buttons and form fields had no labels; the loupe crosshair is hidden from screen readers
- Outdated esbuild copies and an unpatched zlib in the image
- All type errors resolved, so the type check is reliable

---

## 2026-11-01 – 2026-11-02

### Added
- **UX-005: Consistent location selection** - Every location level offers the same options: open sublocations, create a sublocation, jump via breadcrumbs, and choose the location with "Hier ablegen". The current location is shown with its image; tapping it shows existing markers
- **AI-002: Curated item categories** - New `categories` table with 16 curated categories and a category picker in the item form; a new category can be created when none fits
- **AI-001: More relevant AI analysis** - The AI reuses existing tags and picks the category from the curated list (or proposes a new one); colors, materials and generic words are filtered from AI tags
- One-click dev admin login on `/login` (only with `DEV_LOGIN=true`, never in production)
- Unit tests for tag rules and the AI prompt (`bun run test`)
- E2E tests for the item location picker

### Changed
- Item location picker keeps its position in the URL (`?at=<id>`), so back and reload work; it starts at the item's current location
- Marker step is skipped for locations without an image
- `/locations` and the item location picker share the marker step, current location card and create-sublocation flow
- Gemini replies are enforced via `responseSchema`
- Existing items migrated once to the curated categories, with tags cleaned up (via a temporary admin page, removed after the production run); changes are logged in the changelog as "Migration"

### Fixed
- Wrong breadcrumb path after opening a search result in the item location picker
- "Ohne Markierung speichern" saved a previously placed marker anyway
- Dev server log grew to 20+ GB because devtools console piping echoed logs between server and browser

---

## 2026-10-28 – 2026-10-31

### Added
- Label printer status page (`/printers`, login only) with live MQTT status: online state, Bluetooth, battery, WiFi, uptime and last print results
- Clear error messages for depleted AI credits and unavailable AI models
- Weekly `bun audit` CI workflow that fails on high/critical production findings

### Changed
- AI model switched to `gemini-3.8-flash` and configurable via `GEMINI_MODEL`
- Server functions migrated from `inputValidator()` to `validator()` (TanStack Start)
- better-auth upgraded to 1.7; generic OAuth providers are now signed in via `signIn.social`
- Biome config migrated to 2.5.1; code formatted and imports sorted
- Dependabot version-update PRs dropped (alerts only); CI actions bumped to Node 24
- Start page welcome text simplified

### Fixed
- Vulnerable dependencies patched (152 of 154 `bun audit` findings, incl. a critical TanStack Start XSS and better-auth OAuth advisories)
- Client disconnects during SSR streaming no longer logged as unhandled errors
- AI description page sent the image in the wrong payload shape
- Clickable location and changelog rows are now buttons (accessibility)
- "e.V." spelling on the start page

### Removed
- Unused `testedit` page, `serve` script and unreachable code

---

## 2026-07-13

### Added
- Kanidm OIDC login ("Mit Kanidm anmelden") with group-based admin role via `KANIDM_ADMIN_GROUP`
- `/sso/kanidm` landing route so the Kanidm app tile logs users in directly
- Search field above the stats on the start page (opens `/items?q=…`)

### Fixed
- Runtime upload directory (`public/container`) excluded from the Docker build context, keeping it out of the image
- Duplicate `vite-tsconfig-paths` plugin removed from the build

---

## 2026-06-30

### Changed
- Dependencies upgraded (TanStack, React, better-auth, Drizzle, Vite/Vitest, Playwright 1.61); E2E Docker image aligned with the Playwright version

---

## 2026-02-05

### Added
- **UX-001: Auto-select newly created location** - After creating a location, `/locations` and the item location picker open the new location
- **UX-003: Add Item Button in Navigation** - Centered "Item hinzufügen" button with plus icon in the main navigation bar for quick access to item creation from any page
- **UX-002: Recent Locations Feature** - Quick-select chips for recently used locations when adding items
- `lib/recent-locations.ts` - localStorage utilities for persisting recent locations
- `src/hooks/useRecentLocations.ts` - SSR-safe React hook for recent locations state
- `components/location/RecentLocationsList.tsx` - Pill-shaped chip UI with clock icon and remove buttons
- `fetchLocationById` server function in `locationActions.ts` for validating cached locations

### Changed
- `components/location/LocationBrowser.tsx` - Extended with optional props for displaying recent locations
- `src/routes/items/$itemId/location/add.tsx` - Integrated recent locations with save-on-confirm and click-to-select
- `src/routes/__root.tsx` - Restructured nav with three-column flex layout for centered add button

### Fixed
- E2E tests updated for new navbar button (selector disambiguation, auth verification changes)

### Technical
- Completed UX-003: Add item button in navigation bar
- Completed UX-002: Remember recent locations when adding items
- localStorage key: `msb-inventory:recent-locations`
- Maximum 5 recent locations, most recent first, with deduplication
- Lazy validation on click - deleted locations show toast and auto-remove from list

---

## 2026-01-18

### Added
- Research documentation: `docs/research/authentik-better-auth-data-transfer.md` - comprehensive guide for passing roles and avatars from Authentik to better-auth
- OIDC profile logging in `mapProfileToUser` for debugging Authentik claims
- Account linking configuration for Authentik OAuth (`trustedProviders: ["authentik"]`)

### Technical
- Researched Authentik Scope Mappings with `user.ak_groups.all()` for group claims
- Documented better-auth `mapProfileToUser` custom claims handling
- Identified session cache limitation for role updates ([better-auth Issue #5772](https://github.com/better-auth/better-auth/issues/5772))

---

## 2026-01-17

### Added
- better-auth library (v1.4.14) for authentication
- Database tables for better-auth: `users`, `sessions`, `accounts`, `verifications`
- Admin plugin fields in users table for role-based access control
- Environment variables: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`
- Email/password authentication with registration and login
- Authentik OAuth integration via genericOAuth plugin
- "Mit Authentik anmelden" button on login page
- Comprehensive E2E tests for authentication flows
- `src/lib/auth.ts` - Server-side better-auth configuration
- `src/lib/auth-client.ts` - Client-side auth utilities with React hooks
- `src/routes/api/auth/$.ts` - Catch-all API route handler

### Changed
- Users table expanded with email, emailVerified, role, timestamps
- Updated `.env_example` with better-auth and Authentik configuration
- Login page now supports email/password with signup toggle
- AuthContext simplified to use better-auth's `useSession` hook
- `__root.tsx` gets user data from AuthContext instead of separate API call

### Removed
- Legacy JWT-based authentication (`createToken`, `verifyToken`)
- `src/routes/auth.callback.tsx` - better-auth handles OAuth callbacks
- Discord OAuth configuration from `.env_example`
- `JWT_SECRET` environment variable

### Fixed
- Authentik OAuth button conditional display (prevents server code bundling in client)
- OAuth callback URL pattern in `.env_example` (`/api/auth/oauth2/callback/authentik`)
- Made Authentik app slug configurable via `AUTHENTIK_APP_SLUG` env var

### Technical
- Completed AUTH-001: Install better-auth and configure database schema
- Completed AUTH-002: Implement better-auth core configuration
- Completed AUTH-003: Implement email/password authentication
- Completed AUTH-004: Implement Authentik OAuth integration
- Completed AUTH-007: Update middleware and context
- Completed AUTH-009: Cleanup legacy code

### Pending Configuration
- Authentik OAuth requires redirect URI configuration: `{BASE_URL}/api/auth/oauth2/callback/authentik`

## 2026-01-17 (Session 2)

### Added
- `tanstackStartCookies` plugin for proper TanStack Start cookie handling
- Root route auth context via `createRootRouteWithContext` for route-level auth guards
- `dev:bg` command to restart dev server in background with logging
- `dev:logs` command to tail the dev server log file
- Synthetic email generation for OAuth providers that don't return email

### Fixed
- **Critical:** `getWebRequest is not a function` error - API changed to `getRequest()` in TanStack Start v1.150+
- **Critical:** Server-only code bundled in client - use dynamic imports inside server function handlers
- **Security:** `removeItemLocation` now requires authentication via `authGuardMiddleware`
- **Security:** Backup download route now requires authentication
- **Security:** Location add route now has `beforeLoad` auth check
- **Security:** `authMiddleware` migrated from legacy JWT to better-auth session API

### Changed
- `src/middleware/authMiddleware.ts` - Uses better-auth `getRequest()` with dynamic imports
- `src/routes/__root.tsx` - Uses `createRootRouteWithContext` with server function for auth context
- `src/routes/backup.download.$.ts` - Dynamic import for auth module
- `src/lib/auth.ts` - Plugin array restructured with `tanstackStartCookies()` as last plugin

## 2026-01-17 (Session 3)

### Fixed
- **Critical:** `/changelog` route broken after better-auth migration - removed references to non-existent `discordName` field from `ChangelogRepository`, `ChangelogEntryWithUser` type, and `changelog.tsx`

### Changed
- `src/repositories/ChangelogRepository.ts` - User display now uses only `name` field
- `src/app/types.ts` - Simplified `ChangelogEntryWithUser.user` type
- `src/routes/changelog.tsx` - Removed unused imports, applied biome formatting

### Technical
- Added `/logs/*` to `.gitignore` for dev server log files

## 2026-01-17 (Session 4)

### Fixed
- **Critical:** E2E authentication with better-auth - session tokens must be HMAC-SHA256 signed
- **E2E:** Auth fixture now properly signs session tokens with `BETTER_AUTH_SECRET`
- **E2E:** Cookie `secure: false` for HTTP test environment
- **E2E:** Auth verification checks for user name in header instead of page-specific buttons

### Changed
- `e2e/fixtures/auth.fixture.ts` - Signs session token with HMAC-SHA256, sets proper cookie attributes
- `scripts/seed-e2e-data.ts` - Pre-seeds session for `e2e-user` for fast authentication
- `docker-compose.e2e.yml` - Added `BETTER_AUTH_SECRET` to app and playwright containers, added port mapping `3001:3000`

### Technical
- All 68 E2E tests pass with pre-seeded session authentication
- Reference: https://nelsonlai.dev/blog/e2e-testing-with-better-auth
