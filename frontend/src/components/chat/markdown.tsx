import { memo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "../../lib/utils";
import { CodeBlock } from "./code-block";

const components: Components = {
  pre({ children }) {
    return <>{children}</>;
  },
  code({ className, children }) {
    const match = /language-([\w+#-]+)/.exec(className ?? "");
    const text = String(children ?? "").replace(/\n$/, "");
    if (match || text.includes("\n")) {
      return <CodeBlock language={match?.[1] ?? "text"} code={text} />;
    }
    return <code>{children}</code>;
  },
  a({ href, children }) {
    return (
      <a href={href} target="_blank" rel="noreferrer noopener">
        {children}
      </a>
    );
  },
};

export const Markdown = memo(function Markdown({ content, streaming, className }: { content: string; streaming?: boolean; className?: string }) {
  return (
    <div className={cn("prose-cp", streaming && "caret-host", className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {content}
      </ReactMarkdown>
      {streaming ? <span className="caret" aria-hidden="true" /> : null}
    </div>
  );
});
