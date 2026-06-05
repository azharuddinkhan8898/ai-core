# From JIRA Ticket to Shipped Code — The AI Workflow

*How a developer takes a JIRA ticket all the way to reviewed, tested code — mostly by talking to their AI assistant.*

---

## What This Is

ai-core ships a set of **skills** and **instructions** that turn a JIRA ticket into working code through a structured, two-phase AI workflow. Instead of an engineer reading a ticket, hunting through the codebase, guessing the approach, and hand-writing everything, the AI does the heavy lifting — *grounded in the actual ticket, the actual codebase, and the team's actual conventions* — with the developer staying in control at every checkpoint.

The workflow is built around **two skills** that work as a pair:

1. **`jira-implementation-plan`** — *the planner.* Reads a ticket and produces a detailed, implementation-ready dev plan, posted back onto the ticket.
2. **`jira-implement-plan`** — *the executor.* Reads that plan back and writes the code, task by task, with tests.

Around these two, ai-core also provides supporting skills and instructions — **code-review, write-tests, refactor-code, debug-issue, generate-docs**, plus coding-standard instructions (React Native, Redux, testing, security, performance, and more) — that shape *how* the AI writes code so it matches the team's style.

> These skills are distributed by **ai-core** (see [AI-Core-Overview](./AI-Core-Overview.md)), so every repo and every AI agent — Copilot, Claude, Cursor, Windsurf — gets the same workflow with one install.

---

## The Workflow at a Glance

```
   JIRA Ticket
       │
       ▼
  ┌─────────────────────────────┐
  │  PHASE 1 — Plan              │   skill: jira-implementation-plan
  │  fetch ticket + linked items │
  │  read referenced PRs + Figma │
  │  explore the codebase        │
  │  write a detailed dev plan   │
  └──────────────┬──────────────┘
                 │ posts plan as a comment on the ticket
                 ▼
        👤 Developer reviews & approves
                 │
                 ▼
  ┌─────────────────────────────┐
  │  PHASE 2 — Implement         │   skill: jira-implement-plan
  │  read plan from the ticket   │
  │  create a feature branch     │
  │  implement task by task      │
  │  write Jest + Playwright tests│
  └──────────────┬──────────────┘
                 │ guided by instructions: react-native, redux,
                 │ testing, security… and skill: code-review
                 ▼
        Reviewed, tested code on a branch — ready to push
```

The two phases are deliberately separate. **Planning is cheap and reviewable; implementation is expensive and consequential.** Splitting them means a human signs off on the *approach* before a single line of code is written — and the plan itself becomes a durable artifact on the ticket that anyone (or any agent) can pick up later.

---

## Phase 1 — Generate the Implementation Plan

**Trigger:** *"Create an implementation plan for XYZ-1234."*

The `jira-implementation-plan` skill turns a ticket into a plan a developer (or another AI agent) could implement without reading anything else. Behind the scenes it:

1. **Fetches the ticket** — summary, description, acceptance criteria, status, comments, labels, and crucially the **linked work items**.
2. **Gathers context, carefully scoped** — it walks linked tickets up to two levels deep (blockers, parent/child, related, cloned-from), and scans for tickets describing the *same feature on another platform*. From all of these it mines architecture choices, reusable patterns, and — most valuably — the **mid-implementation decisions buried in comments** ("FE date checks were removed; backend flags are the source of truth"). A strict **scope guard** keeps the plan limited to the original ticket; linked items inform the *how*, never expand the *what*.
3. **Reads referenced GitHub PRs** — if the ticket points at PRs, it pulls the actual diffs and uses them as the *primary pattern reference*, so the plan follows the real, agreed-upon implementation style rather than generic guesses.
4. **Analyzes Figma designs** — extracts the design structure and a screenshot for any Figma links, capturing the intended UI.
5. **Explores the codebase in two passes** — a broad discovery pass to find the files, components, and patterns involved, then a deep-read pass that captures the **exact current code, line numbers, and surrounding context** at every spot that will change.
6. **Writes the plan** — a structured document with, for each task: the file, the location, the **before code, the after code (copy-paste ready)**, and the rationale. Plus an implementation order (the dependency graph), non-code dependencies (CMS entries, feature flags, env vars), risks, and **QA scenarios** split into manual, Jest unit, and Playwright E2E.

