---
name: jira-implement-plan
description: "Fetch a Jira ticket, find the dev implementation plan from its comments, present it for discussion, and implement the code changes after user approval. Use when: user says 'implement ticket', 'implement plan for', 'start working on XYZ-', 'code the plan for', 'execute implementation plan', or wants to implement changes based on a Jira ticket's dev plan comment."
argument-hint: "Jira ticket ID (e.g., XYZ-15828)"
---

# Jira Implementation Plan Executor

## When to Use

- User provides a Jira ticket ID and wants to implement the dev plan from its comments
- User says "implement the plan for [ticket]"
- User says "start working on [ticket]"
- User wants to code changes based on an existing implementation plan comment

## Procedure

### Step 1: Fetch Ticket and Comments

1. Get accessible Atlassian resources to obtain the `cloudId` using `getAccessibleAtlassianResources` .
2. Fetch the Jira issue using `getJiraIssue` with the ticket ID
3. Extract:
   - **Summary**: ticket title
   - **Description**: requirements and acceptance criteria
   - **Status**: current state
   - **Assignee**: who it's assigned to

### Step 2: Find and Parse the Implementation Plan Comment

Jira comments are returned in **ADF (Atlassian Document Format)** — a deeply nested JSON tree, NOT plain text or markdown. You must parse it correctly.

#### 2a: Access Comments

Comments are in the `getJiraIssue` response at `fields.comment.comments` (an array).
Each comment object has:

- `id`: comment ID
- `author.displayName`: who wrote it
- `body`: ADF (Atlassian Document Format) — a nested JSON tree, **NOT** plain text
- `created` / `updated`: timestamps

#### 2b: Convert ADF to Markdown

Jira returns comment bodies in ADF — a deeply nested JSON tree. **You must convert it to Markdown before reading.**

**Option 1 (preferred) — markitdown MCP:**
If `mcp_microsoft_mar_convert_to_markdown` is available, save the raw `getJiraIssue` response to `/tmp/jira_issue.json` and use markitdown to convert it to readable markdown.

**Option 2 (fallback) — Python script:**
Save the following script to `/tmp/adf2md.py` and run it against the raw `getJiraIssue` response:

````python
import json, sys

ADF_TO_MD = {
    'text':      lambda n, _: _apply_marks(n.get('text', ''), n.get('marks', [])),
    'hardBreak': lambda n, _: '\n',
    'rule':      lambda n, _: '\n---\n',
    'mention':   lambda n, _: '@' + n.get('attrs', {}).get('text', ''),
    'inlineCard':lambda n, _: n.get('attrs', {}).get('url', ''),
}

def _apply_marks(text, marks):
    for m in marks:
        t = m.get('type')
        if t == 'strong':    text = f'**{text}**'
        elif t == 'em':      text = f'*{text}*'
        elif t == 'code':    text = f'`{text}`'
        elif t == 'strike':  text = f'~~{text}~~'
        elif t == 'link':    text = f'[{text}]({m.get("attrs",{}).get("href","")})'
    return text

def adf2md(node):
    if not isinstance(node, dict):
        return str(node) if isinstance(node, str) else ''
    ntype = node.get('type', '')
    if ntype in ADF_TO_MD:
        return ADF_TO_MD[ntype](node, adf2md)
    attrs = node.get('attrs', {})
    children = ''.join(adf2md(c) for c in node.get('content', []))
    if ntype == 'heading':     return '#' * attrs.get('level', 1) + ' ' + children + '\n\n'
    if ntype == 'paragraph':   return children + '\n'
    if ntype == 'bulletList':  return children
    if ntype == 'orderedList': return children
    if ntype == 'listItem':    return '- ' + children + '\n'
    if ntype == 'codeBlock':   return '```' + attrs.get('language', '') + '\n' + children + '```\n'
    if ntype == 'blockquote':  return '> ' + children.replace('\n', '\n> ') + '\n'
    if ntype == 'panel':       return children
    if ntype == 'table':       return children + '\n'
    if ntype == 'tableRow':    return '| ' + children + '\n'
    if ntype in ('tableHeader', 'tableCell'): return children.strip() + ' | '
    return children

with open(sys.argv[1]) as f:
    data = json.load(f)

comments = (data.get('fields') or data.get('issues', {}).get('nodes', [{}])[0].get('fields', {})).get('comment', {}).get('comments', [])

