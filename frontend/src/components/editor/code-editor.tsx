import Editor, { type BeforeMount, type OnMount } from "@monaco-editor/react";
import { Skeleton } from "../ui/primitives";

const defineTheme: BeforeMount = (monaco) => {
  monaco.editor.defineTheme("codepilot", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "comment", foreground: "6b6e76", fontStyle: "italic" },
      { token: "keyword", foreground: "ff8f7a" },
      { token: "string", foreground: "9ad6b0" },
      { token: "number", foreground: "7cc5ff" },
      { token: "type", foreground: "f0c37a" },
      { token: "identifier", foreground: "d4d4d8" },
      { token: "delimiter", foreground: "9a9ca3" },
    ],
    colors: {
      "editor.background": "#0f0f11",
      "editor.foreground": "#d4d4d8",
      "editorLineNumber.foreground": "#4f5158",
      "editorLineNumber.activeForeground": "#b6b7bc",
      "editor.lineHighlightBackground": "#16161a",
      "editor.lineHighlightBorder": "#00000000",
      "editor.selectionBackground": "#2b4a6e",
      "editor.inactiveSelectionBackground": "#22303f",
      "editorCursor.foreground": "#ededef",
      "editorIndentGuide.background1": "#1e1e22",
      "editorIndentGuide.activeBackground1": "#34343a",
      "editorGutter.background": "#0f0f11",
      "editorWidget.background": "#1b1b1e",
      "editorWidget.border": "#26262a",
      "scrollbarSlider.background": "#2a2a2e88",
      "scrollbarSlider.hoverBackground": "#36363b",
    },
  });
};

export function CodeEditor({
  value,
  onChange,
  language,
  readOnly,
  onRun,
  height = "100%",
}: {
  value: string;
  onChange?: (value: string) => void;
  language: string;
  readOnly?: boolean;
  onRun?: () => void;
  height?: string | number;
}) {
  const onMount: OnMount = (editor, monaco) => {
    if (onRun) editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => onRun());
  };
  return (
    <Editor
      height={height}
      language={language}
      value={value}
      theme="codepilot"
      beforeMount={defineTheme}
      onMount={onMount}
      onChange={(v) => onChange?.(v ?? "")}
      loading={
        <div className="w-full space-y-2 p-4">
          <Skeleton className="w-1/3" />
          <Skeleton className="w-1/2" />
          <Skeleton className="w-2/5" />
        </div>
      }
      options={{
        readOnly,
        fontFamily: "JetBrains Mono, ui-monospace, Consolas, monospace",
        fontSize: 13,
        lineHeight: 21,
        fontLigatures: false,
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        renderLineHighlight: "line",
        padding: { top: 14, bottom: 14 },
        tabSize: 4,
        smoothScrolling: true,
        cursorBlinking: "smooth",
        overviewRulerLanes: 0,
        hideCursorInOverviewRuler: true,
        scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10 },
        automaticLayout: true,
      }}
    />
  );
}
