# Tempo Orchestrator

**Developer-first agent supervisor** — quiet, observational, frictionless.

Tempo makes parallel AI coding sessions safe-by-default. It removes the pain that appears the moment you run more than one agent: confusion about where they are working, uncertainty about what they changed, and integration hell at the end.

## What It Does

Opens like Activity Monitor meets a Git dashboard, purpose-built for AI coding sessions:

- **Truthful Attribution**: Every event and diff is tied to a specific agent, worktree, and branch
- **Parallel Safety**: Isolated worktrees by default prevent interference
- **Progress Snapshots**: Summaries without interruptions
- **Clean Integration**: A clear path to merge when work is ready

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     Portal (Desktop UI)                     │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │  Dashboard  │  │  Timeline   │  │  Integration Lane   │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
└────────────────────────────┬────────────────────────────────┘
                             │ localhost:7749
┌────────────────────────────▼────────────────────────────────┐
│                        agentd (Daemon)                      │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌─────────────┐  │
│  │ Sessions │  │ Worktree │  │  Git     │  │   Event     │  │
│  │ Registry │  │ Manager  │  │  Watcher │  │   Stream    │  │
│  └──────────┘  └──────────┘  └──────────┘  └─────────────┘  │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐                   │
│  │ Overlap  │  │Orchestr- │  │Integrat- │                   │
│  │ Detector │  │   ator   │  │ion Mgr   │                   │
│  └──────────┘  └──────────┘  └──────────┘                   │
└─────────────────────────────────────────────────────────────┘
        │                │                │
        ▼                ▼                ▼
   ┌──────────┐     ┌──────────┐      ┌──────────┐
   │ Agent 1  │     │ Agent 2  │      │ Agent 3  │
   │(worktree)│     │(worktree)│      │(worktree)│
   └──────────┘     └──────────┘      └──────────┘
```

## Quick Start

```bash
# Install dependencies
npm install

# Start the daemon
npm run dev:agentd

# In another terminal, start the portal
npm run dev:portal

# Or start both together
npm run dev
```

The portal will be available at `http://localhost:3000` and agentd runs on port `7749`.

## User Workflow

### 1. From Intent to Execution

Click "Orchestrate" in the portal and describe what you want to accomplish:

> "Add user authentication with OAuth, implement the dashboard UI, and add comprehensive tests"

Tempo's orchestrator will:
- Decompose this into discrete tasks
- Propose which agents should work in isolation vs. shared worktrees
- Show potential risks (overlapping paths, complexity)
- Generate a clear integration strategy

### 2. Unified Dashboard

Every agent session appears as a card showing:
- **Name & Task**: What it's working on
- **Status**: Running, idle, blocked, errored, ready
- **Branch**: Where it's working
- **Changes**: Files modified, insertions/deletions
- **Overlaps**: Warnings when agents touch the same files

### 3. Session Detail View

Click any session to see:
- Full workspace info (repo, worktree path, branch)
- Git status (ahead/behind, staged changes)
- Event timeline (what happened when)
- Diff preview (expandable per-file diffs)
- Overlap details (which files, which other sessions)
- Integration readiness checklist

### 4. Integration Lane

When work is ready:
- Check integration readiness (clean tree, no conflicts, not too far behind)
- Generate merge/squash/rebase commands
- Create PR with one click (requires `gh` CLI)

## Core Concepts

### Sessions

Every agent instance is registered with a stable identity:

```typescript
interface Session {
  identity: {
    id: string;        // UUID
    name: string;      // Human-readable
    createdAt: string;
  };
  workspace: {
    repoRoot: string;
    worktreePath: string;
    branch: string;
    cwd: string;
    isMainWorktree: boolean;
  };
  status: 'spawning' | 'running' | 'idle' | 'blocked' | 'errored' | 'ready' | 'stopped';
  metrics: {
    filesChanged: number;
    insertions: number;
    deletions: number;
    commitsAhead: number;
    commitsBehind: number;
  };
}
```

### Event Stream

Everything is recorded in an append-only event stream:

- `session.created` / `session.stopped`
- `worktree.created` / `worktree.deleted`
- `git.files_changed` / `git.commit_created`
- `fs.file_modified`
- `overlap.detected` / `overlap.resolved`
- `integration.ready` / `integration.completed`

### Overlap Detection

Tempo watches for concurrent modifications and warns about:

| Type | Severity | Example |
|------|----------|---------|
| `same_file` | Warning | Two agents editing `src/auth.ts` |
| `dependency_conflict` | Critical | Both modifying `package-lock.json` |
| `migration_conflict` | Critical | Both creating migrations |
| `schema_conflict` | Warning | Both editing GraphQL schema |
| `special_file` | Variable | Auth middleware, CI configs |

