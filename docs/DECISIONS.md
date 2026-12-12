# Decisions

One entry per decision between options: context, options, decision, evidence, revisit-when. Numbers follow the cross-project playbook where a decision was made there.

## OPS-002: The version step follows from the commit types (2026-12-12)

- **Context:** `/release` raised the patch number unless told otherwise, so features shipped as patches (SEC-011 in 0.5.21).
- **Options:** keep choosing by hand; a release tool (semantic-release, release-please); a small script over the conventional commits since the last tag.
- **Decision:** the script (`bun run release:version`): breaking → major, `feat` → minor, anything else → patch; an argument overrides it. Below 1.0.0 a breaking change is a minor step, so 1.0.0 is only ever chosen on purpose. `/release` shows the derived line and writes the changelog section for the version.
- **Evidence:** unit tests in `scripts/releaseVersion.test.ts`; no new dependency, and releases stay a local, confirmed step.
- **Revisit when:** releases should happen without a person, e.g. on every merge to main.

## SEC-011: A new Kanidm identity takes over an account only if it has none (2026-12-10)

- **Context:** better-auth finds a login by Kanidm's `sub` and, for a `sub` it doesn't know, links it to the account with the same email. A new person in Kanidm with an email someone else's account has would get that account, its history and its admin role.
- **Options:** never link by email; link by email only to an account without a Kanidm link, otherwise refuse, and an admin removes the old link; the same without the admin button.
- **Decision:** link by email only to an account without a Kanidm link. A refused login says to contact an admin, who removes the old link on the person's page; the next login links again. Members from before Kanidm still get their account at the first login.
- **Evidence:** read in better-auth 1.7.30 (`oauth2/link-account.mjs`): lookup by `sub` first, email only after that. The rule is a `create.before` hook on accounts; unit tests in `src/lib/kanidmBinding.test.ts`. Members' ids changed once in July 2026 (cause unknown); those who haven't logged in since are refused once.
- **Revisit when:** admins often have to remove links, or the app gets a second login service.

## SEC-010: Admin rights are confirmed with Kanidm every 15 minutes (2026-12-09)

- **Context:** The app set the admin role only at login. Someone removed from Kanidm's admin group stayed admin as long as their login lasted, which better-auth extends on every visit.
- **Options:** shorter logins for everyone; shorter logins for admins only; ask Kanidm again with the stored refresh token before admin actions.
- **Decision:** ask Kanidm again. Its answer counts for 15 minutes; the next admin request after that refreshes the token, and the groups in the new id token set the role. Whoever Kanidm doesn't confirm (removed, refresh refused, no answer within 10 seconds) is a member until they log in again. Members who aren't admins are never asked about.
- **Evidence:** Kanidm's refresh gives an id token with the current groups (source read 2026-12-09, `oauth2.rs`); the time comes from that token's `iat`, so no new column was needed. Unit tests in `src/lib/adminSession.test.ts`.
- **Revisit when:** Kanidm offers a way to tell apps about group changes, or admins report losing their rights while still in the group.

## SEC-003: Container registry moves to GitHub (2026-12-08)

Replaces D3.

- **Context:** The build should publish with a credential that can do nothing else.
- **Options:** stay on Docker Hub with an access token; move to GitHub Container Registry (GHCR).
- **Decision:** GHCR, as `ghcr.io/makerspacebonn/msb-inventory`. Production pulls from there since 0.5.14 (2026-12-08); Docker Hub gets no new versions.
- **Evidence:** a personal Docker Hub token covers all repositories of the account (Docker's documentation, checked 2026-12-08). GitHub's token is made for each run and expires with it. The image also belongs to the makerspace instead of a private account.
- **Revisit when:** GitHub charges for public images, or the repository moves away from GitHub.

## D3: Container registry stays Docker Hub (2026-11-12, replaced by SEC-003)

- **Context:** The playbook moves new projects to GitHub Container Registry (GHCR). msb-inventory already publishes to Docker Hub from `.github/workflows/main.yml`, and production pulls from there.
- **Options:** migrate to GHCR; stay on Docker Hub.
- **Decision:** stay on Docker Hub. GHCR is only for new projects.
- **Evidence:** working pipeline and deployment; migrating changes the image name on the server and the CI secrets for no user-visible gain.
- **Revisit when:** Docker Hub limits or pricing affect pulls or pushes, or the deployment is rebuilt anyway.

## AI-004: One OpenAI-compatible client for all AI providers (2026-12-08)

- **Context:** The app only worked with Google Gemini. The space wants to choose the provider, use models on an own server (OpenWebUI) and fall back to another model when one fails.
- **Options:** one SDK per provider behind a common interface; a library covering many providers (e.g. Vercel AI SDK); the OpenAI chat completions API, which Gemini, OpenWebUI and Ollama offer too, called with `fetch`.
- **Decision:** the OpenAI chat completions API with `fetch`, and the Gemini SDK removed. The answer's zod schema is sent as JSON schema and checks what comes back.
- **Evidence:** the same request, with photo and schema, worked with Gemini and OpenWebUI; one dependency less. Measurements in [AI.md](AI.md).
- **Revisit when:** a wanted provider doesn't offer this API, or a needed feature only exists in a provider's own API.
