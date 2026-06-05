---
name: jira-implementation-plan
description: "Fetch a Jira ticket, analyze its details (description, acceptance criteria, Figma designs, comments, linked/referenced GitHub PRs), explore the codebase for relevant files, and generate a dev implementation plan posted as a formatted markdown comment on the ticket. Use when: user says 'create implementation plan', 'dev plan for ticket', 'analyze Jira ticket', 'implementation plan for XYZ-', or references a Jira ticket ID with planning intent."
argument-hint: "Jira ticket ID"
---

# Jira Dev Implementation Plan Generator

## When to Use

- User provides a Jira ticket ID and wants a dev implementation plan
- User says "create implementation plan for [ticket]"
- User wants to analyze a ticket and post a plan as a comment

## Procedure

### Step 1: Fetch Ticket Details

1. Get accessible Atlassian resources to obtain the `cloudId`. Try this first to save an API call; fall back to `getAccessibleAtlassianResources` if it fails.
2. Fetch the Jira issue using `getJiraIssue` with the ticket ID. **CRITICAL**: You MUST pass the `fields` parameter to include `issuelinks`:
   ```
   fields: ["summary", "description", "status", "assignee", "issuetype", "comment", "issuelinks", "labels", "components", "priority"]
   ```
   Without explicitly requesting `issuelinks`, the API will NOT return linked work items in the response.
3. **Parse large responses:** If the Jira API response is too large or complex for inline parsing:
   - First, try using `mcp_microsoft_mar_convert_to_markdown` (markitdown MCP) to convert the JSON response to readable markdown if the response was saved to a file
   - If markitdown MCP is unavailable, use the **JSON parsing utility script** (see Appendix A) — write it to `/tmp/parse_jira.py` and run with the response file path as argument
4. Extract from the response:
   - **Summary**: ticket title
   - **Description**: full requirements and acceptance criteria
   - **Status**: current ticket state
   - **Assignee**: who it's assigned to
   - **Comments**: existing discussion or context
   - **Issue Links**: linked work items from `fields.issuelinks` array — each entry has `type.name`, `type.inward`/`type.outward`, and either `inwardIssue` or `outwardIssue` containing the linked ticket's key and summary

### Step 2: Fetch Linked Work Items & Related Tickets

> **Scope reminder:** Linked work items and related tickets are fetched **only for context**. The scope of implementation is always limited to what the user's original ticket requires. Never expand the plan to cover work described in linked items.

#### 2A: Fetch Linked Work Items (recursive, up to 2 levels deep)

1. From the main ticket's `fields.issuelinks` array (returned from Step 1), collect **all** linked work items — regardless of link type (blocks, is blocked by, relates to, cloned from, is parent of, is child of, split from, etc.):
   - For each entry in the `issuelinks` array, extract the linked issue key from either `inwardIssue.key` or `outwardIssue.key` (one will be present)
   - Note the link type relationship using `type.name` + `type.inward`/`type.outward` (e.g., "is blocked by XYZ-16000", "relates to PROJ-5678")
   - If `issuelinks` is empty or missing, also try a **JQL fallback**: call `searchJiraIssuesUsingJql` with JQL `issue in linkedIssues("TICKET-ID")` and `fields: ["summary", "description", "status", "assignee", "issuetype", "comment", "issuelinks"]`
2. For each linked work item (Level 1), fetch the ticket using `getJiraIssue` with `fields: ["summary", "description", "status", "assignee", "issuetype", "comment", "issuelinks"]` and extract:
   - **Summary**, **description**, **acceptance criteria**, and **comments**
   - **Its own `issuelinks`** — these are Level 2 linked items
   - Any **GitHub PR references** in its description, comments, or remote issue links — for each PR found, call `mcp_io_github_git_pull_request_read` with `method: "get_files"` to retrieve changed files and diffs
3. For each Level 2 linked item (items linked from the Level 1 tickets), fetch the ticket using `getJiraIssue` with `fields: ["summary", "description", "status", "assignee", "issuetype", "comment", "issuelinks"]` and extract:
   - **Summary**, **description**, **acceptance criteria**, and **comments**
   - Any **GitHub PR references** — fetch diffs as above
   - **Stop here** — do NOT recurse beyond Level 2 to avoid runaway API calls
