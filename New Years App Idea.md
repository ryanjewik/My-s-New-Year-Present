---
tags: [her, tech, project]
---
## New Years Wrapped

 - a dating wrapped that went through highlights and stuff
	 - each visit places / events
		 - UT game
		 - Beabadoobee Concert
		 - Zilker Cave
		 - Line Dancing
		 - 6.5 movies
		 - Stargazing
	 - 1 million rahhhhs and 1 million mwahs
		 - can extract texts to determine actual counts
	 - 2600+ miles driven to see my love bug <3
		 - roughly the distance from Los Angeles to New York
	 - Games of Wordle
	 - 118 days since we met
	 - 14 interviews
	 - 4 homecooked meals + lots of cookies
	 - 3 of My's friends met
 - a timeline / map of all of our photos that she can scroll through
	 - can we get meta data from the image to map them based on location/date and tag them via source
 - Collaborative scrapbook (vertical only or desktop?)
	 - page color picker
	 - sticker slide
	 - function to remove backgrounds of images (make stickers)
	 - drawing / text boxes with different fonts etc
	 - locks and layers


How can I implement analytics / ML / AI in this? Search / Facial Recognition

---

## Technical Plan

### Progress

- [x] Login, home screen and editable countdown
- [x] Wrapped slideshow (the letter still to add)
- [x] Neon database and both logins
- [x] Scrapbook look, sakura artwork and falling petals
- [x] Placeholder screens for everything below, marked "coming soon"
- [x] Photo uploads: code, Lambda 1 and Terraform. One dialog everywhere, four photos at a time, with progress along the top of every page
- [x] AWS photo storage, with the 12 Wrapped photos uploaded
- [x] Put the site online, on its own address
- [x] Visit queue: plan several, and the countdown follows the soonest
- [x] Bucket list and its home screen widget
- [x] Timeline: photos on the branch by event or day, albums, captions and full-size saving
- [x] Map: pins from photo locations, and events placed by hand
- [x] Scrapbook: a ring-bound book with side-by-side pages that turn (one page at a time on phones), photos, text styles, shapes, stickers, drawing, locks and undo. Layers and pages are reordered by dragging in the left drawer, where they can also be named (double-click), grouped, locked, copied and pasted, picked several at a time (hold and drag) and swiped away. Groups resize, turn and flip as one, and a change log for each page and for the whole book can take it back to any point, removed pages included. You see each other's cursor while you're both there. On phones, menus close when you open another one, tap away or swipe
- [x] Sound effects, made in the browser with no files to load, and a song that plays through Wrapped. Each has its own mute button
- [x] Sticker maker: Lambda 2, live on AWS

### Stack

| Part | Choice |
|---|---|
| Frontend | React + TypeScript (Vite) |
| Database and logins | Neon (Postgres), with sign-ups turned off |
| Live scrapbook editing | AWS AppSync Events for cursors and "something changed", with a check every 5 seconds as a backup |
| Map | MapLibre with free OpenFreeMap tiles, in our own colors |
| Photo and sticker files | Private S3 bucket |
| Hosting | Static files in a private S3 bucket, served by CloudFront |
| Signed upload/download links | A small AWS Lambda (TypeScript) |
| Background removal | A second Lambda running the ISNet model (TypeScript) |

The browser talks to Neon directly for data. It only calls the Lambdas for file links and for making stickers.

### Look and feel

The mockup shows the layout, not the final look. The app should feel like a scrapbook, but a minimal one:

- **Materials:** cream graph paper with very faint lines, polaroids and lots of empty space. Tape and tilted pieces are small accents, not on everything.
- **Sakura:** a detailed branch on the home and login screens. The timeline is one long branch with photos hanging from it.
- **Falling petals:** home screen only, a few at a time, always behind everything else.
- **Colors:** cream pages. The home tiles use the mockup's colors: blue Wrapped and add photos, and softer pink, green and yellow for the timeline, scrapbook and bucket list. Inner pages stay mostly white on cream.
- **Timeline controls:** a blossom that rolls along a twig instead of a scrollbar, and book divider tabs to switch between the branch and the map.
- **Fonts:** neat handwriting (Mali) for titles, a rounded plain font (Nunito) for everything else, and Caveat for the letter.
- **Small pieces to reuse:** a tear-off calendar page for dates, cream insets inside white cards, and a strip of tape on dialogs.
- **Movement:** calm and quick, with no bouncing. Pages slide as they change, the Wrapped card grows into the slideshow, and photos fade in. Coming back to a page never shows it empty.
- **Buttons:** soft pink and rounded. Everything tappable looks like a button or card. It lifts on hover, squishes when pressed, and its icon moves a little.
- **On a computer:** the home screen opens into two facing pages.
- Animations turn off for anyone whose device is set to reduce motion.