for i, c in enumerate(comments):
    author = c.get('author', {}).get('displayName', '?')
    print(f'=== Comment {i} by {author} ({c.get("created","")}) ===')
    print(adf2md(c.get('body', {})))
````

**Steps:**

1. Save the raw `getJiraIssue` MCP response to `/tmp/jira_issue.json`
2. Try markitdown MCP first: `mcp_microsoft_mar_convert_to_markdown` with the file path
3. If markitdown is unavailable, run: `python3 /tmp/adf2md.py /tmp/jira_issue.json`
4. All comments print as readable Markdown with author/date headers

#### 2c: Identify the Plan Comment

1. Extract text from ALL comments using the ADF parser above
2. Search extracted text for markers (matching the `jira-implementation-plan` template):
   - `# Dev Implementation Plan` (heading)
   - `## Task 1 —` / `## Task 2 —` (task headings with em-dash)
   - `## Implementation Order`
   - `## Non-Code Dependencies`
   - `## Dependencies / Risks`
   - `## QA Test Scenarios`
   - Legacy markers (older plans): `#### 1.`, `Task Breakdown`, `Files to Modify`
3. If multiple plan comments exist, use the **most recent** one (highest index / latest `created` date)
4. Display the comment author and creation date for confirmation

#### 2d: No Plan Found

If no plan comment is found:

- Inform the user: "No implementation plan found in the comments for [TICKET-ID]"
- Ask: "Would you like me to create one first?" (use the `jira-implementation-plan` skill if yes)
- Stop here until the user decides

#### Common Pitfalls

- **ADF is NOT plain text** — you must convert to Markdown first using the script above
- **Do not try to read the `body` JSON directly** — it's a nested tree of nodes, not human-readable
- **Links** appear as `inlineCard` nodes (with `attrs.url`) or `text` nodes with a `link` mark
- **Tables** nest as `table` → `tableRow` → `tableHeader`/`tableCell` → content

### Step 3: Present the Plan for Discussion

1. Display the extracted implementation plan to the user in a clear format
2. Parse and present the plan structure:
   - **Tasks**: Each `## Task N —` section with its file, location, before/after code, and rationale
   - **Implementation Order**: The `## Implementation Order` section — show the dependency graph
   - **Non-Code Dependencies**: Surface `## Non-Code Dependencies` items (Contentful entries, env vars, feature flags, test data) — these may need to be done before or in parallel with code changes
   - **Dependencies / Risks**: Surface `## Dependencies / Risks` — flag any blockers, assumptions, or out-of-scope items the user should be aware of
   - **QA Test Scenarios**: Summarize the Manual, Jest, and Playwright test scenarios
3. Ask the user:
   - "Here's the implementation plan from [TICKET-ID]. Would you like to proceed with all tasks, select specific ones, or modify the approach?"
4. Wait for user response:
   - **"Proceed" / "Yes" / "All"** → Continue to Step 4 with all tasks
   - **User selects specific tasks** → Continue with only those tasks
   - **User wants changes** → Discuss modifications, update the plan, and ask again
   - **User declines** → Stop
5. **Save plan to session memory** — write the parsed plan to `/memories/session/<ticket-id>-plan.md` so it persists across the conversation

### Step 4: Create Feature Branch

1. Check the current git branch: `git branch --show-current`
2. Determine branch name from the ticket:
   - Extract issue type from the Jira response (`fields.issuetype.name`)
   - If Story or Task → prefix `feature/`
   - If Bug → prefix `fix/`
   - Format: `<prefix>/<TICKET-ID>-<short-description>` (lowercase, hyphenated)
   - Example: `feature/XYZ-15831-branch-name`
3. Ask the user: "I'll create branch `feature/XYZ-XXXX-description` from the current branch. Proceed?"
4. On approval: `git checkout -b <branch-name>`
5. If the user declines or wants a different branch name, adjust accordingly

### Step 5: Explore the Codebase

1. Before making changes, launch an **Explore** subagent to:
   - Read all files referenced in the plan
   - Understand existing patterns and conventions
   - Verify the plan's **"Current code" (before)** blocks still match the actual file content at the specified line numbers
   - Identify any conflicts with recent changes
