import type { Mode } from "./api";
import type { Problem } from "./leetcode";

export type ActionId = "hint" | "solve" | "review" | "fix";

export interface Action {
  id: ActionId;
  label: string;
  mode: Mode;
  review: boolean;
  needsCode: boolean;
  description: string;
}

export const ACTIONS: Action[] = [
  { id: "hint", label: "Hint", mode: "explain", review: false, needsCode: false, description: "Nudges toward the idea, no solution" },
  { id: "solve", label: "Solve", mode: "dsa", review: true, needsCode: false, description: "Optimal, judge-ready solution" },
  { id: "review", label: "Review my code", mode: "review", review: true, needsCode: true, description: "Will it pass? Bugs and edge cases" },
  { id: "fix", label: "Fix my code", mode: "debug", review: true, needsCode: true, description: "Find why it fails and fix it" },
];

/** First line of every message the extension sends; the panel shows only this line. */
export const MARKER = "[LeetCode]";

const TASKS: Record<ActionId, (lang: string) => string> = {
  hint: (lang) => `Give me hints for solving this in ${lang}. Do not give the full solution.`,
  solve: (lang) => `Give the optimal solution in ${lang}, using exactly the class and method signature from the starter code.`,
  review: (lang) => `Review my ${lang} code below. Would it be accepted? Point out bugs, failing edge cases and complexity problems.`,
  fix: (lang) => `My ${lang} code below fails on LeetCode. Find the bug and fix it, keeping my approach where possible.`,
};

function fence(lang: string, code: string) {
  return `\`\`\`${lang}\n${code.trimEnd()}\n\`\`\``;
}

export function headline(problem: Problem, label: string) {
  const lang = problem.language?.name ?? "the selected language";
  return `${MARKER} ${problem.id}. ${problem.title} · ${label} · ${lang}`;
}

/**
 * The message for an action. The statement is included only in the first
 * message of a conversation; later turns rely on the session history.
 */
export function buildPrompt(problem: Problem, action: Action, firstTurn: boolean): string {
  const lang = problem.language?.name ?? "Python3";
  const slug = problem.language?.slug ?? "python";
  const starter = problem.snippets.find((s) => s.langSlug === problem.language?.slug)?.code ?? "";
  const parts = [headline(problem, action.label), ""];

  if (firstTurn) {
    parts.push(
      `Problem: ${problem.id}. ${problem.title} (${problem.difficulty})`,
      problem.tags.length ? `Topics: ${problem.tags.join(", ")}` : "",
      "",
      problem.statement.slice(0, 7000),
      "",
    );
  }
  parts.push(`Language: ${lang}`);

  if (action.needsCode) {
    parts.push("", "My code:", fence(slug, problem.code));
  } else if (starter) {
    parts.push("", "Starter code (keep this signature):", fence(slug, starter));
  }
  parts.push("", `Task: ${TASKS[action.id](lang)}`);
  return parts.filter((p, i, all) => !(p === "" && all[i - 1] === "")).join("\n");
}

/** A free-form follow-up, with the user's current code so answers stay in sync. */
export function buildFollowUp(problem: Problem, question: string, firstTurn: boolean): string {
  const lang = problem.language?.name ?? "the selected language";
  const parts = [`${MARKER} ${problem.id}. ${problem.title} · Question · ${lang}`, ""];
  if (firstTurn) parts.push(`Problem: ${problem.id}. ${problem.title} (${problem.difficulty})`, "", problem.statement.slice(0, 7000), "");
  if (!problem.untouched && problem.code.trim()) parts.push(`My current ${lang} code:`, fence(problem.language?.slug ?? "", problem.code), "");
  parts.push(question.trim());
  return parts.join("\n");
}

/** What the panel shows for a user message: the headline, and the free-form question if any. */
export function displayUserMessage(content: string): { headline: string; question: string | null } {
  if (!content.startsWith(MARKER)) return { headline: content, question: null };
  const [first, ...rest] = content.split("\n");
  const headline = first.slice(MARKER.length).trim();
  if (!headline.includes("· Question ·")) return { headline, question: null };
  // The question is the text after the last code fence or statement.
  const body = rest.join("\n");
  const lastFence = body.lastIndexOf("```");
  const tail = (lastFence >= 0 ? body.slice(lastFence + 3) : body.split("\n\n").pop() ?? "").trim();
  return { headline, question: tail || null };
}
