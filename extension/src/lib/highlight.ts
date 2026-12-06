import type { CSSProperties } from "react";
import { PrismLight } from "react-syntax-highlighter";
import bash from "react-syntax-highlighter/dist/esm/languages/prism/bash";
import c from "react-syntax-highlighter/dist/esm/languages/prism/c";
import cpp from "react-syntax-highlighter/dist/esm/languages/prism/cpp";
import css from "react-syntax-highlighter/dist/esm/languages/prism/css";
import go from "react-syntax-highlighter/dist/esm/languages/prism/go";
import java from "react-syntax-highlighter/dist/esm/languages/prism/java";
import javascript from "react-syntax-highlighter/dist/esm/languages/prism/javascript";
import json from "react-syntax-highlighter/dist/esm/languages/prism/json";
import jsx from "react-syntax-highlighter/dist/esm/languages/prism/jsx";
import markdown from "react-syntax-highlighter/dist/esm/languages/prism/markdown";
import markup from "react-syntax-highlighter/dist/esm/languages/prism/markup";
import python from "react-syntax-highlighter/dist/esm/languages/prism/python";
import rust from "react-syntax-highlighter/dist/esm/languages/prism/rust";
import sql from "react-syntax-highlighter/dist/esm/languages/prism/sql";
import toml from "react-syntax-highlighter/dist/esm/languages/prism/toml";
import tsx from "react-syntax-highlighter/dist/esm/languages/prism/tsx";
import typescript from "react-syntax-highlighter/dist/esm/languages/prism/typescript";
import csharp from "react-syntax-highlighter/dist/esm/languages/prism/csharp";
import dart from "react-syntax-highlighter/dist/esm/languages/prism/dart";
import kotlin from "react-syntax-highlighter/dist/esm/languages/prism/kotlin";
import php from "react-syntax-highlighter/dist/esm/languages/prism/php";
import ruby from "react-syntax-highlighter/dist/esm/languages/prism/ruby";
import scala from "react-syntax-highlighter/dist/esm/languages/prism/scala";
import swift from "react-syntax-highlighter/dist/esm/languages/prism/swift";
import yaml from "react-syntax-highlighter/dist/esm/languages/prism/yaml";

const registered: Record<string, unknown> = {
  bash, c, cpp, csharp, css, dart, kotlin, php, ruby, scala, swift, go, java, javascript, json, jsx, markdown, markup, python, rust, sql, toml, tsx, typescript, yaml,
};
for (const [name, grammar] of Object.entries(registered)) PrismLight.registerLanguage(name, grammar);

const ALIASES: Record<string, string> = {
  py: "python", python3: "python", js: "javascript", node: "javascript", ts: "typescript", sh: "bash", shell: "bash",
  zsh: "bash", console: "bash", powershell: "bash", ps1: "bash", html: "markup", xml: "markup", svg: "markup",
  yml: "yaml", md: "markdown", "c++": "cpp", rs: "rust", golang: "go", cs: "csharp", "c#": "csharp", kt: "kotlin", rb: "ruby", ini: "toml", dockerfile: "bash",
};

export function prismLanguage(language: string): string {
  const l = language.toLowerCase();
  const resolved = ALIASES[l] ?? l;
  return resolved in registered ? resolved : "text";
}

export const Highlighter = PrismLight;

const mono: CSSProperties = {
  fontFamily: "var(--font-mono)",
  fontSize: "12.5px",
  lineHeight: "1.65",
  fontVariantLigatures: "none",
};

/** A restrained dark theme tuned to the app palette. */
export const codeTheme: Record<string, CSSProperties> = {
  'code[class*="language-"]': { ...mono, color: "#d4d4d8", background: "none", whiteSpace: "pre", tabSize: 4 },
  'pre[class*="language-"]': { ...mono, color: "#d4d4d8", background: "none", margin: 0, padding: 0, overflow: "auto" },
  comment: { color: "#6b6e76", fontStyle: "italic" },
  prolog: { color: "#6b6e76" },
  doctype: { color: "#6b6e76" },
  cdata: { color: "#6b6e76" },
  punctuation: { color: "#9a9ca3" },
  operator: { color: "#c3c5cb" },
  keyword: { color: "#ff8f7a" },
  builtin: { color: "#7cc5ff" },
  "class-name": { color: "#f0c37a" },
  function: { color: "#8fb8f0" },
  "function-variable": { color: "#8fb8f0" },
  decorator: { color: "#f0c37a" },
  annotation: { color: "#f0c37a" },
  boolean: { color: "#7cc5ff" },
  number: { color: "#7cc5ff" },
  constant: { color: "#7cc5ff" },
  string: { color: "#9ad6b0" },
  char: { color: "#9ad6b0" },
  "template-string": { color: "#9ad6b0" },
  regex: { color: "#e6b673" },
  "attr-name": { color: "#f0c37a" },
  "attr-value": { color: "#9ad6b0" },
  tag: { color: "#ff8f7a" },
  selector: { color: "#9ad6b0" },
  property: { color: "#8fb8f0" },
  variable: { color: "#d4d4d8" },
  parameter: { color: "#d4d4d8" },
  important: { color: "#ff8f7a", fontWeight: "bold" },
  bold: { fontWeight: "bold" },
  italic: { fontStyle: "italic" },
  deleted: { color: "#e5566f" },
  inserted: { color: "#5fc39c" },
};