2. If discrepancies are found (e.g., file structure changed, code moved, before-code doesn't match):
   - Inform the user of the differences
   - Propose an adjusted approach (update the before/after blocks to match current code)
   - Get approval before continuing
3. **Save checkpoint to session memory** — write verified file paths, confirmed line numbers, and any adjustments to `/memories/session/<ticket-id>-implementation.md`

### Step 6: Implement Changes

Follow the **Implementation Order** from the plan (not just sequential task numbers). If the plan specifies `Task 1 → Task 2 → Task 4` before `Task 3`, follow that dependency graph.

For each task in the approved order:

1. **Announce**: Tell the user which task you're starting (e.g., "Starting Task 1 — Add shouldRetain to GraphQL query")
2. **Read**: Read the target file(s) to verify the **"Current code" (before)** block from the plan matches the actual file
3. **Edit**: Use the plan's before/after code blocks directly:
   - The **"Current code" (before)** block → use as `oldString` for the edit
   - The **"Change to" (after)** block → use as `newString` for the edit
   - If the before-code doesn't match exactly (whitespace, line number drift), adjust using the actual file content while preserving the intent of the after-code
   - Ensure proper imports, naming, and style consistency
4. **Verify**: Check for errors after each edit using the error-checking tool
5. **Confirm**: Brief confirmation that the task is complete before moving to the next
6. **Update session memory**: Mark the task as completed in `/memories/session/<ticket-id>-implementation.md`

**For new files** (e.g., new hooks, new components): use the plan's after-code block as the complete file content.

### Step 7: Create Tests

The plan includes three test sections — implement each that has content:

#### 7a: Jest Unit Tests

1. Parse the **"Automation — Jest Unit Tests"** table from the plan
2. For each test row:
   - Create or update the test file specified in the "File" column
   - Write the test case matching the "Test" and "What to Assert" columns
   - Follow existing test patterns in the project (check `__tests__/` folders and `jest.config.js`)
3. Run the tests: `npm test -- --testPathPattern=<test-file>` to verify they pass

#### 7b: Playwright E2E Tests

1. Parse the **"Automation — Playwright E2E Tests"** table from the plan
2. For each test row:
   - Create or update test files under `e2e/tests/`
   - Follow existing Playwright patterns in the project
3. Note: E2E tests may not be runnable locally — create them but flag for CI verification

#### 7c: Manual Test Cases (present to user)

1. Parse the **"Manual Test Cases"** table from the plan
2. Present the manual test scenarios to the user as a checklist they can follow
3. Do NOT attempt to automate manual test cases — they require human verification

### Step 8: Summary and Next Steps

1. Provide a summary of all changes made:
   - Files created
   - Files modified (with brief description of changes)
   - Tests added (Jest + Playwright)
2. **Non-Code Dependencies reminder**: Re-surface the `## Non-Code Dependencies` section from the plan — remind the user of any CMS entries, env vars, feature flags, or test data that still need to be set up outside of code
3. **Manual Test Cases**: Present the manual test scenarios as a checklist
4. Suggest next steps:
   - Run the full test suite: `npm test`
   - Manual testing scenarios from the plan
   - Whether to transition the Jira ticket status
   - Whether to commit and push (suggest commit message following Angular convention: `feat(XYZ-XXXX): <description>`)

## Important Notes

- **Never implement without user approval** — always present and discuss first
- **Follow Implementation Order** — respect the dependency graph from the plan, not just sequential task numbers
- **One task at a time** — announce, implement, verify, then move to the next
- **Use before/after code blocks** — the plan's "Current code" and "Change to" blocks are designed to be used directly as `oldString`/`newString` for edits. Verify they match the actual file first.
- **Preserve existing code** — only modify what the plan specifies; don't refactor surrounding code
- **Flag uncertainties** — if the plan is ambiguous or outdated, ask before assuming
- **Check for conflicts** — if a file has changed since the plan was written (before-code doesn't match), inform the user and adjust
- **Surface Non-Code Dependencies early** — CMS entries, feature flags, env vars, and test data should be called out before coding starts so they can be set up in parallel
- **Use session memory checkpoints** — save progress to `/memories/session/<ticket-id>-implementation.md` during long implementations. This prevents losing context.
- **For parsing large API responses**: prefer `mcp_microsoft_mar_convert_to_markdown` (markitdown MCP) to convert JSON files to readable markdown. If markitdown is unavailable, use the Python ADF parsing script from Step 2b.
- If the ticket is not assigned to the current user, warn before implementing