### Home screen

Wrapped, the countdown, add photos (+), timeline, scrapbook and the bucket list widget.

**Countdown to the next visit**

- **Next visit: Sunday, January 3, 2027 at 2:00 PM CST** (stored as `2027-01-03 14:00-06`).
- Tapping the countdown lists the planned visits. Either of us can add, change or remove them, and the countdown moves to the soonest one by itself.
- It shows days, hours, minutes and seconds, in each device's own time zone.
- During a visit it says "We're together!" until the visit's end, or for a day if no end was set. Then it counts down to the next one.

**Bucket list widget**

A widget instead of an icon. It shows the few items that matter most right now, and we can check them off there. Tapping it opens the full list.

First draft of how it picks items (details to flesh out):

1. Leave out anything already done.
2. Give each item a score: importance (1 to 3) plus how soon it is.
3. Show the top 3. Break ties by the nearest target date, then the oldest item.

| Target date | Points for how soon |
|---|---|
| Within 7 days, or overdue | 3 |
| Within 30 days | 2 |
| Within 90 days | 1 |
| Later, or no date | 0 |

### Database schema

| Table | What it holds |
|---|---|
| `profiles` | The two of us: name and color. Having a row here is what grants access. |
| `settings` | One row: the photo on the Wrapped card |
| `visits` | Planned visits, with an optional end and title. The countdown follows the soonest. |
| `events` | Visits, dates and concerts. These are the branches on the timeline. |
| `media` | Every photo and sticker, with date, location and who added it |
| `wrapped_slides` | Wrapped slides in order, hidden from her until `unlock_at` |
| `scrapbook_pages` | Page order, name, color, background, lock and group |
| `scrapbook_groups` | Named groups. With a `page_id` they hold layers on that page, without one they hold pages |
| `page_changes` | The change log: who did what to each page or to the whole book, and enough to take it back. Entries are only ever added |
| `page_items` | Each photo, sticker, text box or drawing on a page |
| `bucket_list_items` | Things we want to do, with importance and an optional target date |

- **Days since we met** is always 118 (September 5, 2026 to January 1, 2027). It's saved in the Wrapped slide, so it stays the same whenever she opens it.
- **Layers and locks** are `page_items.z_index` and `page_items.is_locked`. To move an item between two others, give it a `z_index` halfway between them. Locking a page or a group locks everything in it.
- **Page size** is always 1080 x 1440 units, scaled to fit the screen. Phones show one page, computers show two. `x` and `y` are the item's center.
- **Live editing:** each item is its own row, so we can edit different items at once. If we both change the same item, the last save wins.
- **`page_items.content`** depends on the type:
  - text: `{ "text", "font", "size", "color", "align" }`
  - drawing: `{ "points", "color", "width" }`
  - sticker: `{ "art": "heart" }` for the ones that come with the app; cut-outs from photos use `media_id` instead, with `{ "frame": "plain" }` to leave off the white outline
  - photo: `{ "frame": "polaroid" }` or `"plain"`

The SQL is in [database/migrations](database/migrations/20261227000000_initial_schema.sql).

**Setup:** follow "Connect the database" in the [README](README.md).

**Surprise warning:** `unlock_at` only hides Wrapped slides. Once she can log in, she can see any uploaded photos, events and scrapbook pages, so give her the login at the reveal.

### S3

One private bucket, with "Block all public access" on:

| File | Photos | Stickers |
|---|---|---|
| `media/{id}/original` | Untouched upload, for download | Full-size transparent PNG |
| `media/{id}/display` | WebP, about 2048px | WebP, up to 1200px |
| `media/{id}/thumb` | WebP, about 400px | WebP, up to 400px |

- The browser makes the smaller versions. Safari can't make WebP, so photos added from an iPhone get JPEG ones instead. Read the date and location from the original **before** resizing, because resizing removes them.
- She has an iPhone, so test uploads and sticker making in Safari on an iPhone before the reveal.
- iPhone HEIC photos need converting for the display and thumbnail versions, since most browsers other than Safari can't show them.
- Turn on versioning, so an accidental overwrite or delete can be undone.
- Allow `GET` and `PUT` in the CORS settings, only from the site's address and `localhost`.