4. **Deduplication**: Track all fetched ticket keys in a set. Never fetch the same ticket twice. Skip the original ticket if it appears as a link from another item.
5. Organize linked items by relevance:
   - **Direct dependencies** (blocks/is-blocked-by): critical context — understand what the original ticket depends on or what depends on it
   - **Parent/child relationships**: understand the broader epic or feature scope
   - **Relates-to**: lateral context — may share patterns, APIs, or components
   - **Cloned-from/split-from**: likely the closest implementation reference

#### 2B: Fetch Referenced/Similar Tickets (from text mentions)

1. Scan the main ticket's description, comments, and remote issue links (`getJiraIssueRemoteIssueLinks`) for ticket references not already captured in 2A:
   - Ticket IDs mentioned inline (e.g., `XYZ-1234`, `PROJ-5678`, `ABC-999`, or any `PROJECT-NUMBER` pattern)
   - Skip any ticket already fetched in Step 2A
2. For each referenced ticket that appears to be a **similar feature on another platform, app, or service** (e.g., the same feature built for another app, a different web/mobile platform, or another microservice):
   - Fetch the ticket using `getJiraIssue` and extract its **summary**, **description**, **acceptance criteria**, and **comments**
   - Scan its description, comments, and remote issue links for **GitHub PR references** — for each PR found, call `mcp_io_github_git_pull_request_read` with `method: "get_files"` to retrieve changed files and diffs, exactly as done in Step 3 for the main ticket
   - Read through the ticket's **comments** for implementation discussion, decisions, edge cases, or gotchas that the other team encountered

#### 2C: Synthesize Context from All Linked & Related Tickets

1. Synthesize insights:
   - Identify **what linked implementations did**: architecture choices, file structure, component patterns, API contracts, content keys, feature flags
   - Note any **differences** between linked tickets' platforms and ours (e.g., different framework, different API surface) and adapt accordingly
   - Flag **reusable patterns**: if a linked ticket's PR introduced a utility, hook, or component that could be adopted or adapted, call it out
   - Capture **edge cases and pitfalls** mentioned in linked tickets' comments or PR reviews — proactively address them in our plan
   - **Mine comments for mid-implementation decisions**: look specifically for what was changed, removed, or reverted during development — these reveal critical design decisions (e.g., "FE date-range checks were removed — backend flags are sole source of truth")
   - From parent/epic tickets, understand the **broader feature vision** and where the current ticket fits in the overall delivery
   - From blocker tickets, identify **prerequisites that must be done first** or assumptions about what is already complete
2. Use linked/related ticket findings as a **secondary implementation reference** alongside the main ticket's own PR references (Step 3). When both exist, the main ticket's PRs take precedence for project-specific conventions, but linked tickets provide broader context on scope and intent.
3. **Always restate scope**: After gathering all context, explicitly confirm that the implementation plan covers ONLY the work described in the original ticket — linked items informed the approach but do not expand the scope.

### Step 3: Fetch Referenced GitHub PRs (if any)

1. Scan the ticket description, comments, and remote issue links for GitHub PR references:
   - GitHub PR URLs in the format `https://github.com/<owner>/<repo>/pull/<number>`
   - PR numbers mentioned inline (e.g., "PR #1234", "see pull/1234")
   - Remote issue links returned by `getJiraIssueRemoteIssueLinks`
2. For each PR found, call `mcp_io_github_git_pull_request_read` with `method: "get_files"` to retrieve the list of changed files and their diffs (patches)
3. Extract from each PR:
   - Files modified and the nature of each change (additions, deletions, patch)
   - Patterns used: new components introduced, Redux actions/selectors touched, content keys added, test files changed
   - Any inline code that demonstrates the expected implementation approach
4. Use these PR diffs as **concrete implementation references** when writing the plan:
   - Understand _what_ the PR changed and _how_ it was implemented (file structure, naming, hook usage, Redux patterns, content keys)
   - The plan should implement what the **ticket requires** — not copy the PR verbatim — but follow the same project style, conventions, and patterns demonstrated in the PR
   - If the PR solves a similar problem to the current ticket, apply the same architectural approach (e.g., same `useMemo` shape, same `Alert.alert()` pattern, same content key naming)
   - Prefer patterns from the PRs over generic guessing

### Step 4: Analyze Figma Designs (if any)

