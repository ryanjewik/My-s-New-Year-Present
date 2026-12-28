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

Each photo slide can say how it's taped down: `"tape": "corners blue stripes"` in its `data` is a style, a color and an optional pattern.

- **Styles:** `top`, `slant`, `corner`, `corners`, `top corners`, `opposite`, `sides`, `cross`
- **Colors:** `pink`, `blue`, `yellow`, `green`, `lilac`, `kraft`
- **Patterns:** `stripes`, `dots`, `gingham`

To add the letter, put this before the last slide. Use `\n` for a new line:

```json
{ "layout": "letter", "title": "Dear My,", "body": "First line.\n\nNext paragraph." }
```

## Connect the database

The database is a Neon project. Its tables, access rules and logins are already set up; the SQL is in `database/migrations`.

1. **Create both logins.** In the Neon Console, switch sign-ups on for email and password. In `web`, run `npm run add-person` once for each of you, then switch sign-ups off again. No emails are sent, so it won't give away the surprise.
2. **Say who's who.** Put both emails into `database/setup.sql` and run it in Neon's **SQL Editor**. Don't commit the emails.
3. **Load the Wrapped slides.** In `web`, run `npm run wrapped:sql`, then paste `private/wrapped.sql` into the SQL Editor and run it. Do this again whenever you change the slides.
4. **Switch from sample data.** Copy `web/.env.example` to `web/.env.local`, restart `npm run dev` and sign in.

## Connect photo storage

Photos live in a private S3 bucket. A small Lambda hands out short-lived links to the two of you. Terraform sets both up.

1. Check that your AWS profile works: `aws sts get-caller-identity --profile ryanj`.
2. **Build the Lambda.** In `lambdas/files`, run `npm install`, then `npm run build`.
3. **Fill in the settings.** In `infra`, copy `terraform.tfvars.example` to `terraform.tfvars`. It names the AWS profile to use. Add your email there to get a warning if costs near $5 a month.
4. **Create it.** Still in `infra`, run `terraform init`, then `terraform apply`. Read what it plans to create before typing `yes`.
5. **Tell the app.** Run `terraform output -raw files_url` and put the result in `web/.env.local` as `VITE_FILES_URL`. Restart `npm run dev`.
6. **Add the photos.** Upload them with the + button, keeping their file names. Then run `npm run wrapped:sql` in `web` and load `private/wrapped.sql` again. It finds each slide's photo by its file name.

### Sticker maker

A second Lambda cuts the background out of photos. Build it before running `terraform apply`:

1. In `lambdas/files`, run `npm install`. The sticker maker shares its login checks.
2. In `lambdas/stickers`, run `npm install`, `npm run model` (179 MB, downloaded once) and `npm run build`.
3. In `infra`, run `terraform apply`.
4. Run `terraform output -raw stickers_url` and put the result in `web/.env.local` as `VITE_STICKERS_URL`. Restart `npm run dev`.

Then **Add sticker** appears in the scrapbook, under Add and Stickers.

To see how a photo would turn out without using AWS, run `npm run try -- photo.jpg some-folder` in `lambdas/stickers`.

### Wrapped's song

It plays from the private bucket, so only the two of you can load it. Keep the file itself out of this repo. To add or change it, run this in `infra`:

```
aws s3 cp "../private/your-song.m4a" "s3://$(terraform output -raw photos_bucket)/music/wrapped.m4a" --content-type audio/mp4
```

### Live cursors

While both of you have the scrapbook open, you see each other's cursor. That goes through AWS AppSync Events. `terraform apply` sets it up; put `terraform output -raw live_host` in `web/.env.local` as `VITE_LIVE_HOST`.

To try it without AWS, run the sample version in two tabs and add `?as=my` to the address of one.

Terraform keeps its records in `infra/terraform.tfstate` on this computer. Don't delete that file, and don't commit it.

## Put it online

The app is static files in a private S3 bucket, served by CloudFront. CloudFront also forwards `/neon-auth/*` to Neon's auth address, which iPhones need to stay signed in.

1. Buy a domain in Route 53 and put it in `infra/terraform.tfvars` as `domain`.
2. In `infra`, run `terraform apply`. The first time takes a few minutes.
3. Add the address from `terraform output -raw site_url` to the trusted domains in Neon's auth settings, or logins won't work there.
4. In `web`, run `npm run deploy`. Do this again whenever the app changes.

Only the author (`Ryan`) can see the slides before midnight Central on January 1. She gets a "No peeking!" page until then.
