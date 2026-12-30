# Internship finder

Give it your CV and GitHub. It finds companies and open internships that match, ranks them from 0 to 100 with an explanation, and prepares messages in English and French for you to review. It runs only on your computer and never sends anything.

## Set up

You need [Node.js](https://nodejs.org) 24 or later and [Claude Code](https://claude.com/claude-code).

1. Download this repository (`git clone` or **Code > Download ZIP**) and open a terminal in its folder.
2. Install the dependencies:

   ```bash
   npm install
   ```

3. Start Claude Code in the same folder:

   ```bash
   claude
   ```

4. Type `/setup` and give your CV file and GitHub username.

Claude reads both, asks about dates, countries and your part in team projects, and shows you every claim for approval. Then it runs the research and writes emails for your best matches. The research takes about 6 minutes the first time. Finding extra companies and writing the emails takes longer and uses your own Claude plan.

You can add your LinkedIn profile as a PDF (on LinkedIn: **More > Save to PDF**). The tool never opens LinkedIn itself.

## Use

```bash
npm run dev
```

Open http://localhost:3777.

1. Start with **Shortlist**, deadlines first.
2. On a company page, check that the role is still online, edit the message, choose "Open in mail app", attach your CV and send it yourself.
3. Set the status to **Email sent**. A reminder appears 7 days later under **Follow-ups**, with a follow-up message ready.
4. Run `npm run research` about once a week. Your statuses, favorites, notes, reminders and saved messages are kept.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app for this computer only |
| `npm run lan` | Starts it for every device on your network. **There is no password**: anyone on that network can read and change your data |
| `npm run research` | Finds, reads, verifies, scores and imports companies |
| `npm run rescore` | Applies a changed profile or new emails without reading the web again |
| `npm run profile:check` | Checks your profile and prints every claim the messages can make |
| `npm run audit` | Checks that every email has a source and that links and dates are valid |
| `npm run export` | Writes CSV, Excel, JSON and the shortlist to `exports/` |
| `npm run check:public` | Stops you from publishing private data. Run it before every push |
| `npm test`, `npm run typecheck`, `npm run lint` | Code checks |

## What the labels mean

- **Verified**: read on the employer's own page, official job board or own hiring post, on the date shown.
- **Third-party source**: read on a job site or public list. Open the link before you write.
- **Unverified**: seen only in search results. Confirm it first.

The score adds up skills (40), internship evidence (20), location (15), feasibility (15) and contact route (10). It is limited for roles that need citizenship, have passed their deadline, start outside your dates or need a visa sponsor.

## Your files

Everything personal stays in folders that git ignores:

| Path | Content |
|---|---|
| `profile/profile.json` | Your facts, skills, dates, countries and projects. `profile/example/` shows the format with an invented student |
| `profile/emails.json` | Your individually written emails |
| `profile/companies.txt` | Extra companies to read: `Name\|domain\|Country\|job board names` |
| `profile/curated.json`, `profile/people.json` | Roles and people found by hand, checked again on every run |
| `data/internships.db` | The database, with your statuses and notes. Copy this file to back it up |

## Where the data comes from

Company websites, the public Greenhouse, Lever, Ashby, SmartRecruiters and Recruitee job APIs, Hacker News "Who is hiring", the Y Combinator directory and two public internship lists on GitHub. The tool obeys `robots.txt`, spaces out its requests, skips sites that refuse it and never guesses an email address.

## Limits

- The shared list has about 340 companies, mostly software employers in Morocco and Europe. For another field or region, `/setup` has to add more.
- Few people publish their email address. Expect many general inboxes and application forms.
- Internships close quickly. Always open the source page before you write.
- The collected contacts are personal data. Use them for your own applications, and do not publish them.

## Licence

[MIT](LICENSE)
