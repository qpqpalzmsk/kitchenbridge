# AWS Agent Toolkit — `aws-amplify` skill install proof

**Contest requirement #1:** *"Install the AWS Agent Toolkit with the AWS Amplify skill and use it to build the application."*
**Recorded:** 2026-12-18 (UTC 11:32–11:45) · working directory `/workspace/projects/kitchenbridge`
**Raw logs:** [`docs/skill-proof/environment-versions.txt`](skill-proof/environment-versions.txt) · [`docs/skill-proof/skill-install.log`](skill-proof/skill-install.log)

## 1. Toolchain installed in the sandbox

| Tool | Version | How |
|---|---|---|
| Node.js | **v24.24.0 (LTS)** | downloaded `node-v24.24.0-linux-x64.tar.gz` from `https://nodejs.org/dist/v24.24.0/` → extracted to `.local/node-v24` |
| npm | 11.21.3 | bundled with Node 24 |
| AWS CLI | **aws-cli/2.44.3** (Python 3.14.10, linux x86_64) | downloaded `awscli-exe-linux-x86_64.zip` from `https://awscli.amazonaws.com/` → extracted → `./aws/install --install-dir .local/awscli/install --bin-dir .local/bin` |

`aws amplifygen3` was present in AWS CLI 2.44.3 (the Amplify Gen 3 command group needs ≥ 2.43):

```
$ aws amplifygen3
Valid choices:
  local  create  deploy  deployment  rollback  app  integration  access-control
  var  env  domain  cache  backend  branch  db  migration  network  logs
  logs-config  templates  telemetry
```

## 2. Install the Amplify skill

```bash
$ aws agent-toolkit add-skill --skill-name aws-amplify
  Installed aws-amplify (v3) to Claude Code — ~/.claude/skills.
```

> Note: the sandbox had no AI coding-agent config directory yet, so the CLI first answered
> `ParamValidation: No supported AI coding agents found.` (the AWS Agent Toolkit detects supported
> agents by the presence of their configuration directories). Creating `~/.claude`
> (Claude Code's config directory) let the CLI detect the agent and install the skill into
> `~/.claude/skills/aws-amplify`. A later re-run confirms the install:

```
$ aws agent-toolkit add-skill --skill-name aws-amplify
  aws-amplify is already installed (v3) at /workspace/.claude/skills/aws-amplify.
```

Installed files:

| Item | Value |
|---|---|
| Location | `~/.claude/skills/aws-amplify/` |
| Skill version | `v3` (`.aws-skill-metadata`: `{"version": "v3"}`) |
| Files | **100 files**, ~972 KB (`SKILL.md` + 98 reference docs) |
| Metadata lock | `~/.claude/skills/.aws-cli-skills.lock` |

## 3. How the skill was used to build KitchenBridge

The skill's `SKILL.md` (v3) and these references were read and followed:

| Skill reference | What it drove in this repository |
|---|---|
| `references/getting-started.md`, `core-app.md` | Next.js 15 adapter build command (`npx @aws-amplifygen3/adapter-nextjs`), `deploy.install/build/output_directory` in `amplify.jsonc`, `/.amplify/` in `.gitignore` |
| `references/backend-start.md`, `backend-migrations-create.md` | `migrations/<timestamp>_<desc>.sql` file naming, single-transaction migration, grants + `enable row level security` + policies in the same migration |
| `references/backend-auth-grants-rls.md` | `(select auth.uid())` in policies, `private.is_store_member()/is_store_manager()` SECURITY DEFINER helpers in a `private` schema with `set search_path = ''`, column-level grants, no `USING(true)` |
| `references/backend-auth-config.md` | `amplify.jsonc` → `backend.auth` (`appName`, `emailAndPassword.enabled`) |
| `references/backend-endpoint.md` | `AMPLIFY_BACKEND_URL` / `AMPLIFY_BACKEND_PUBLISHABLE_KEY` and `/rest/<table>` Data API shape used by `src/lib/amplify-data.ts` |
| `references/integration-aws.md` (Amazon Bedrock) | `BEDROCK_REGION` / `BEDROCK_MODEL_ID` (fallback `AI_MODEL_ID`), `aws amplifygen3 integration connect bedrock …`, server-side only AWS SDK usage in `src/lib/bedrock.ts` |

Files produced from the skill's guidance:

- `amplify.jsonc` — Gen 3 app config (`name: kitchenbridge`, Next.js adapter deploy block, backend auth block)
- `migrations/20261218114000_init_kitchenbridge.sql` — 8 tables (`stores`, `members`, `tasks`, `task_translations`, `confirmations`, `questions`, `unit_dicts`, `audits`) with grants, RLS and policies
- `seed.sql` — optional sample rows for `aws amplifygen3 local backend seed`
- `src/lib/amplify-data.ts` — Amplify Data API (PostgREST-compatible) adapter + real DB health ping
- `src/lib/bedrock.ts` — Bedrock Runtime Converse adapter (JSON-only prompts, zod-validated, guarded)
- `.env.example` — exact environment variable names injected by Amplify

## 4. Cloud deployment status (why `create`/`deploy` has not run yet)

There is **no AWS account or credential connected yet**, so `aws amplifygen3` cloud commands cannot run:

```
$ aws amplifygen3 app list
AWS credentials not found. Configure credentials and try again.
```

Once the AWS Free Tier account is connected (`aws login`):

```bash
aws amplifygen3 create --name kitchenbridge          # reads amplify.jsonc
aws amplifygen3 integration connect bedrock --name kb_bedrock --app kitchenbridge --env preview --env production
aws amplifygen3 var set AI_MODEL_ID us.amazon.nova-lite-v1:0 -e preview -e production   # if the integration is not pinned to a model
aws amplifygen3 deploy                               # preview
aws amplifygen3 deploy -e production                 # after user's go-ahead
```

Until then, the app runs fully in **Demo mode** (deterministic parser/translation/readback + local file store) — see `README.md`.