1. Scan the ticket description and comments for Figma URLs
2. For each Figma URL found:
   - Extract `fileKey` and `nodeId` from the URL
   - Convert `-` to `:` in `nodeId` if present
   - Call `get_design_context` to retrieve the design structure
   - Call `get_screenshot` to capture a visual reference
3. Note key UI elements, layout patterns, and component names from the design

### Step 5: Explore the Codebase (Two-Pass)

**Pass 1 — Broad Discovery:**

1. Launch an **Explore** subagent (thoroughness: thorough) to search the codebase for:
   - Screens, components, and hooks relevant to the ticket's feature area
   - Existing patterns for similar functionality (alerts, disclaimers, modals, etc.)
   - Related config files, constants, and content sources
   - Test patterns used in the project
2. Identify:
   - Files that need modification
   - Existing components that can be reused
   - Patterns to follow for consistency
3. **Save checkpoint to session memory** — write discovered file paths, component names, and key findings to `/memories/session/<ticket-id>-context.md` so they persist across the conversation

**Pass 2 — Deep Reads:** 4. For each file identified in Pass 1, read the **exact sections** that will be modified — capture:

- Current code at the modification point (with line numbers)
- Import statements and dependencies
- Function signatures, return shapes, and prop types
- Surrounding context (3-5 lines before/after) so the plan can include precise before/after diffs

5. **Detect cross-cutting patterns** — search for the same function, variable, or calculation across the entire codebase (e.g., if `totalBeforeTax` appears in one file, grep for it globally to find all instances that need the same change)
6. Update session memory with exact line numbers and code snippets for each file

### Step 6: Generate the Implementation Plan

Structure the plan with these sections:

````markdown
# Dev Implementation Plan — [TICKET-ID]: [Ticket Summary]

## Summary

(Brief 2-3 sentence summary of what this feature does and the scope of changes)

## Linked Work Items & Related Tickets

| Ticket    | Link Type          | Depth | Relevance                                           |
| --------- | ------------------ | ----- | --------------------------------------------------- |
| PROJ-1234 | blocks             | L1    | Brief summary of what it covers + key context       |
| PROJ-5678 | relates to         | L2    | Brief summary — found via PROJ-1234's links         |
| PROJ-9999 | referenced in text | —     | Similar feature on another platform + key learnings |

(If no linked items or related tickets: "No linked work items or related tickets found.")

> **Scope:** Implementation covers ONLY the original ticket. Linked items above were used for context only.

## Figma

(If Figma designs exist — describe key UI elements, interaction patterns, and design intent)
(If none: "No designs provided.")

## Related PRs

(If GitHub PRs were found on the main ticket — list each PR with a brief summary)
(If none: "No related PRs found.")

---

## Task 1 — [Task title]

**File:** `path/to/file`
**Location:** Function/component name, line number

**Current code** (before):

```js
// Exact current code at the modification point with line numbers
```
````

**Change to** (after):

```js
// Exact new code — copy-paste ready
```

**Why:** Brief explanation of what this change does and why it's needed.

## Task 2 — [Task title]

...continue for each task with the same level of detail...

---

## Implementation Order

(Dependency graph showing which tasks must be done first)

1. Task 1 → Task 2 — data flow dependency
2. Task 3 — can be done in parallel with 1-2
3. Task 4 → Task 5 — UI depends on hook
   ...

## Non-Code Dependencies

(External setup required outside of code changes)

- CMS/Contentful entries to create (content keys, feature flags, JSON fields)
- Environment variables or config changes
- Test data or mock users needed in test environments
- Cache clearing or deployment steps
- API changes needed from downstream teams (if any)

## Dependencies / Risks

- Blockers, pending decisions, assumptions made
- Reusable hooks/components identified
- Out-of-scope items flagged for separate tickets

---

## QA Test Scenarios

### Manual Test Cases

| #   | Scenario            | Precondition | Steps                | Expected Result    |
| --- | ------------------- | ------------ | -------------------- | ------------------ |
| 1   | Happy path scenario | Setup needed | Step-by-step actions | What should happen |
| 2   | Negative/edge case  | Setup needed | Step-by-step actions | What should happen |

...

### Automation — Jest Unit Tests

| #   | Test                   | File                | What to Assert     |
| --- | ---------------------- | ------------------- | ------------------ |
| 1   | Hook/function behavior | `test-file.test.js` | Specific assertion |

