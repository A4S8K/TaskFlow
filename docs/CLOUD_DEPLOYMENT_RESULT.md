# TaskFlow cloud deployment result

Completed and publicly tested on 18 October 2026.

- Application: https://taskflow-alpha-taupe.vercel.app
- API: https://taskflow-api-a4s8k.onrender.com
- Database-backed readiness: https://taskflow-api-a4s8k.onrender.com/ready
- Source changes: https://github.com/A4S8K/TaskFlow/pull/2

## Infrastructure and authorization

The user confirmed the Render TaskFlow workspace, Vercel Hobby team
`omenarslan4-5575s-projects`, and Supabase organization `A4S8K's Org`.
They separately approved the free public release, a dedicated database login,
Alembic initialization of the new empty project, and disposable test records.
All provider connectors worked; no new account login or pasted token was needed.
GitHub CLI was available and authenticated. Render, Vercel and Supabase CLIs were
unavailable; their connected APIs and the authenticated Render dashboard were used.

Supabase project `TaskFlow` (`bokebdpjchntvukdlyxy`) is Free, in Singapore.
The existing paused project was left untouched. Render service
`srv-dbads8rncjis73d6h0i0` is explicitly Free, Singapore, one instance and one
worker. Automatic Git deployment is off; its health check is `/ready`.
Vercel project `prj_zdm1VULowJHRfgl62mr2J6SadmgA` is Hobby, Vite, Node 22.
No paid resources, upgrades, domains or billing changes were made.

## Security and database

- The confirmed Session Pooler is `aws-0-ap-southeast-1.pooler.supabase.com:5432`.
  Client certificate and hostname verification passed using `sslmode=verify-full`
  and the bundled, fingerprint-verified Supabase CA. TLS 1.3 was observed.
- Generated database/signing secrets are in Render's protected settings.
  The frontend contains only the public API origin and external-API mode.
  No credentials were written to Git or chat. The database master password was
  not requested or reset.
- Dedicated `taskflow_app` owns the five application/migration tables. Alembic
  reached `0002`; its drift check passed. RLS, ownership, no browser policies,
  and denial of table/sequence privileges to PUBLIC, anon and authenticated
  were verified.
- CORS permits exactly `https://taskflow-alpha-taupe.vercel.app`; the trusted API
  hostname is exact. Both providers redirect HTTP to HTTPS. API responses carry
  HSTS. Vercel's protected team/deployment URLs remain protected.
- Render Free ingress is opt-in and validates provider markers. The actual
  API-confirmed Free runtime reported CPU `0.15`; this value and the documented
  `0.1` are the only accepted Free markers. Generic forwarded-header trust is off.
- A changing forged X-Forwarded-For header did not reset the authentication
  limiter: requests reached 429 and retained Retry-After and HTTPS headers.
  A forged Cloudflare client-identity header was blocked at the provider edge.

## Production verification

- Backend release: `e346069a79d6aecf28d44d5c83f6b5daf8895695`;
  Render deployment `dep-dbae0be1egvs73abi2mg`, status live.
- Frontend deployment `dpl_2Sq9kLMzZ1vWY3DqxkWjb9dx2Cpk`, status READY,
  uploaded from exact tested commit `ecd597e7ec5f34cbfc41de79b0267dd9fa8046e4`.
  Its frontend tree is byte-identical to the final backend release's frontend tree.
- Hosted CI and dependency/secret checks passed for the final release. The full
  backend suite passed 144 tests, including both Data API role-denial cases.
  https://github.com/A4S8K/TaskFlow/actions/runs/39138719005
- Public API verification passed 280 assertions: readiness, HTTPS/HSTS, CORS,
  localized errors, sign-in, profile, project/task CRUD, filtering/pagination,
  outsider/member/admin authorization, membership removal, and tenant isolation.
- Both public Chromium browser tests passed: desktop registration/sign-in,
  project and task creation, board dragging and status changes, English/Russian/
  Kazakh, dark theme, logout, mobile navigation and memory-only sessions.
- SPA deep links load; missing assets return 404; production CSP contains the
  real API origin. Runtime error logs after the successful launch were empty.
- Only the recorded disposable test records were removed. Final application
  counts were zero users, projects, memberships and tasks.

## Recovery and local checkout

A custom-format first-release database archive is encrypted with current-user
Windows DPAPI outside OneDrive at:

`C:\Users\Asus\AppData\Local\TaskFlowDeployment\bokebdpjchntvukdlyxy\first-release-backup.dpapi`

Stored ciphertext decrypts correctly and `pg_restore --list` confirms the five
expected tables. This checks archive readability, not a complete restoration
drill. The generated credential recovery bundle is separately DPAPI-encrypted
in the same protected directory, accessible only to the current user and SYSTEM.

The pre-existing unfinished documentation merge was preserved. Release changes
were committed on `codex/cloud-release` in the attached isolated checkout at
`C:\Users\Asus\.codex\worktrees\taskflow-cloud-release\TaskFlow API`.

Render Free can sleep when idle and take longer to wake. No uptime SLA is claimed.
Automatic approval review rejected cleanup of a stopped disposable local test
directory with `blocked by policy`; that directory remains local and has no
effect on the cloud deployment.
