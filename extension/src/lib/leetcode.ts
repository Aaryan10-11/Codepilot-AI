/**
 * Everything the side panel knows about the LeetCode tab.
 *
 * The page is read on demand with chrome.scripting in the page's own (MAIN)
 * world, because LeetCode's Monaco editor object only exists there:
 *   - the problem comes from LeetCode's GraphQL API (same origin, so the user's
 *     session cookies apply and premium problems work for premium users);
 *   - the selected language from the language button, falling back to the
 *     language LeetCode saves in localStorage;
 *   - the code from the editor's current model.
 */

export interface Snippet {
  lang: string;
  langSlug: string;
  code: string;
}

export interface Problem {
  slug: string;
  url: string;
  id: string;
  title: string;
  difficulty: "Easy" | "Medium" | "Hard" | string;
  paidOnly: boolean;
  statement: string;
  tags: string[];
  language: { name: string; slug: string } | null;
  snippets: Snippet[];
  code: string;
  /** True when the editor still holds the untouched starter code. */
  untouched: boolean;
}

export type TabState =
  | { kind: "loading" }
  | { kind: "not-leetcode" }
  | { kind: "contest"; url: string }
  | { kind: "error"; slug: string; message: string }
  | { kind: "problem"; tabId: number; problem: Problem };

const PROBLEM_URL = /^https:\/\/leetcode\.com\/problems\/([^/?#]+)/;
const CONTEST_URL = /^https:\/\/leetcode\.com\/contest\//;

export const inExtension = typeof chrome !== "undefined" && Boolean(chrome.scripting);

export function classifyUrl(url: string | undefined): { kind: "problem"; slug: string } | { kind: "contest" } | { kind: "other" } {
  if (!url) return { kind: "other" };
  if (CONTEST_URL.test(url)) return { kind: "contest" };
  const m = PROBLEM_URL.exec(url);
  return m ? { kind: "problem", slug: m[1] } : { kind: "other" };
}

// ---------------------------------------------------------------- page code
// These functions are serialised into the page by chrome.scripting, so they
// must be self-contained: no imports, no references to outer variables.

interface PageRead {
  question: {
    questionFrontendId: string;
    title: string;
    difficulty: string;
    isPaidOnly: boolean;
    content: string | null;
    topicTags: Array<{ name: string }>;
    codeSnippets: Snippet[] | null;
  } | null;
  error: string | null;
  code: string | null;
  editorLanguage: string | null;
  buttonLabels: string[];
  savedLanguage: string | null;
}

async function readPage(slug: string): Promise<PageRead> {
  type Editor = {
    getModel(): { getValue(): string; getLanguageId?(): string } | null;
    getDomNode(): HTMLElement | null;
  };
  const w = window as unknown as { monaco?: { editor: { getEditors?(): Editor[] } } };
  const out: PageRead = { question: null, error: null, code: null, editorLanguage: null, buttonLabels: [], savedLanguage: null };

  try {
    const csrf = /(?:^|;\s*)csrftoken=([^;]+)/.exec(document.cookie)?.[1] ?? "";
    const res = await fetch("/graphql/", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json", "x-csrftoken": csrf },
      body: JSON.stringify({
        operationName: "codepilotQuestion",
        query:
          "query codepilotQuestion($titleSlug: String!) { question(titleSlug: $titleSlug) { questionFrontendId title difficulty isPaidOnly content topicTags { name } codeSnippets { lang langSlug code } } }",
        variables: { titleSlug: slug },
      }),
    });
    const json = (await res.json()) as { data?: { question?: PageRead["question"] } };
    out.question = json.data?.question ?? null;
    if (!out.question) out.error = `LeetCode returned no data for "${slug}" (HTTP ${res.status}).`;
  } catch (e) {
    out.error = `Could not reach LeetCode's API: ${(e as Error).message}`;
  }

  // The code editor is the tallest Monaco editor on the page.
  const editors = (w.monaco?.editor.getEditors?.() ?? []).filter((e) => e.getModel());
  editors.sort((a, b) => (b.getDomNode()?.offsetHeight ?? 0) - (a.getDomNode()?.offsetHeight ?? 0));
  const model = editors[0]?.getModel();
  if (model) {
    out.code = model.getValue();
    out.editorLanguage = model.getLanguageId?.() ?? null;
  }

  out.buttonLabels = Array.from(document.querySelectorAll("button"))
    .map((b) => (b.textContent ?? "").trim())
    .filter((t) => t.length > 0 && t.length <= 16);
  try {
    const saved = localStorage.getItem("global_lang");
    out.savedLanguage = saved ? (JSON.parse(saved) as string) : null;
  } catch {
    out.savedLanguage = null;
  }
  return out;
}

function writeEditor(code: string, run: boolean): { ok: boolean; message: string } {
  type Model = { getFullModelRange(): unknown };
  type Editor = {
    getModel(): Model | null;
    getDomNode(): HTMLElement | null;
    executeEdits(source: string, edits: Array<{ range: unknown; text: string; forceMoveMarkers?: boolean }>): boolean;
    pushUndoStop(): void;
    focus(): void;
  };
  const w = window as unknown as { monaco?: { editor: { getEditors?(): Editor[] } } };
  const editors = (w.monaco?.editor.getEditors?.() ?? []).filter((e) => e.getModel());
  editors.sort((a, b) => (b.getDomNode()?.offsetHeight ?? 0) - (a.getDomNode()?.offsetHeight ?? 0));
  const editor = editors[0];
  const model = editor?.getModel();
  if (!editor || !model) return { ok: false, message: "Could not find LeetCode's code editor on this page." };

  // executeEdits keeps LeetCode's undo history: Ctrl+Z restores the user's code.
  editor.pushUndoStop();
  editor.executeEdits("codepilot", [{ range: model.getFullModelRange(), text: code, forceMoveMarkers: true }]);
  editor.pushUndoStop();
  editor.focus();

  if (!run) return { ok: true, message: "Inserted into the editor. Ctrl+Z to undo." };
  const button =
    document.querySelector<HTMLButtonElement>('[data-e2e-locator="console-run-button"]') ??
    Array.from(document.querySelectorAll<HTMLButtonElement>("button")).find((b) => (b.textContent ?? "").trim() === "Run") ??
    null;
  if (!button) return { ok: true, message: "Inserted. Could not find the Run button, run it from LeetCode." };
  button.click();
  return { ok: true, message: "Inserted and running the sample tests on LeetCode." };
}

// ------------------------------------------------------------- panel side

/** Turn LeetCode's statement HTML into plain text the model reads well. */
export function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const BLOCK = new Set(["P", "DIV", "PRE", "UL", "OL", "LI", "H1", "H2", "H3", "H4", "TABLE", "TR", "BLOCKQUOTE"]);
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? "").replace(/ /g, " ");
    if (!(node instanceof Element)) return "";
    if (node.tagName === "IMG") return "[image]";
    if (node.tagName === "BR") return "\n";
    if (node.tagName === "SUP") return `^${node.textContent ?? ""}`;
    if (node.tagName === "PRE") return `\n${node.textContent ?? ""}\n`;
    const inner = Array.from(node.childNodes).map(walk).join("");
    if (node.tagName === "LI") return `\n- ${inner.trim()}`;
    if (node.tagName === "TD" || node.tagName === "TH") return `${inner.trim()} | `;
    return BLOCK.has(node.tagName) ? `\n${inner}\n` : inner;
  };
  return walk(doc.body)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const MONACO_TO_SLUG: Record<string, string> = {
  python: "python3",
  cpp: "cpp",
  java: "java",
  javascript: "javascript",
  typescript: "typescript",
  csharp: "csharp",
  c: "c",
  go: "golang",
  rust: "rust",
  kotlin: "kotlin",
  swift: "swift",
  ruby: "ruby",
  php: "php",
  scala: "scala",
  dart: "dart",
};

