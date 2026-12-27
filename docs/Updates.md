# Updates: how we hear about them and what to do

Everything the app is built from has a fixed version, so nothing changes by itself. Three things tell us when something newer is needed:

| What | Tells us | When |
|---|---|---|
| **Renovate** (GitHub app, `renovate.json`) | opens a pull request with the newer version of a package, Docker image or GitHub Action | Mondays; security updates at once |
| **Daily check** (`.github/workflows/audit.yml`) | is red when the published image or the packages have a known vulnerability | every morning |
| **Notes in the gate** (`bun run gate`) | sum up both, plus the packages with a newer version | at every gate |

None of them changes the app, and the notes never fail the gate. "konnte nicht geprüft werden" means a source didn't answer, e.g. without internet. It doesn't mean that all is well.

## The notes

| Note | What to do |
|---|---|
| Image-Prüfung … ROT | Open the linked run; its summary lists the findings. See below |
| … seit N Tagen nicht gelaufen | Look under Actions → Security Audit. GitHub switches scheduled runs off after 60 days without activity in a public repository; "Enable workflow" starts them again |
| Lücken in npm-Paketen | `bun audit` shows the details. See below |
| Docker-Images: Updates für … | Merge Renovate's pull request. If there is none yet, it comes on Monday, or tick the update in the issue "Dependency Dashboard" |
| Pakete: N veraltet | Nothing urgent; Renovate collects them in one pull request |

The image names come from the "Dependency Dashboard", which Renovate rewrites when it runs. Right after a merge the note can be out of date.

## A Renovate pull request

1. Wait for the checks (Checks and E2E Tests).
2. Green: merge. Red: read the failed check; often two things have to move together. Leave it open if you're unsure.
3. The update reaches the server with the next release.

A new Postgres major is not proposed on purpose: the data has to be migrated first. The Postgres on the server is not updated by a release.

## A vulnerability

- **In the image, Alpine packages** (`busybox`, `openssl`, …): make a new release. Every build takes the current Alpine updates.
- **In the image, Bun or a package:** raise the version, then make a new release.
- **In a package:** `bun audit fix`, or raise the package that brings it along (`bun why <package>`). If there is no newer version of that one, add an entry under `overrides` in `package.json`. Then run the gate.

`bun run security:scan` checks an image built from the current code, so it shows whether a release would solve it.
