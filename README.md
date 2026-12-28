# Our Year

A private site for two: Wrapped and a countdown to the next visit, with placeholders for photos, a timeline, a scrapbook and a bucket list. The full plan is in [New Years App Idea.md](<New Years App Idea.md>).

## Run it

```
cd web
npm install
npm run dev
```

Open http://localhost:5173. Without a `web/.env.local` file it uses sample data and skips the login.

| Command (in `web`) | What it does |
|---|---|
| `npm test` | Runs the tests |
| `npm run sakura` | Redraws the sakura artwork. Change `seed` in `web/scripts/sakura.mjs` for a different tree |
| `npm run build` | Type-checks and builds the site into `web/dist` |

## Edit Wrapped

Edit `web/src/wrapped/slides.2026.json`. The running app updates as you save.

To add the letter, put this before the last slide. Use `\n` for a new line:

```json
{ "layout": "letter", "title": "Dear My,", "body": "First line.\n\nNext paragraph." }
```

## Connect Supabase

1. Create a project at supabase.com.
2. Under **Authentication**, turn off new sign-ups, then add two users: one for each of you.
3. In the **SQL Editor**, run `supabase/migrations/20261227000000_initial_schema.sql`.
4. Put both emails into `supabase/setup.sql` and run it the same way. Don't commit the emails.
5. Load the Wrapped slides. In `web`, run `npm run wrapped:sql`, then paste `private/wrapped.sql` into the SQL Editor and run it. Do this again whenever you change the slides. It replaces the old ones.
6. Copy `web/.env.example` to `web/.env.local`, and fill in the project URL and publishable key.
7. Restart `npm run dev` and sign in.

Only the author (`Ryan`) can see the slides before midnight Central on January 1. She gets a "No peeking!" page until then.
