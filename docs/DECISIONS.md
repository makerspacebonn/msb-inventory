# Decisions

One entry per decision between options: context, options, decision, evidence, revisit-when. Numbers follow the cross-project playbook where a decision was made there.

## SEC-003: Container registry moves to GitHub (2026-12-08)

Replaces D3.

- **Context:** The build should publish with a credential that can do nothing else.
- **Options:** stay on Docker Hub with an access token; move to GitHub Container Registry (GHCR).
- **Decision:** GHCR, as `ghcr.io/makerspacebonn/msb-inventory`. Images also go to Docker Hub until production pulls from GHCR; then that step, the two `DOCKER_*` secrets and the Docker Hub token are removed, and `audit.yml` scans the new image.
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
