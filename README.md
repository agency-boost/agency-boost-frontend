# agency-boost-frontend

Next.js app for AgencyBoost, a multi-tenant SaaS for insurance agency offices (KPM).

Its API is [`agency-boost-backend`](https://github.com/agency-boost/agency-boost-backend). The two
repositories are worked on side by side: clone both into one folder, as `backend/` and `frontend/`
(*Setup*), because several specs here read the backend's source at `../backend`.

## Stack

Next.js 15 (App Router) · React 19 · TypeScript · Tailwind · shadcn/ui re-themed · Vitest with
Testing Library and axe · hosted on Vercel.

Playwright end-to-end tests are planned but are not in this repository yet, and Playwright is not a
dependency. The specs that need a real browser drive a local Chrome directly (`pnpm test:browser`).

## Setup

You need **Node 24** and **pnpm 10.33**. `package.json` pins both: `packageManager` names pnpm and
`engines.node` names Node. The same versions run here, in CI and on Vercel.

```bash
mkdir agencyboost && cd agencyboost        # one folder for both repositories
git clone https://github.com/agency-boost/agency-boost-backend.git backend
git clone https://github.com/agency-boost/agency-boost-frontend.git frontend

cd frontend
corepack enable            # once per machine: Corepack reads packageManager and supplies pnpm 10.33.0
pnpm install
cp .env.example .env.local # NEXT_PUBLIC_API_ORIGIN=http://localhost:3001, NEXT_PUBLIC_APP_ENV=development
pnpm dev                   # http://localhost:3000, against the API on :3001
```

`../backend/README.md` explains how to run the API and seed the demo tenant; with
`NEXT_PUBLIC_APP_ENV=development` the sign-in screen lists the seeded accounts. Next inlines
`NEXT_PUBLIC_*` values when it compiles, so after you edit `.env.local` you have to restart the dev
server. **Run one Next process per checkout**: a second `next dev` or a `next build` beside a running
dev server overwrites the shared `.next/` and breaks the first.

**The folder names matter.** The specs that keep the two halves from drifting — the OpenAPI document the
API client is held to, and the backend constants the screens mirror — read `../backend`. Without it
they fail on `ENOENT`.

| Script | What it does |
|---|---|
| `pnpm dev` | The dev server |
| `pnpm lint` · `pnpm typecheck` | ESLint over `src/` with no warnings allowed · `tsc --noEmit` |
| `pnpm test` · `pnpm test:coverage` | Vitest · the same with the coverage ratchet (80% global) |
| `pnpm test:browser` | The specs that drive a real Chrome, one file at a time (`CHROME_PATH`, or the usual install places); left out of `pnpm test` |
| `pnpm build` | `next build` |
| `pnpm check:secrets` | Scans `.next/` for the seeded demo credentials; run it after a build |
| `pnpm vercel-build` | Vercel's build (below). It runs a real `next build`, and it refuses unless the environment is production's or staging's, so there is no reason to run it locally |

## The rules that bite here

- **Tokens only.** Colours, spacing, radii and type come from the Tailwind theme mapped to the CSS
  custom properties in `src/styles/globals.css`. A raw hex value in a component — `bg-[#F2994A]` —
  fails review.
- **The screens follow the client's approved design.** Copy is verbatim, Indonesian labels included;
  change a word only when the client asks. Add nothing a screen does not need: an element earns its
  place by law (UU 27/2022, PDP), security, data honesty, accessibility (WCAG 2.1 AA) or a client
  request.
- **Role gating here is convenience, not control.** Hide what a role cannot use, but the API must
  refuse it too: a permission enforced only in this repository is a defect. `RequireSession` and
  `useCan` decide what to *render*; the server decides what happens.
- **The access token lives in memory and nowhere else.** Never `localStorage`, `sessionStorage` or a
  non-httpOnly cookie. The refresh token is an httpOnly cookie; a reload re-authenticates through
  `/auth/refresh`. Navigate with `next/link`: a full page load drops the token.
- **Impersonation suppresses the transparent 401 retry**: the refresh cookie belongs to the real Super
  Admin, so a refresh during a support session would replay the request as them
  (`src/lib/api-client.ts`).
- **Every state**: loading (a `Skeleton` shaped like what is coming, never `Loading…`), empty, error,
  permission-denied.
- **Errors go through `toDisplayError`** (`src/lib/api-client.ts`): the server said no, the app is misconfigured, or the request
  never arrived — three different places to look.
- **Formatters are shared.** Money and tenant-timezone dates go through the shared helpers in
  `src/lib/format.ts`; never re-implement one. Constants the backend owns are read from the API or
  pinned against `../backend` by a spec, never re-declared.
- **Hiding is not excluding.** Anything that must not ship needs a literal
  `process.env.NEXT_PUBLIC_APP_ENV === '…'` comparison the compiler can fold away, plus a check on the
  build output (`src/lib/demo-accounts.ts`, `scripts/check-no-demo-credentials.mjs`). Key it on
  `NEXT_PUBLIC_APP_ENV`, not `NODE_ENV`, which is `production` for every deployment.
- **Accessibility and size.** Keep the amber focus ring; a role colour is never the only cue. Wide
  tables scroll inside their own container. The agent's daily loop must work on a mid-range Android
  phone over 4G: that is the First Load JS budget.

## CI (GitHub Actions)

`.github/workflows/ci.yml` runs on every pull request and on every push to `main` and `development`.
It uses Node 24, and pnpm comes from `packageManager`.

| Job | Runs |
|---|---|
| `quality` | The backend's source beside the checkout (below), shellcheck on `.github/ci/`, lint, typecheck, the tests, the coverage ratchet |
| `build` | A production build with `NEXT_PUBLIC_APP_ENV=demo`, the First Load JS budget (`scripts/check-bundle-size.mjs`), and `pnpm check:secrets` on that output |
| `audit` | `pnpm audit --audit-level high`. It ignores one advisory, which has no patched release (*Dependencies*, below) |

**`quality` reads the backend.** Six spec files check this repository against the backend's own
source, so the two cannot drift: the OpenAPI document the API client is held to, and the constants the
screens mirror. They read it at `../backend`, where a laptop has it (*Setup*). On CI this
repository is checked out alone, so `.github/ci/backend-beside.sh` clones the backend's top level and
`src/` there first, read-only, with a deploy key. It reads a pull request's own branch where the
backend has one, otherwise the branch it merges into, and for a push the branch pushed. Set the key up
once, on a laptop signed in to `gh` as an owner of both repositories. **The organisation must allow
deploy keys first** (*Settings → Member privileges → Deploy keys → Enabled*); a new organisation starts
with them off, and the second command then fails with *"Deploy keys are disabled for this repository"*:

```bash
ssh-keygen -t ed25519 -N '' -C 'agency-boost-frontend CI: read the backend' -f ./backend-ci
gh repo deploy-key add ./backend-ci.pub --repo agency-boost/agency-boost-backend --title 'agency-boost-frontend CI (read-only)'
gh secret set BACKEND_DEPLOY_KEY --repo agency-boost/agency-boost-frontend < ./backend-ci
gh secret set BACKEND_DEPLOY_KEY --repo agency-boost/agency-boost-frontend --app dependabot < ./backend-ci
rm ./backend-ci ./backend-ci.pub
```

The backend is `<this owner>/agency-boost-backend` unless the `BACKEND_REPOSITORY` variable names
another. Because that job holds a key, **every action is pinned by commit**, with its version beside
it, and the token is read-only.

### Dependencies

A high or critical advisory blocks the build; the threshold is never lowered to make one pass. A
transitive advisory is fixed with a `pnpm.overrides` entry **scoped to its dependency path**
(`"parent>child"`, never a bare package name, which would also move every unrelated consumer of that
package). An override comes off once the parent ships the fix.

`pnpm.auditConfig.ignoreGhsas` holds one id, **GHSA-vfj7-8cjw-p6xm** (`braces` ≤ 3.0.3, stack exhaustion
on deeply nested patterns), because no patched release exists. It reaches this repository only through
build and test tooling (`eslint-config-next`'s glob matching), and every pattern it is given is ours,
never a user's. An id is added only when no patched version exists, and comes off the day one appears.

### Vercel and Actions

**Vercel builds, and GitHub Actions tests.** The tests, the coverage ratchet and the bundle budget run
once, in Actions, on the pull request, before anything merges. Running them again inside the Vercel
build would cost build minutes, and a failure there would arrive only after the merge, as a failed
deployment. Vercel's build does the two things that depend on the deployment itself: it checks that
deployment's environment, and it scans that deployment's bundle for seeded credentials. A person
connects the two systems (*The CI gate is a person*, below).

## Deployment (Vercel)

One Vercel project, on the Pro plan, linked to this repository. The API's side — the VM, DNS for the
API hosts, secrets and rollbacks — is in the backend's `README.md` and `RUNBOOK.md`. The decisions
behind this setup are ADR-0152 (hosting), ADR-0154 (branches and release order) and ADR-0041 (the
demo accounts).

### Setting up the Vercel project

These settings live in the Vercel dashboard, not the repository; the sections below give the
reasons from the code's side.

1. **Project.** *Add New → Project*, and import `agency-boost/agency-boost-frontend`. The framework,
   install command and build command come from `vercel.json`, so leave the dashboard overrides off.
   Root Directory is the repository root; Node comes from `engines.node` (`24.x`).
2. **Production branch:** `main`.
3. **Domains** (*Settings → Domains*), as in *Domains* below. Vercel shows the apex's A record and the
   staging CNAME to put in DNS.
4. **Environment variables**, as in *Environment variables* below.
5. **Auto-assign Custom Production Domains: off** (*Release order*, below).
6. **Deployment Protection exception for `staging.agencyboost.id`** (*Staging is public*, below).
7. **No per-PR previews**: `vercel.json` already says so (*Branches and domains*).

Check it:

```bash
curl -sI https://staging.agencyboost.id | grep -i x-robots-tag        # x-robots-tag: noindex
curl -sI https://www.agencyboost.id | grep -i -E '^(HTTP|location)'     # 308, location: https://agencyboost.id/
curl -sI https://staging.agencyboost.id | grep -i content-security-policy
# content-security-policy: frame-src https://storage.googleapis.com/agencyboost-staging-assets/; object-src 'none'; base-uri 'self'
```

A push to any other branch creates no deployment. Staging opens in a private window with no Vercel
login and shows the *Development accounts* panel.

**No variable for HTML lessons.** The Content-Security-Policy frames the deployment's own assets bucket,
named in `DEPLOY_TARGETS` (`agencyboost-prod-assets`, `agencyboost-staging-assets`); do not set
`NEXT_PUBLIC_STORAGE_BUCKET` in Vercel, which only a non-deployed build reads.

### Branches and domains

| Branch | Vercel environment | Domain |
|---|---|---|
| `main` | Production, the project's production branch | `agencyboost.id`. `www.agencyboost.id` redirects to the apex |
| `development` | Preview, with `staging.agencyboost.id` assigned to the branch | `staging.agencyboost.id` |
| any other branch | none | none |

**No other branch deploys, and there are no per-PR previews.** The API allows exactly one origin per
environment in `CORS_ORIGINS`: `https://agencyboost.id` for production and
`https://staging.agencyboost.id` for staging. A preview on `<hash>.vercel.app` would load and then
fail every API call. It would also be cross-site to the API, so the refresh cookie would never be
sent (see *Cookies* below), and it would put another copy of the staging demo panel on a URL nobody
manages. Pull requests are checked by CI, not by a deployment.

`vercel.json` enforces this with `git.deploymentEnabled`. JSON has no comments, so the reasoning is
written here:

```json
"deploymentEnabled": { "**": false, "main": true, "development": true }
```

- `"**": false` turns off every branch, and the two named branches turn themselves back on. Vercel
  deploys a branch that matches several rules if any one of them is `true`.
- The pattern must be `"**"`, not `"*"`. Vercel matches with minimatch, where `*` stops at a `/`, so
  `"*": false` would still deploy every `phase-NN/…` branch.

`scripts/lib/deploy-env.spec.mjs` pins this object, so a later "simplification" fails a test.

### Environment variables

Set in Vercel under Settings, then Environment Variables:

| Scope | `NEXT_PUBLIC_APP_ENV` | `NEXT_PUBLIC_API_ORIGIN` |
|---|---|---|
| Production | `production` | `https://api.agencyboost.id` |
| Preview, `development` branch | `staging` | `https://staging-api.agencyboost.id` |

Set both rows' values exactly as shown: no trailing slash, and no trailing newline from a pasted
value. The build refuses anything else. Scope the Preview pair to the `development` branch, not to
every preview.

Also set `ENABLE_EXPERIMENTAL_COREPACK=1` in both scopes. With it, Vercel installs the pnpm that
`packageManager` names. Without it, Vercel picks a pnpm version from the project's creation date.
A pnpm mismatch of that kind once left the backend's security overrides inert for nine days
(ADR-0041). Vercel takes the Node version from `engines.node` (`24.x`).

**These values are fixed when the bundle is built.** `next build` inlines every `NEXT_PUBLIC_*`
value into the JavaScript it ships, so changing one in the dashboard changes nothing until you
redeploy. For the same reason none of them may be secret: every browser receives them.

### What `scripts/vercel-build.mjs` checks

`vercel.json` sets the install command to `pnpm install --frozen-lockfile` and the build command to
`node scripts/vercel-build.mjs`, which runs three steps and fails the deployment if any one fails:

1. **The environment** (`scripts/lib/deploy-env.mjs`, with its spec beside it). Both variables must
   be set. A build is production if `VERCEL_ENV=production` or `NEXT_PUBLIC_APP_ENV=production`, and
   then it must have production's pair exactly. A build with `NEXT_PUBLIC_APP_ENV=staging` must have
   staging's pair exactly. Any other value is refused, `development` and `demo` included, because
   nothing else deploys from this project. The refusal names each wrong variable, its value and the
   value it should have.
2. **`next build`.**
3. **`check-no-demo-credentials.mjs`** on the build output, unless `NEXT_PUBLIC_APP_ENV` is
   `development` or `staging`. Those two builds keep the demo-accounts panel on purpose (ADR-0041),
   so the scan would fail them for being what they are. Every production build is scanned.

The First Load JS budget is checked in GitHub CI, not here.

The script reads the process environment that Vercel provides, not `.env.local`.

### Staging is public and not indexed

Staging is meant for testers who are not developers, and it runs only seeded data (plan D9).

- **Not indexed.** `next.config.mjs` sends `X-Robots-Tag: noindex` on every path of every build
  except `NEXT_PUBLIC_APP_ENV=production`, and `next.config.spec.mjs` pins that. Vercel adds its own
  noindex to preview deployment URLs, but leaves it off a custom domain assigned to a branch, which
  is exactly what `staging.agencyboost.id` is.
- **Public.** Vercel's default Deployment Protection, *Standard Protection*, puts every
  non-production domain behind a Vercel login, and that includes a branch domain. Add
  `staging.agencyboost.id` as a Deployment Protection Exception under Settings, then Deployment
  Protection. The generated deployment URLs stay protected.

### The CI gate is a person, not Deployment Checks

**Deployment Checks are not used** (ADR-0154). Vercel lists automatic production aliasing as a
prerequisite for them, and the release order below turns that aliasing off, so the two cannot be
combined. The gate is the promotion instead: every production deployment is staged until a person
promotes it.

- **Before you promote**, confirm on GitHub that the commit's `ci` checks (`quality`, `build`,
  `audit`) are green and that the backend's production deploy succeeded. Never use *Force Promote*.
- **Staging has no gate.** It serves a `development` push as soon as Vercel's build finishes,
  whatever CI says; CI still runs on that push, so a red check is visible beside it.

### Release order: backend first, then promote the frontend

Turn off **Auto-assign Custom Production Domains** (Settings, then Environments, then Production,
then Branch Tracking). A merge to `main` then produces a *staged* production deployment, and
`agencyboost.id` keeps serving the old one until someone promotes the new one.

1. Merge the backend's release PR (`development` into `main`). Its `deploy.yml` deploys
   `api.agencyboost.id` and runs the smoke test.
2. Merge this repository's release PR (`development` into `main`). Vercel builds and stages the
   production deployment.
3. Once the new API is live and `ci` is green on the frontend commit, **Promote** the staged
   deployment. Promotion does not rebuild: what goes live is the build that was checked.

The order matters because the API serves `v1` and keeps its changes additive: a field or an endpoint
is added, never renamed or removed in place. A new API under the old frontend is therefore a safe
in-between state, but a new frontend calling an endpoint the old API lacks is not. To roll back, use
Vercel's **Instant Rollback** to the previous production deployment.

Staging has no promotion step, so on staging the order is simply the order in which the two
`development` pushes land.

### Domains

- `agencyboost.id` is the production domain. The apex uses the A record Vercel provides.
- `www.agencyboost.id` redirects to `agencyboost.id`.
- `staging.agencyboost.id` is assigned to the `development` branch.
- `<project>.vercel.app` redirects to `agencyboost.id`, so the app is reachable on one production
  origin only: the one in the API's CORS list.

### Cookies

All four hosts, `agencyboost.id`, `staging.agencyboost.id`, `api.agencyboost.id` and
`staging-api.agencyboost.id`, share the registrable domain `agencyboost.id`. Calls between them are
therefore same-site, and the refresh cookie stays `SameSite=Lax` (`COOKIE_CROSS_SITE=false` on the
API). A frontend on any other registrable domain, such as `*.vercel.app`, would be cross-site to the
API. The browser would never send the cookie, so a user would appear to sign in and then be signed
out on every reload. No test catches this: it is a property of the deployment, not of the code.

Being same-site has a cost: the browser treats staging and production as one site, so a page on
`staging.agencyboost.id` sends production's cookie along with its requests to `api.agencyboost.id`.
To prevent that, the API refuses `/auth/refresh` and `/auth/logout` when they carry an `Origin`
outside its CORS list.

## Status

Every role's screens are built and wired to the API, and staging and production are deployed. Production has
served real offices since about 2 November 2026 (ADR-0192). The hardening for real customer data is outstanding; the
backend's README, *Status*, lists it.