### Special Files Watchlist

Tempo has built-in awareness of high-risk files:

- **Lock files**: `package-lock.json`, `yarn.lock`, `Cargo.lock`
- **Migrations**: `**/migrations/**`
- **Build config**: `tsconfig.json`, `vite.config.*`
- **CI/CD**: `.github/workflows/**`, `Dockerfile`
- **Schemas**: `schema.prisma`, `*.graphql`

Configure additional files in `.tempo.yaml`:

```yaml
overlap:
  specialFiles:
    - pattern: "src/core/**"
      reason: "Core library code"
      severity: warning
```

## Configuration

Create a `.tempo.yaml` in your repository root. See `.tempo.example.yaml` for all options.

Key settings:

```yaml
# Overlap detection
overlap:
  notifySeverity: warning  # info, warning, critical
  ignorePaths: [node_modules, dist]

# Guardrails (opt-in)
guardrails:
  enabled: false
  protectedBranches: [main, production]

# Orchestration
orchestration:
  defaultParallelism: parallel
  maxConcurrent: 5
```

## CLAUDE.md Generation

When Tempo creates a new worktree for a session, it automatically generates a `CLAUDE.md` file in that worktree. This file explains the Tempo context to Claude Code so it understands:

- It's working in an isolated git worktree
- What the session task is
- Which branch it's on
- How to commit properly
- That Tempo is watching and tracking changes

### Using ChatGPT-4o

By default, Tempo uses a built-in template for `CLAUDE.md`. To generate richer, context-aware files using ChatGPT-4o:

1. Click the **Settings** icon (⚙️) in the portal header
2. Enter your OpenAI API key
3. Click **Save**

You can also set the key via environment variable:

```bash
export OPENAI_API_KEY=sk-...
npm run dev
```

Once configured, every new worktree will have a custom `CLAUDE.md` generated by GPT-4o that includes:
- Session-specific context
- Task guidance
- Worktree and branch information
- Integration instructions

### API

```
POST  /api/config/openai-key    Set the OpenAI API key
GET   /api/config/openai-key    Check if OpenAI is configured
```

## API Reference

### Session Management

```
POST   /api/sessions          Create a new session
GET    /api/sessions          List all sessions
GET    /api/sessions/:id      Get session details
PATCH  /api/sessions/:id      Update session
POST   /api/sessions/:id/stop Stop session
DELETE /api/sessions/:id      Delete session
```

### Git Operations

```
GET    /api/sessions/:id/git/status    Get git status
GET    /api/sessions/:id/git/diff      Get diff
GET    /api/worktrees?repoPath=...     List worktrees
```

### Orchestration

```
POST   /api/orchestrate/plan           Generate orchestration plan
POST   /api/orchestrate/execute        Execute a plan (create sessions)
```

### Integration

```
GET    /api/sessions/:id/integration/readiness   Check if ready
POST   /api/sessions/:id/integration/plan        Create integration plan
GET    /api/sessions/:id/integration/commands    Get merge commands
POST   /api/sessions/:id/integration/pr          Generate PR commands
```

### Events & Overlaps

```
GET    /api/events                               Query events
GET    /api/overlaps                             Get all overlaps
POST   /api/overlaps/:id/acknowledge             Acknowledge overlap
```

## Philosophy

### Quiet by Default

No modals, no popups, no approval queues unless you enable them. The dashboard is always truthful but never demanding.

### Observable, Not Invasive

Works by watching git state and filesystem changes. No need for agent protocol cooperation or deep introspection.

### Git-Native

Worktrees are the primitive, branches are the boundary. Every agent works in a real git environment.

### Local-First

Your code never leaves your machine. agentd runs locally, stores events locally, and the portal connects over localhost.

### Awareness, Not Enforcement

Overlaps are warnings, not blocks. The system makes you aware; you decide what to do.

## Milestones

- [x] **M1**: Worktrees + Dashboard + Attribution
- [x] **M2**: Orchestrator + Intent → Plan decomposition
- [x] **M3**: Overlap Detection + Special file watchlist
- [x] **M4**: Integration Lane + Merge helpers
- [ ] **M5**: Snapshots + Digest View
- [ ] **M6**: Optional Guardrails (opt-in command approval)

## Development

```bash
# Structure
packages/
  shared/     # Shared types and utilities
  agentd/     # Local daemon (Node.js)
  portal/     # Desktop UI (React + Vite)

# Scripts
npm run dev          # Start both agentd and portal
npm run dev:agentd   # Start only agentd
npm run dev:portal   # Start only portal
npm run build        # Build all packages
npm run typecheck    # Run TypeScript type checking
```

## License

MIT

---

*Tempo: makes developers faster and calmer, not slower and anxious.*