function pickLanguage(read: PageRead, snippets: Snippet[]): Snippet | null {
  if (!snippets.length) return null;
  // 1. The label on LeetCode's language button ("Python3", "C++", …).
  const labels = new Set(read.buttonLabels);
  const byButton = snippets.find((s) => labels.has(s.lang));
  if (byButton) return byButton;
  // 2. The language LeetCode remembers for the user.
  const bySaved = snippets.find((s) => s.langSlug === read.savedLanguage);
  if (bySaved) return bySaved;
  // 3. The editor model's language.
  const slug = read.editorLanguage ? MONACO_TO_SLUG[read.editorLanguage] : undefined;
  return snippets.find((s) => s.langSlug === slug) ?? null;
}

const normalise = (code: string) => code.replace(/\s+/g, "");

export async function readProblem(tabId: number, slug: string, url: string): Promise<Problem> {
  const [result] = await chrome.scripting.executeScript({ target: { tabId }, world: "MAIN", func: readPage, args: [slug] });
  const read = result?.result as PageRead | undefined;
  if (!read) throw new Error("Could not read the LeetCode page. Reload the tab and try again.");
  if (!read.question) throw new Error(read.error ?? "LeetCode did not return this problem.");
  const q = read.question;
  const snippets = q.codeSnippets ?? [];
  const lang = pickLanguage(read, snippets);
  const code = read.code ?? lang?.code ?? "";
  return {
    slug,
    url,
    id: q.questionFrontendId,
    title: q.title,
    difficulty: q.difficulty,
    paidOnly: q.isPaidOnly,
    statement: q.content ? htmlToText(q.content) : "",
    tags: q.topicTags.map((t) => t.name),
    language: lang ? { name: lang.lang, slug: lang.langSlug } : null,
    snippets,
    code,
    untouched: !code.trim() || (lang ? normalise(code) === normalise(lang.code) : false),
  };
}

export async function insertCode(tabId: number, code: string, run: boolean) {
  const [result] = await chrome.scripting.executeScript({ target: { tabId }, world: "MAIN", func: writeEditor, args: [code, run] });
  return (result?.result as { ok: boolean; message: string } | undefined) ?? { ok: false, message: "The page did not respond." };
}

// ---------------------------------------------------------- outside Chrome
// `npm run dev` opens the panel as a normal page: show a sample problem.

export const SAMPLE_PROBLEM: Problem = {
  slug: "two-sum",
  url: "https://leetcode.com/problems/two-sum/",
  id: "1",
  title: "Two Sum",
  difficulty: "Easy",
  paidOnly: false,
  statement:
    "Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.\n\nYou may assume that each input would have exactly one solution, and you may not use the same element twice.\n\nYou can return the answer in any order.\n\nExample 1:\nInput: nums = [2,7,11,15], target = 9\nOutput: [0,1]\nExplanation: Because nums[0] + nums[1] == 9, we return [0, 1].\n\nExample 2:\nInput: nums = [3,2,4], target = 6\nOutput: [1,2]\n\nConstraints:\n- 2 <= nums.length <= 10^4\n- -10^9 <= nums[i] <= 10^9\n- -10^9 <= target <= 10^9\n- Only one valid answer exists.",
  tags: ["Array", "Hash Table"],
  language: { name: "Python3", slug: "python3" },
  snippets: [
    { lang: "Python3", langSlug: "python3", code: "class Solution:\n    def twoSum(self, nums: List[int], target: int) -> List[int]:\n        " },
  ],
  code: "class Solution:\n    def twoSum(self, nums: List[int], target: int) -> List[int]:\n        ",
  untouched: true,
};