**Checkpoint:** the developer reviews the plan in chat, asks for changes if needed, and only on approval does the skill **post it as a formatted comment on the JIRA ticket** — where it lives as the official, reviewable plan of record.

---

## Phase 2 — Implement the Plan

**Trigger:** *"Implement the plan for XYZ-1234."*

The `jira-implement-plan` skill picks up where the planner left off:

1. **Finds the plan** — fetches the ticket, locates the plan comment (JIRA stores comments in a nested format called ADF, so the skill converts it back to readable Markdown), and uses the most recent one.
2. **Presents it for discussion** — surfaces the tasks, dependency order, non-code dependencies, and test scenarios, then asks whether to do all tasks, a subset, or adjust the approach. **Nothing is implemented without explicit approval.**
3. **Creates a feature branch** — named from the ticket (`feature/XYZ-1234-…` for stories, `fix/…` for bugs).
4. **Re-verifies against reality** — before editing, it explores the code to confirm the plan's "before" blocks still match the current files (code drifts), and flags any discrepancies for the developer rather than blindly applying stale edits.
5. **Implements task by task, in dependency order** — for each task it announces what it's doing, applies the plan's before→after change, checks for errors, and confirms before moving on. One task at a time, no surprise refactors.
6. **Writes the tests** — creates the Jest unit tests and Playwright E2E tests from the plan's QA tables (following the project's existing test patterns), runs the unit tests, and hands the manual test cases to the developer as a checklist.
7. **Summarizes** — lists every file created/modified and test added, re-surfaces the non-code dependencies that still need manual setup, and suggests next steps (run the suite, transition the ticket, commit with a conventional message).

The result is a feature branch with the changes and tests in place — ready for the developer to run, review, and push.

---

## How the Supporting Skills & Instructions Fit In

The two JIRA skills are the spine, but ai-core's other assets make the output *good*, not just present:

| Asset | Kind | Role in the workflow |
|-------|------|----------------------|
| **code-review** | skill / instruction | Review the diff for correctness and consistency before pushing |
| **write-tests** | skill | Deeper test authoring beyond the plan's baseline scenarios |
| **refactor-code** | skill | Clean up or restructure code safely when a task calls for it |
| **debug-issue** | skill | Diagnose failures that surface during implementation or testing |
| **generate-docs** | skill | Produce documentation for the new code |
| **react-native, redux, testing, security, performance, screens, analytics…** | instructions | The standing rules that shape *how* the AI writes — naming, Redux structure, test conventions, security practices — so generated code matches the team's house style automatically |
| **architect, reviewer, debugger, software-engineer** | agents | Specialist roles the AI can take on for planning, reviewing, or debugging |

Because instructions are always in context, the AI doesn't just produce *working* code — it produces code that looks like the team wrote it. And because everything is distributed through ai-core, the entire workflow is identical across every repo and every AI tool the team uses.

---

## Why This Matters

- **Consistency over heroics.** Every ticket goes through the same rigorous planning and implementation steps, regardless of who's driving — junior or senior, human or agent.
- **The plan is a durable artifact.** It lives on the ticket, reviewed and approved, so implementation can happen later, by someone else, or be re-run, without losing context.
- **Human-in-the-loop by design.** Approval gates sit before the plan is posted and before any code is written — the AI accelerates, the developer decides.
- **Context that a person couldn't assemble by hand.** Two-level linked-ticket traversal, cross-platform feature mining, PR diff analysis, and comment archaeology surface decisions and pitfalls that would otherwise be lost.
- **It's the whole team's workflow, installed in seconds.** One `ai-core add --bundle` brings this entire pipeline into any repo, for any AI agent.

---

## In One Sentence

*A developer points the AI at a JIRA ticket; it researches the ticket and the codebase, writes a reviewable plan onto the ticket, and — once approved — implements it task by task with tests, all in the team's own conventions, the same way in every repo.*
