# CodePilot for LeetCode

A Chrome / Brave side-panel extension. Open any LeetCode problem and it reads the problem, the language selected in the editor and your current code, then runs the CodePilot agents (Solver, Reviewer) on it.

| Action | What you get |
| --- | --- |
| **Hint** | Three progressive hints and the target complexity, never the full solution |
| **Solve** | The optimal solution in your language and LeetCode's exact signature, with explanation, complexity and trade-offs, checked by the Reviewer |
| **Review my code** | Whether your code would be accepted, failing edge cases, and a fixed version |
| **Fix my code** | The root cause of a failing submission and the fix |
| **Ask** | Free-form follow-up questions about the problem |

Code blocks have **Insert** (replace the editor's code, `Ctrl+Z` undoes it) and **Insert & Run** (also clicks LeetCode's Run for the sample tests). The extension never presses Submit.

Each problem keeps its own conversation, stored by the API server, so it also shows up in the web app's History.

## Install

You need the CodePilot API running (see the main README):

```bash
cd backend
uv run uvicorn codepilot.app:create_app --factory
```

Build the extension:

```bash
cd extension
npm install
npm run build
```

Then load it:

1. Open `chrome://extensions` (or `brave://extensions`) and turn on **Developer mode**.
2. Click **Load unpacked** and choose `extension/dist`.
3. Pin CodePilot, open a LeetCode problem and click the icon (or press `Alt+Shift+L`).

After changing the code, run `npm run build` again and click the reload icon on the extension's card.

## How it works

```
LeetCode tab                         Side panel (React)                    CodePilot API
────────────                         ──────────────────                    ─────────────
GraphQL: statement, snippets  ◀──┐
Monaco editor: your code      ◀──┼── chrome.scripting (MAIN world)
Language button / global_lang ◀──┘        │
                                          ├── POST /v1/sessions/{id}/runs ──▶ Solver → Reviewer
Monaco executeEdits, Run button ◀── Insert │  ◀── SSE stream ─────────────────  target: "leetcode"
```

- **No content script.** The page is read only when the panel needs it, with `chrome.scripting.executeScript` in the page's MAIN world. Monaco's editor object only exists there.
- **The problem comes from LeetCode's GraphQL API**, not by scraping the HTML. Its class names change often.
- **The language** is read from the editor's language button. It falls back to the language LeetCode saves in `localStorage`, then to the Monaco model's language.
- **Requests set `target: "leetcode"`.** The backend then asks the Solver for judge-ready code with no `main` and no printing, keeps hints free of solutions, and skips workspace retrieval.
- **Contest pages (`/contest/...`) are blocked.** LeetCode does not allow AI assistance during contests.

## Settings

The gear icon sets the API address and the model. The default is `http://127.0.0.1:8000`, and the model picker offers your configured cloud providers and local Ollama models. You can also turn the Reviewer off. Setting a hosted API address asks Chrome for permission for that host.

## Develop

```bash
npm run dev        # http://localhost:5174/sidepanel.html, with a sample problem
npm run typecheck
```

Outside the extension, the panel shows a sample problem (Two Sum) and proxies `/v1` to the API. You can work on the UI with hot reload, without reloading the extension.
