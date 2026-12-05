import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, FileCode2, Folder, FolderOpen, Loader2, MessageSquareText, RefreshCw, Search, X } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Topbar } from "../components/shell/topbar";
import { Button, EmptyState, Skeleton } from "../components/ui/primitives";
import { api } from "../lib/api";
import { codeTheme, Highlighter, prismLanguage } from "../lib/highlight";
import type { RetrievedChunk, WorkspaceFile } from "../lib/types";
import { cn, formatBytes, formatNumber, languageLabel } from "../lib/utils";
import { useChat } from "../stores/chat";
import { useSystem } from "../stores/system";
import { useUI } from "../stores/ui";

interface TreeNode {
  name: string;
  path: string;
  dirs: Map<string, TreeNode>;
  files: WorkspaceFile[];
}

function buildTree(files: WorkspaceFile[]): TreeNode {
  const root: TreeNode = { name: "", path: "", dirs: new Map(), files: [] };
  for (const f of files) {
    const parts = f.path.split("/");
    let node = root;
    for (const part of parts.slice(0, -1)) {
      const path = node.path ? `${node.path}/${part}` : part;
      if (!node.dirs.has(part)) node.dirs.set(part, { name: part, path, dirs: new Map(), files: [] });
      node = node.dirs.get(part)!;
    }
    node.files.push(f);
  }
  return root;
}

export function CodebasePage() {
  const [params, setParams] = useSearchParams();
  const path = params.get("path");
  const line = Number(params.get("line") ?? 0) || null;
  const [files, setFiles] = useState<WorkspaceFile[] | null>(null);
  const [filter, setFilter] = useState("");
  const [view, setView] = useState<"files" | "search">("files");
  const { workspace, reindex, reindexing } = useSystem();

  useEffect(() => {
    api
      .files()
      .then((r) => setFiles(r.files))
      .catch(() => setFiles([]));
  }, [workspace?.indexed_at]);

  const open = (p: string, l?: number) => setParams(l ? { path: p, line: String(l) } : { path: p });

  return (
    <>
      <Topbar
        crumbs={["Codebase", ...(path ? path.split("/") : [workspace?.name ?? "Workspace"])]}
        actions={
          <Button variant="ghost" size="sm" onClick={() => void reindex()} disabled={reindexing}>
            <RefreshCw className={cn("h-3.5 w-3.5", reindexing && "animate-spin")} /> Re-index
          </Button>
        }
      />
      <div className="flex min-h-0 flex-1">
        <aside className="flex w-[300px] shrink-0 flex-col border-r border-line-soft max-md:hidden">
          <div role="tablist" className="flex gap-5 border-b border-line-soft px-4">
            <button type="button" role="tab" aria-selected={view === "files"} className="tab !h-10 !text-xs" onClick={() => setView("files")}>
              Files <span className="num text-2xs text-muted">{formatNumber(files?.length)}</span>
            </button>
            <button type="button" role="tab" aria-selected={view === "search"} className="tab !h-10 !text-xs" onClick={() => setView("search")}>
              Semantic search
            </button>
          </div>
          {view === "files" ? (
            <>
              <div className="p-3">
                <div className="flex h-8 items-center gap-2 rounded-md border border-line-soft bg-surface px-2.5">
                  <Search className="h-3.5 w-3.5 text-muted" />
                  <input
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    placeholder="Filter files"
                    className="min-w-0 flex-1 bg-transparent text-xs text-fg placeholder:text-muted focus:outline-none"
                  />
                  {filter ? (
                    <button type="button" onClick={() => setFilter("")} className="text-muted hover:text-fg" aria-label="Clear filter">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
                {files === null ? (
                  <div className="space-y-2 p-2">
                    {Array.from({ length: 10 }, (_, i) => (
                      <Skeleton key={i} className={i % 3 ? "w-2/3" : "w-1/2"} />
                    ))}
                  </div>
                ) : filter ? (
                  <FlatList files={files.filter((f) => f.path.toLowerCase().includes(filter.toLowerCase()))} selected={path} onOpen={open} />
                ) : (
                  <Tree files={files} selected={path} onOpen={open} />
                )}
              </div>
            </>
          ) : (
            <SearchPanel onOpen={open} />
          )}
        </aside>
        <main className="flex min-w-0 flex-1 flex-col">{path ? <FileViewer path={path} line={line} /> : <Overview files={files} onOpen={open} />}</main>
      </div>
    </>
  );
}

function Tree({ files, selected, onOpen }: { files: WorkspaceFile[]; selected: string | null; onOpen: (p: string) => void }) {
  const tree = useMemo(() => buildTree(files), [files]);
  const [open, setOpen] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (!selected) return;
    const parts = selected.split("/").slice(0, -1);
    setOpen((prev) => {
      const next = new Set(prev);
      parts.forEach((_, i) => next.add(parts.slice(0, i + 1).join("/")));
      return next;
    });
  }, [selected]);

  const toggle = (p: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(p)) next.delete(p);
      else next.add(p);
      return next;
    });

  const render = (node: TreeNode, depth: number): React.ReactNode => (
    <>
      {[...node.dirs.values()]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((dir) => {
          const isOpen = open.has(dir.path);
          return (
            <li key={dir.path}>
              <button
                type="button"
                onClick={() => toggle(dir.path)}
                className="flex h-7 w-full items-center gap-1.5 rounded-md pr-2 text-left text-xs text-fg-2 hover:bg-raised hover:text-fg"
                style={{ paddingLeft: 6 + depth * 12 }}
              >
                <ChevronRight className={cn("h-3 w-3 shrink-0 text-muted transition-transform", isOpen && "rotate-90")} />
                {isOpen ? <FolderOpen className="h-3.5 w-3.5 shrink-0 text-muted" /> : <Folder className="h-3.5 w-3.5 shrink-0 text-muted" />}
                <span className="truncate">{dir.name}</span>
              </button>
              {isOpen ? <ul>{render(dir, depth + 1)}</ul> : null}
            </li>
          );
        })}
      {[...node.files]
        .sort((a, b) => a.path.localeCompare(b.path))
        .map((f) => (
          <li key={f.path}>
            <button
              type="button"
              onClick={() => onOpen(f.path)}
              className={cn(
                "flex h-7 w-full items-center gap-1.5 rounded-md pr-2 text-left text-xs hover:bg-raised",
                f.path === selected ? "bg-raised text-fg" : "text-fg-2 hover:text-fg",
              )}
              style={{ paddingLeft: 22 + depth * 12 }}
            >
              <FileCode2 className="h-3.5 w-3.5 shrink-0 text-muted" />
              <span className="truncate">{f.path.split("/").pop()}</span>
            </button>
          </li>
        ))}
    </>
  );

  return <ul>{render(tree, 0)}</ul>;
}