...

### Automation — Playwright E2E Tests

| #   | Test               | What to Assert     |
| --- | ------------------ | ------------------ |
| 1   | User flow scenario | Specific assertion |

...

````

**Guidelines for the plan:**
- **Implementation-ready detail**: Every task must include exact file path, line number, current code (before), and new code (after) — a developer or AI agent should be able to implement from the plan without reading additional files
- Include full import statements when adding new dependencies
- Reference specific file paths and line numbers from codebase exploration (Pass 2)
- Include code snippets for ALL changes, not just non-trivial ones
- Show reusable existing components rather than suggesting new ones
- Map each acceptance criterion to a specific task
- **Detect and group cross-cutting changes**: if the same variable, function, or pattern appears in multiple files (e.g., `totalBeforeTax` in 4 files), group them into a single task with all locations listed
- Flag any blockers or pending decisions (e.g., copy not finalized)
- **Always include QA test scenarios** — split into Manual, Jest unit, and Playwright E2E sections
- Include unit test cases that cover positive and negative scenarios
- **Always include Implementation Order** — show the dependency graph between tasks
- **Always include Non-Code Dependencies** — CMS entries, env vars, feature flags, test data
- **Always include Dependencies / Risks** — blockers, assumptions, out-of-scope items
- When related PRs exist, use their diffs as the **primary pattern reference**: implement what the ticket asks for by following the same project style, file conventions, hook/Redux patterns, and implementation approach demonstrated in those PRs — do not copy PRs blindly, but let them guide the *how*
- When linked work items or related tickets from other platforms exist, treat their implementation as a **blueprint for scope and approach** — adapt their patterns to our codebase conventions rather than copying verbatim, and incorporate any edge cases or lessons learned from their comments and PR reviews
- **Scope guard**: After gathering context from linked items, explicitly verify that every task in the plan maps to a requirement from the ORIGINAL ticket. If a task only addresses something from a linked item, remove it — it belongs to that other ticket's scope

### Step 7: Review with User

1. Present the full implementation plan to the user in the chat
2. Ask: "Would you like me to post this as a comment on [TICKET-ID], or would you like to make any changes first?"
3. If the user requests changes, revise the plan and present again
4. Only proceed to Step 8 once the user explicitly approves

### Step 8: Post to Jira

1. Post the implementation plan as a comment on the ticket using `addCommentToJiraIssue`
2. Use `contentFormat: "markdown"` to ensure proper formatting
3. Confirm successful posting to the user

## Important Notes

- Always use `contentFormat: "markdown"` when posting comments — Jira's default wiki markup renders poorly
- If the ticket has no linked work items AND no text-referenced tickets, skip Step 2 and note "No linked work items or related tickets found" in the plan
- **Linked work items are for context only** — never expand the implementation scope beyond the original ticket. The plan must implement ONLY what the user's ticket describes, using linked items to inform approach, patterns, and dependencies.
- **Recursive depth limit**: Fetch linked items up to 2 levels deep (original → Level 1 → Level 2). Never go deeper. Deduplicate by ticket key — never fetch the same ticket twice.
- If the ticket has no GitHub PR references, skip Step 3 and note "No related PRs found" in the plan
- If the ticket has no Figma link, skip Step 4 and note "No designs provided" in the plan
- If the ticket is not assigned to the current user, mention this in the output
- **Do NOT simplify plans for "simple" tickets** — always produce implementation-ready detail with exact file paths, line numbers, before/after code, and QA scenarios. The plan must be self-contained enough for an AI agent or unfamiliar developer to implement without additional context.
- PR diffs take precedence over generic codebase patterns when both exist — they represent the actual agreed implementation approach
- The goal is always to implement **what the ticket requires**, using PR changes as a style and pattern guide, not as a copy-paste source — the output must respect the project's conventions (naming, Redux structure, content key format, optional chaining, etc.)
- **Use session memory checkpoints** — save key findings (file paths, line numbers, patterns) to `/memories/session/<ticket-id>-context.md` during exploration. This prevents losing context in long conversations.
- **For parsing large API responses**: prefer `mcp_microsoft_mar_convert_to_markdown` (markitdown MCP) to convert JSON files to readable markdown. If markitdown is unavailable, use the Python parsing script from Appendix A.

