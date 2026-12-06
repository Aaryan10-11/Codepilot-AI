# CodePilot AI

A multi-agent coding assistant. Every question runs through three agents: a **Context** agent retrieves the relevant code from your workspace, a **Solver** streams the answer, and a **Reviewer** checks it for correctness and complexity. It runs fully offline on a local model through [Ollama](https://ollama.com), or on OpenAI, Anthropic, Gemini or DeepSeek when a key is configured.

![CodePilot AI](docs/frontend-screenshot.png)

## What it does

| Area | What you get |
| --- | --- |
| **Chat** | Streaming answers over Server-Sent Events, with six modes (Code, Debug, Explain, Review, Refactor, DSA). Answers are split into tabs (Solution, Explanation, Complexity, Trade-offs). Code blocks have Copy and Run. A *Key points* card shows the Reviewer's verdict, approach, and time and space complexity. |
| **Agent pipeline** | A live trace of each agent's status and timing, the files the Context agent grounded the answer in, and the latest run output. |
| **Agent Studio** | Run counts, tokens, average latency per agent, reviewer approval rate and a table of recent runs. |
| **Codebase** | A file tree of the indexed workspace, a syntax-highlighted viewer with deep links to line ranges, a BM25 search over the same index the Context agent uses, and an *Ask about this file* action. |
| **Problems** | Curated DSA problems, each with a Monaco editor, a self-checking starter and Run. *Hint*, *Review my code* and *Optimal solution* hand off to the DSA agents. |
| **Playground** | Python and JavaScript scratchpad with stdin, run in an isolated subprocess with a time limit. |
| **History** | Search, rename and delete saved conversations. |
| **Command palette** | `Ctrl K` jumps to chats, pages and workspace files; `Ctrl Shift O` starts a new chat. |
| **LeetCode extension** | A Chrome / Brave side panel that reads the open problem, your language and your code, then gives hints, reviews or a judge-ready solution it can insert into LeetCode's editor. See [`extension/`](extension/README.md). |

## Architecture

```
React 19 + Vite ──(REST + SSE, proxied /v1)──▶ FastAPI
                                                  │
                         ┌────────────────────────┼──────────────────────┐
                         ▼                        ▼                      ▼
                  AgentPipeline             WorkspaceIndex           CodeRunner
          Context ─▶ Solver ─▶ Reviewer   BM25 over 40-line       subprocess, timeout,
                         │                 windows, relevance       output cap
                         ▼                 gate
                  ProviderRegistry ── retries / timeouts
          Ollama · OpenAI · Anthropic · Gemini · DeepSeek
                         │
                  SessionStore (JSON, write-through)
```

- **Context is retrieved, not dumped.** Chunks must clear both a coverage threshold and a raw-score floor. Unrelated questions get no project code, and the trace says why.
- **Writing and reviewing are separate.** The Reviewer returns a JSON verdict on its own low-temperature call. If the review fails, the answer is still kept.
- **Layered and checked.** `import-linter` contracts keep the API layer away from provider adapters, mypy runs in strict mode, and ruff enforces style.

## Quick start

| Tool | Version |
| --- | --- |
| Python | 3.12 (managed by [uv](https://docs.astral.sh/uv/)) |
| Node.js | 20+ |
| Ollama | any recent version, for the local model |

```bash
# 1. A local model (or set a cloud key instead, see Configuration)
ollama pull qwen2.5:7b

# 2. API on :8000
cd backend
uv sync --all-groups
uv run uvicorn codepilot.app:create_app --factory --reload

# 3. Web app on :5173 (proxies /v1 to the API)
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>. API docs are at <http://127.0.0.1:8000/docs>.

PostgreSQL and Qdrant from `docker/compose.yaml` are optional. Health reports them as `degraded` when they are absent, because sessions are stored on disk and retrieval uses the in-process index.

## Configuration

Settings come from environment variables or `backend/.env`. Nested keys use `__`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `DEEPSEEK_API_KEY` | unset | Enable a cloud provider. The first configured one is used automatically. |
| `CODEPILOT_LLM__OLLAMA__BASE_URL` | `http://localhost:11434/v1` | Ollama endpoint |
| `CODEPILOT_LLM__OLLAMA__DEFAULT_MODEL` | `qwen2.5:7b` | Local default model |
| `CODEPILOT_WORKSPACE__ROOT` | repository root | Folder the Context agent indexes |
| `CODEPILOT_EXECUTION__ENABLED` | on outside production | Code runner on/off |
| `CODEPILOT_EXECUTION__TIMEOUT_SECONDS` | `10` | Per-run time limit |
| `CODEPILOT_STORAGE__DATA_DIR` | `.data` | Where sessions are saved |

> The code runner executes code on the API host in a subprocess with a timeout. It is not a security sandbox, so it is disabled in production unless you enable it explicitly.

## API

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/v1/health`, `/v1/health/live`, `/v1/health/ready` | GET | Health snapshot, liveness, readiness |
| `/v1/providers` | GET | Providers, configuration state, the provider in use |
| `/v1/providers/{id}/verify` | POST | Round-trip a provider |
| `/v1/providers/ollama/models` | GET | Installed local models |
| `/v1/sessions` | GET / POST | List or create conversations |
| `/v1/sessions/{id}` | GET / PATCH / DELETE | Read, rename, delete |
| `/v1/sessions/{id}/runs` | POST | Run the agent pipeline, streamed as SSE events |
| `/v1/workspace`, `/v1/workspace/files`, `/v1/workspace/file` | GET | Index stats, file list, file content |
| `/v1/workspace/reindex` | POST | Rebuild the index |
| `/v1/context/retrieve` | GET | BM25 retrieval over the workspace |
| `/v1/execution`, `/v1/execution/run` | GET / POST | Runner status, run Python or JavaScript |
| `/v1/agents/stats` | GET | Per-agent metrics and recent runs |

## Quality gates

```bash
cd backend
uv run pytest
uv run ruff check . && uv run ruff format --check .
uv run mypy
uv run lint-imports

cd frontend
npm run typecheck
npm run build
```

## Roadmap

| Milestone | Scope | Status |
| --- | --- | --- |
| M0 | Foundation, config, health, Docker | Done |
| M1 | LLM abstraction, providers, retries | Done |
| M2 | Agent pipeline, retrieval, sessions, code runner, web app | Done |
| M3 | Container sandbox for execution | Planned |
| M4 | Tree-sitter chunking and hybrid (BM25 + vector) retrieval | Planned |
| M5 | PostgreSQL persistence, authentication | Planned |

## License

License to be selected before the first public release.

---

Made with ❤️ by Aaryan Nagrale :).
