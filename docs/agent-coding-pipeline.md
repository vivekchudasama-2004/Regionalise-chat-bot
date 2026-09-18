# Multi-Agent Coding Pipeline — Design & Free Deployment Guide

A 7-phase workflow where structured PRDs, thin "tracer bullet" vertical slices, and
TDD-driven AI agents build features end-to-end. This doc describes each phase, the
architecture, database schema, UI, and how to run everything on free / open-source tools.

---

## 1. The 7 Phases

### Phase 1: Research & Prototyping
**Goal:** Understand the problem before writing production code.
- Explore existing codebase, APIs, libraries; spike risky parts in throwaway code (`archive/` or `/spikes`).
- Collect competitor/reference screenshots, API docs, benchmark notes into `docs/research/`.
- Output: research notes + a one-page problem statement ("what & why", not "how").
- Agent use: an *explorer agent* (read-only) maps the repo, answers questions, flags constraints.

### Phase 2: The Grill Session
**Goal:** Stress-test the idea before committing to it.
- A human (or a second LLM acting as **critic/devil's advocate**) attacks the plan:
  edge cases, security (PHI handling for a health app!), cost, scale, alternatives, "what if X fails".
- Every weak assumption gets rewritten or dropped.
- Output: a list of resolved questions + explicit non-goals.
- Rule: no PRD is written until the grill session produces zero new blocking objections.

### Phase 3: Writing the PRD
**Goal:** One source of truth the agent can execute against.
- Written by human + writer agent; stored as `docs/prd/<feature>.md`.
- Sections: Problem · Goals/Non-goals · User stories w/ acceptance criteria ·
  Data model changes · API contract · Success metrics · Risks · Open questions (must be empty).
- Keep it **unambiguous**: agents fail on vague words like "fast", "nice", "handle errors properly".
- Each acceptance criterion becomes a future test case.

### Phase 4: Slicing Work into Issues
**Goal:** Convert the PRD into small, independently shippable vertical slices.
- Each slice ("tracer bullet") cuts through **all layers**: route → service → repo → test → UI touchpoint.
- Thin slice example: *"POST /api/vitals returns 201, persists to Appwrite, unit test covers validation"* — not "build vitals module".
- Rules per issue:
  - ≤ ~400 lines of change, 1–3 tests minimum
  - Explicit files-to-touch hints and definition-of-done checklist
  - Dependency order encoded (`depends_on: #12`)
- Tools (free): GitHub Issues + labels, or a local `issues/` folder of YAML files.

### Phase 5: Implementation with AI Agents
**Goal:** Agents pick up issues and implement them test-first.
Loop per issue:
```
pick top unblocked issue → write failing tests → run tests (red)
→ implement minimal code → run tests (green) → refactor
→ self-review diff → git commit → mark issue done
```
- The orchestrator agent selects tasks; worker agents never invent scope beyond the issue.
- Where it struggles → refine prompts (add conventions, examples), not the code.
- Once stable, graduate to **AFK runs**: queue N issues, let the agent work, review batch later.

### Phase 6: Human-in-the-Loop Review
**Goal:** Human judgment on every merge, zero exceptions.
- Agent opens a PR per issue with: what changed, tests added, risks.
- Human reviews diff + runs app locally; approve → auto-merge; reject → feedback comment loops back to Phase 5.
- Escalation rule: agent must stop and ask when tests can't be written, spec is ambiguous,
  or changes exceed the slice budget.

### Phase 7: Deployment & Monitoring
**Goal:** Ship continuously, watch continuously.
- CI (GitHub Actions): lint → typecheck → tests → build → deploy preview.
- Production deploys on tag merge; monitoring catches regressions within minutes.
- Feedback (errors, user reports) becomes new issues → back to Phase 4. The loop closes.

---

## 2. Architecture

```mermaid
flowchart TD
    subgraph Control[Control Plane - you + orchestrator]
        P[PRD docs/prd] --> G[Grill Session critic]
        G --> I[Issues tracker]
        I --> O[Orchestrator Agent]
    end
    subgraph Work[Execution]
        O --> W1[Worker Agent TDD loop]
        W1 --> R[(Repo + tests)]
        W1 --> PR[Pull Request]
        PR --> H{Human Review}
        H -->|approve| M[Merge to main]
        H -->|feedback| O
    end
    subgraph Ops[Delivery & Monitoring]
        M --> CI[GitHub Actions CI]
        CI --> BE[FastAPI backend - Render free]
        CI --> FE[Next.js frontend - Vercel free]
        BE -.logs/metrics.-> MON[Uptime + log monitoring]
        MON -->|regression = new issue| I
    end
```

**Agent roles (all same model, different system prompts):**

| Role | Responsibility | Tools |
|---|---|---|
| Explorer | read-only repo Q&A, constraint mapping | search/read |
| Critic | grill session, PRD attack | read + question generation |
| Writer | drafts PRD/issues from notes | read/write docs |
| Orchestrator | picks next issue, spawns workers | issue tracker, git |
| Worker | TDD implement one slice | full edit + shell |
| Reviewer | pre-human self-review of diffs | read diff + tests |

---

## 3. Database Schema (pipeline state, Postgres — free tier on Neon/Supabase)

Keep pipeline state separate from product data (your product uses Appwrite + Neon already).

```sql
-- Feature being built
CREATE TABLE features (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,              -- 'vitals-tracking'
  prd_path TEXT NOT NULL,                 -- docs/prd/vitals.md
  status TEXT NOT NULL CHECK (status IN
    ('research','grilling','prd','slicing','building','review','done')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Tracer-bullet slices
CREATE TABLE issues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  feature_id UUID REFERENCES features(id),
  gh_issue INT,                           -- optional GitHub mirror
  title TEXT NOT NULL,
  spec_md TEXT NOT NULL,                  -- acceptance criteria, file hints
  depends_on UUID[],                      -- ordering
  status TEXT NOT NULL CHECK (status IN
    ('backlog','in_progress','pr_open','blocked','done')),
  attempts INT DEFAULT 0,                 -- agent retry counter
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Every agent run is auditable
CREATE TABLE agent_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id UUID REFERENCES issues(id),
  role TEXT NOT NULL,                     -- worker|orchestrator|reviewer...
  model TEXT NOT NULL,
  prompt TEXT, result TEXT,               -- or object-store refs
  tokens_in INT, tokens_out INT,
  status TEXT NOT NULL,                   -- ok|failed|needs_human
  duration_ms INT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE review_decisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID REFERENCES agent_runs(id),
  reviewer TEXT NOT NULL,                 -- 'human:vivek' or 'agent:reviewer'
  verdict TEXT NOT NULL CHECK (verdict IN ('approved','changes_requested','rejected')),
  comments_md TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);
```

If you'd rather stay 100% flat-file: one YAML file per feature + per issue in
`pipeline/` works fine and is diffable in git — start there, add Postgres only when
you need dashboards.

---

## 4. UI Interface (the control dashboard)

One page, four panels — buildable in your existing Next.js app (`apps/web`) or standalone:

```
┌────────────────────────────────────────────────────────────────┐
│  AGENT PIPELINE                    [Run AFK batch ▶]  [Pause] │
├───────────────┬──────────────────────────────┬─────────────────┤
│ FEATURES      │ ACTIVE ISSUE                 │ ACTIVITY LOG    │
│ ● vitals      │ #14 POST /api/vitals         │ 10:02 wrote     │
│   building    │ ─ spec: 2 tests, 3 files     │  failing test   │
│ ○ reports     │ ─ agent: worker-1            │ 10:04 RED       │
│   slicing     │ ─ attempt 2/3                │ 10:07 GREEN     │
│ ○ chat-rag    │                              │ 10:09 commit    │
│   research    │ [Diff view]  [Approve] [Reject]  10:10 PR #38 │
├───────────────┴──────────────────────────────┴─────────────────┤
│ QUEUE: 6 backlog · 1 in_progress · 2 awaiting review           │
└────────────────────────────────────────────────────────────────┘
```

Panels:
1. **Features/Kanban** — columns = statuses from Phase 1→7; drag = manual override.
2. **Active issue** — live agent stream (tool calls, test output, diff); Approve/Reject buttons for gated steps.
3. **Activity log** — append-only feed from `agent_runs`; click any row for prompt/result.
4. **Queue controls** — "Run N issues AFK", pause switch, budget cap ($0 if local models).

Implementation: Next.js page polling `/api/pipeline/state` (or SSE for the live stream);
no websockets needed for v1.

---

## 5. 100% Free / Open-Source Stack

| Layer | Tool | Free tier |
|---|---|---|
| Agent runtime | **OpenHands**, **Aider**, or **opencode** (OSS CLI agents) | free software |
| Local models (optional, $0) | **Ollama** + Qwen2.5-Coder / DeepSeek-Coder | free, runs on GPU/CPU |
| Hosted models (cheap/free keys) | Google **Gemini API free tier**, Groq free tier, OpenRouter free models | limited RPM |
| Orchestration glue | Python script + **GitHub Actions** (2,000 min/mo free) | free |
| Issue tracking | GitHub Issues (labels: `slice`, `blocked`, `afk-ready`) | free |
| CI | GitHub Actions | free tier |
| Backend hosting | **Render** free web service (you already have render.yaml) | free |
| Frontend hosting | **Vercel** Hobby | free |
| Pipeline DB | **Neon** or **Supabase** Postgres free tier (already using Neon) | free |
| Monitoring | **UptimeRobot** (50 monitors) + Render logs + GH Actions badges | free |
| Secrets | GitHub Encrypted Secrets + `.env` (never committed) | free |

### Deploy walkthrough (this repo)

1. **Agents:** install opencode/Aider in the repo; give each role its system prompt
   (store under `agents/prompts/*.md`). Point the model env var at Ollama
   (`OLLAMA_HOST=localhost:11434`) or a free Gemini/Groq key.
2. **Pipeline runner:** `scripts/pipeline.py` reads `pipeline/issues/*.yaml`,
   launches the agent CLI per issue with a TDD system prompt, commits, opens PR via `gh`.
   Schedule with GitHub Actions cron or run manually.
3. **CI:** extend `.github/workflows/` — pytest + next build on every PR;
   deploy jobs reuse `render.yaml` (backend) and Vercel Git integration (frontend).
4. **Dashboard:** add `apps/web/app/(dashboard)/pipeline/page.tsx` reading Neon tables above.
5. **Monitoring:** UptimeRobot pings `/healthz` on Render; failures auto-open an issue
   via GitHub API → re-enters Phase 4.

---

## 6. Operating Rules (the part that makes it work)

- **Thin slices only.** If an issue needs >400 lines, split it again.
- **Tests are the contract.** An issue without acceptance criteria doesn't enter the queue.
- **Refine prompts where the agent stumbles**, keep a `agents/prompts/CHANGELOG.md`.
- **Human approves every PR.** Autonomy ends at the merge button.
- **Every failure creates an issue**, never a silent retry loop.