function FlatList({ files, selected, onOpen }: { files: WorkspaceFile[]; selected: string | null; onOpen: (p: string) => void }) {
  if (!files.length) return <p className="px-3 py-6 text-center text-xs text-muted">No files match.</p>;
  return (
    <ul>
      {files.slice(0, 300).map((f) => (
        <li key={f.path}>
          <button
            type="button"
            onClick={() => onOpen(f.path)}
            className={cn("flex w-full flex-col rounded-md px-2.5 py-1.5 text-left hover:bg-raised", f.path === selected && "bg-raised")}
          >
            <span className="truncate text-xs text-fg-2">{f.path.split("/").pop()}</span>
            <span className="num truncate text-2xs text-muted">{f.path}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function SearchPanel({ onOpen }: { onOpen: (p: string, l?: number) => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<RetrievedChunk[] | null>(null);
  const [loading, setLoading] = useState(false);

  const search = async () => {
    if (!query.trim()) return;
    setLoading(true);
    try {
      setResults((await api.retrieve(query, 12)).chunks);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <form
        className="p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <div className="flex h-8 items-center gap-2 rounded-md border border-line-soft bg-surface px-2.5 focus-within:border-line">
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin text-muted" /> : <Search className="h-3.5 w-3.5 text-muted" />}
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. provider retry backoff"
            className="min-w-0 flex-1 bg-transparent text-xs text-fg placeholder:text-muted focus:outline-none"
          />
        </div>
        <p className="mt-2 text-2xs text-muted">The same BM25 retrieval the Context agent uses.</p>
      </form>
      <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pb-4">
        {results?.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => onOpen(c.path, c.start_line)}
              className="w-full rounded-md border border-line-soft bg-surface px-3 py-2 text-left hover:border-line"
            >
              <span className="flex items-center gap-2">
                <span className="truncate text-xs text-fg">{c.path.split("/").pop()}</span>
                <span className="num ml-auto text-2xs text-muted">{(c.score * 100).toFixed(0)}</span>
              </span>
              <span className="num block truncate text-2xs text-muted">
                {c.path} · L{c.start_line}–{c.end_line}
              </span>
              <code className="num mt-1.5 line-clamp-3 block text-2xs whitespace-pre-wrap text-fg-2">{c.content.trim().slice(0, 220)}</code>
            </button>
          </li>
        ))}
        {results && !results.length ? <li className="py-6 text-center text-xs text-muted">Nothing relevant found.</li> : null}
      </ul>
    </>
  );
}

function FileViewer({ path, line }: { path: string; line: number | null }) {
  const [file, setFile] = useState<(WorkspaceFile & { content: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const setDraft = useUI((s) => s.setDraft);
  const navigate = useNavigate();

  useEffect(() => {
    setFile(null);
    setError(null);
    api
      .file(path)
      .then(setFile)
      .catch((e: Error) => setError(e.message));
  }, [path]);

  useEffect(() => {
    if (!file || !line) return;
    requestAnimationFrame(() => ref.current?.querySelector(`[data-line="${line}"]`)?.scrollIntoView({ block: "center" }));
  }, [file, line]);

  const ask = () => {
    if (!file) return;
    useChat.getState().reset();
    setDraft({ text: `Explain \`${file.path}\`: what it is responsible for, how it fits into the project, and anything worth improving.`, mode: "explain" });
    navigate("/");
  };

  if (error) return <EmptyState icon={<FileCode2 className="h-4 w-4" />} title="Could not open file" body={error} />;
  if (!file)
    return (
      <div className="space-y-2.5 p-6">
        {Array.from({ length: 14 }, (_, i) => (
          <Skeleton key={i} className={["w-1/3", "w-2/3", "w-1/2", "w-3/5"][i % 4]} />
        ))}
      </div>
    );

  const highlightEnd = line ? line + 39 : 0;
  return (
    <>
      <div className="flex h-11 shrink-0 items-center gap-3 border-b border-line-soft px-4">
        <span className="num truncate text-xs text-fg-2">{file.path}</span>
        <span className="num hidden text-2xs text-muted sm:inline">
          {languageLabel(file.language)} · {formatNumber(file.lines)} lines · {formatBytes(file.size)}
        </span>
        <Button variant="secondary" size="sm" className="ml-auto" onClick={ask}>
          <MessageSquareText className="h-3.5 w-3.5" /> Ask about this file
        </Button>
      </div>
      <div ref={ref} className="min-h-0 flex-1 overflow-auto bg-surface py-3">
        <Highlighter
          language={prismLanguage(file.language)}
          style={codeTheme}
          showLineNumbers
          wrapLines
          lineProps={(n: number) => ({
            "data-line": n,
            style: {
              display: "block",
              background: line && n >= line && n <= Math.min(highlightEnd, file.lines) ? "rgba(74,138,214,0.08)" : undefined,
              boxShadow: line && n >= line && n <= Math.min(highlightEnd, file.lines) ? "inset 1px 0 0 #4a8ad6" : undefined,
            },
          })}
          lineNumberStyle={{ minWidth: "3.2em", paddingRight: "1.4em", color: "#4f5158", textAlign: "right", userSelect: "none" }}
          customStyle={{ margin: 0, padding: "0 16px 0 4px", background: "transparent" }}
        >
          {file.content}
        </Highlighter>
      </div>
    </>
  );
}

function Overview({ files, onOpen }: { files: WorkspaceFile[] | null; onOpen: (p: string) => void }) {
  const workspace = useSystem((s) => s.workspace);
  const langs = workspace ? Object.entries(workspace.languages).sort((a, b) => b[1] - a[1]) : [];
  const largest = files ? [...files].sort((a, b) => b.lines - a.lines).slice(0, 8) : [];
  const total = langs.reduce((n, [, c]) => n + c, 0) || 1;
  return (
    <div className="overflow-y-auto px-8 py-8">
      <p className="text-2xs font-medium tracking-[0.08em] text-muted uppercase">Indexed workspace</p>
      <h1 className="mt-1.5 text-xl font-semibold tracking-tight text-fg">{workspace?.name ?? "Workspace"}</h1>
      <p className="num mt-1 truncate text-xs text-muted">{workspace?.root}</p>

      <dl className="mt-6 grid max-w-[720px] grid-cols-2 gap-px overflow-hidden rounded-lg border border-line-soft bg-line-soft sm:grid-cols-4">
        {[
          ["Files", formatNumber(workspace?.files)],
          ["Chunks", formatNumber(workspace?.chunks)],
          ["Languages", formatNumber(langs.length)],
          ["Index time", workspace?.duration_ms != null ? `${Math.round(workspace.duration_ms)}ms` : "—"],
        ].map(([k, v]) => (
          <div key={k} className="bg-surface px-4 py-3">
            <dt className="text-2xs text-muted">{k}</dt>
            <dd className="num mt-1 text-lg text-fg">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-8 grid max-w-[720px] gap-8 md:grid-cols-2">
        <section>
          <h2 className="text-2xs font-medium tracking-[0.06em] text-muted uppercase">Languages</h2>
          <ul className="mt-3 space-y-2.5">
            {langs.slice(0, 8).map(([lang, count]) => (
              <li key={lang}>
                <div className="flex items-center text-xs">
                  <span className="text-fg-2">{languageLabel(lang)}</span>
                  <span className="num ml-auto text-muted">{count}</span>
                </div>
                <div className="mt-1 h-px bg-line">
                  <div className="h-px bg-fg-2" style={{ width: `${(count / total) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2 className="text-2xs font-medium tracking-[0.06em] text-muted uppercase">Largest files</h2>
          <ul className="mt-2">
            {largest.map((f) => (
              <li key={f.path}>
                <button type="button" onClick={() => onOpen(f.path)} className="flex w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-xs hover:bg-raised">
                  <span className="truncate text-fg-2">{f.path}</span>
                  <span className="num ml-auto shrink-0 text-muted">{formatNumber(f.lines)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <p className="mt-8 max-w-[560px] text-xs leading-relaxed text-muted">
        Pick a file to read it, or use <span className="text-fg-2">Semantic search</span> to query the index the Context agent retrieves from. Files under
        <span className="num"> node_modules</span>, <span className="num">.git</span> and virtualenvs are skipped.
      </p>
    </div>
  );
}