---

## Appendix A: JSON Parsing Utility Script

When Jira API responses are too large or complex for inline terminal parsing, write this script to `/tmp/parse_jira.py` and execute it with the JSON file path as an argument:

```python
#!/usr/bin/env python3
"""Parse a Jira issue JSON response and extract key fields in a readable format."""
import json
import sys
import re

def extract_text_from_adf(node):
    """Recursively extract plain text from Atlassian Document Format."""
    if not node:
        return ''
    if isinstance(node, str):
        return node
    text = ''
    if node.get('type') == 'text':
        text += node.get('text', '')
    if node.get('type') == 'hardBreak':
        text += '\n'
    for child in node.get('content', []):
        text += extract_text_from_adf(child)
    return text

def main():
    if len(sys.argv) < 2:
        print('Usage: python3 parse_jira.py <path-to-json-file>')
        sys.exit(1)

    with open(sys.argv[1], 'r') as f:
        data = json.load(f)

    fields = data.get('fields', {})

    print('=' * 60)
    print(f"KEY: {data.get('key', 'N/A')}")
    print(f"SUMMARY: {fields.get('summary', 'N/A')}")
    print(f"STATUS: {fields.get('status', {}).get('name', 'N/A')}")
    print(f"ASSIGNEE: {(fields.get('assignee') or {}).get('displayName', 'Unassigned')}")
    print(f"ISSUE TYPE: {fields.get('issuetype', {}).get('name', 'N/A')}")
    print(f"PRIORITY: {fields.get('priority', {}).get('name', 'N/A')}")
    print('=' * 60)

    # Description
    desc = fields.get('description')
    if desc:
        print('\nDESCRIPTION:')
        print('-' * 40)
        print(extract_text_from_adf(desc))

    # Find ticket references in description
    desc_text = extract_text_from_adf(desc) if desc else ''
    ticket_refs = set(re.findall(r'[A-Z]+-\d+', desc_text))
    if ticket_refs:
        print(f'\nTICKET REFERENCES IN DESCRIPTION: {', '.join(sorted(ticket_refs))}')

    # Find URLs (Figma, GitHub, etc.)
    urls = re.findall(r'https?://[^\s\)\]]+', desc_text)
    if urls:
        print('\nURLs FOUND:')
        for url in urls:
            print(f'  {url}')

    # Comments
    comments = fields.get('comment', {}).get('comments', [])
    if comments:
        print(f'\nCOMMENTS ({len(comments)}):')
        print('-' * 40)
        for i, comment in enumerate(comments, 1):
            author = comment.get('author', {}).get('displayName', 'Unknown')
            created = comment.get('created', '')[:10]
            body_text = extract_text_from_adf(comment.get('body', {}))
            print(f'\n[{i}] {author} ({created}):')
            print(body_text[:500])
            # Find ticket/PR references in comments
            comment_refs = set(re.findall(r'[A-Z]+-\d+', body_text))
            comment_urls = re.findall(r'https?://[^\s\)\]]+', body_text)
            if comment_refs:
                print(f'  Referenced tickets: {', '.join(sorted(comment_refs))}')
            if comment_urls:
                for url in comment_urls:
                    print(f'  URL: {url}')

    # Issue links
    links = fields.get('issuelinks', [])
    if links:
        print(f'\nISSUE LINKS ({len(links)}):')
        print('-' * 40)
        for link in links:
            link_type = link.get('type', {}).get('name', 'Unknown')
            inward = link.get('inwardIssue', {})
            outward = link.get('outwardIssue', {})
            linked = inward or outward
            if linked:
                print(f'  {link_type}: {linked.get("key", "?")} — {linked.get("fields", {}).get("summary", "?")}')

    # Labels and components
    labels = fields.get('labels', [])
    if labels:
        print(f'\nLABELS: {', '.join(labels)}')
    components = fields.get('components', [])
    if components:
        print(f'COMPONENTS: {', '.join(c.get("name", "") for c in components)}')

if __name__ == '__main__':
    main()
````

**Usage:**

```bash
# If markitdown MCP is available (preferred):
# Use mcp_microsoft_mar_convert_to_markdown with the file URI

# Fallback — write script and run:
python3 /tmp/parse_jira.py /path/to/jira-response.json
```