### Lambda 1: file links

A TypeScript function with a function URL. S3 access comes from its IAM role, so no AWS keys go in the React app.

| Endpoint | What it does |
|---|---|
| `POST /uploads` | Creates a new media ID and returns short-lived upload links |
| `POST /downloads` | Takes a list of media IDs and returns links that last about an hour |

- **Login forwarding:** the live site must send `/neon-auth/*` on to Neon's auth address, like `web/vite.config.ts` does locally. Without it, Safari blocks the login cookie and she can't sign in.
- **Security:** the function URL is public, so every request must include the Neon login token. The Lambda verifies it, then uses that same token to query Neon, so the access rules above also apply to files.
- **Uploading:** get links from the Lambda, upload the files to S3, then insert the `media` row. If an upload fails, no broken photo appears in the app.
- **Downloading:** request links for a whole screen of photos at once, and reuse them until they expire.

### Lambda 2: background removal

This runs on AWS rather than in the browser because a [reported iOS 26 memory problem](https://github.com/microsoft/onnxruntime/issues/26827) could crash the page on her iPhone.

It's a TypeScript function in `lambdas/stickers`, running the ISNet model (`isnet-general-use`) with ONNX Runtime. That's the same model the Python tool `rembg` uses, without needing Python or a container.

1. In the scrapbook, she opens Add, then Stickers, then "Add sticker". She uploads a photo or chooses one of ours, then taps "Remove background".
2. The app sends the photo's media ID to the Lambda, or the photo itself if she just uploaded it, and shows that it's working. Photos uploaded this way aren't added to our photos.
3. The Lambda checks the login token, then uses it to confirm she can see that photo. If that photo already has a sticker, it hands that one back.
4. For one of our photos, it reads the `display` version from S3 (always a JPEG, so HEIC isn't a problem here).
5. It removes the background, clears stray specks and trims the empty edges.
6. It saves the sticker to S3 in three sizes and inserts the `media` row, with `kind = 'sticker'` and `source_media_id` set to the photo if it's one of ours.

Stickers are listed by when they were last used, ours and the drawn ones together. That comes from `page_items.created_at`.

Because the Lambda saves the sticker itself, it still appears in the sticker drawer if her phone locks or loses connection partway through.

- **Model:** 179 MB, kept in the photo bucket under `models/` and out of this repo.
- **Memory:** 3008 MB, the most a new AWS account allows. It needs about 1.7 GB.
- **Processor:** `x86_64`, because ONNX Runtime [crashes on AWS's ARM processors](https://github.com/pytorch/cpuinfo/issues/76).
- **Permissions:** read `display` photos and the model, save to `media/*`, and nothing else.
- **Cost:** about $0 at our usage.

The white outline is drawn by the scrapbook, not saved in the image, so it can be switched on and off.

### Counting texts for Wrapped

Exported from my Android with [SMS Backup & Restore](https://www.synctech.com.au/), which saves texts as an XML file. My phone has both sides of the conversation, so nothing is needed from her iPhone. A script on my computer counts the words, and only the totals go into the app.

| Word | Pattern (ignores upper/lower case) | Also catches |
|---|---|---|
| mwah | `m+w+a+h+` | mwahhh, mmwah, mwahmwah |
| rawr | `\br+a+w+r+\b` | rawrrr, raaawr |
| rah | `\br+a+h+s*\b` | raahhh, rahhhhs |

- **My sent texts may be missing.** We mostly text over RCS and sometimes SMS. A Google Messages bug from around May/June 2026 [stops sent RCS chat messages from reaching backup apps](https://www.synctech.com.au/?p=2295). That covers our whole relationship, so check the export for sent messages first. Normal SMS and MMS are fine.
- **If they are missing:** try counting from Google Messages on the web, where sent messages still show, or only show her totals.
- **Encrypted RCS chats** are skipped unless the backup app is [temporarily set as the default SMS app](https://www.synctech.com.au/?p=2300).
- **Skip reactions** that arrive as texts, such as `Loved "mwah"`, or they get counted twice.
- Count every use, not every message, and split the totals by who sent it.
- Keep the export file out of this repo, since it contains private messages.

### Still to decide

- Does the text export include my sent messages? If not, which fallback do we use?
- Is showing 3 bucket list items right, and is the scoring right?
