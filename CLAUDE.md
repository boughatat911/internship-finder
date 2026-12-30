@AGENTS.md

# Internship finder

Local app that ranks companies for one person and prepares messages. To set it up for someone, use the `setup` skill (`/setup`).

## Rules
- Never invent an email address, a contact, a role or a skill. Never guess an address from a name pattern.
- Every record needs a public source page. Keep "verified", "third-party" and "unverified" honest.
- Never send a message or submit an application. The person reviews and sends everything.
- Do not scrape LinkedIn, get around a login or CAPTCHA, or ignore `robots.txt`. Skip sites that refuse access.
- Messages may only claim what is in `profile/profile.json`. Team projects are described as team work.
- Never overwrite the person's statuses, notes, favorites, reminders or saved messages in `data/internships.db`.
- `profile/`, `data/`, `exports/` and `backups/` are private. Run `npm run check:public` before every commit or push, and never force a private file into git.

## Layout
- `profile/`: everything personal (ignored by git, except `profile/example/`)
- `pipeline/`: research, checks and import. `src/lib/scoring.ts`: match score. `src/lib/messages/`: templates
- After a profile change: `npm run profile:check`, then `npm run rescore`
- After a code change: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`
