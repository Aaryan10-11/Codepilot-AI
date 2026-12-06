export interface Section {
  title: string;
  body: string;
}

/**
 * Split an answer into its "## " sections so the UI can show them as tabs.
 * Headings inside fenced code blocks are ignored. Text before the first
 * heading is returned as `lead`.
 */
export function splitSections(markdown: string): { lead: string; sections: Section[] } {
  const lines = markdown.split("\n");
  const sections: Section[] = [];
  const lead: string[] = [];
  let current: Section | null = null;
  let inFence = false;

  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    const heading = !inFence ? /^##\s+(.+?)\s*#*\s*$/.exec(line) : null;
    if (heading) {
      current = { title: heading[1].replace(/[*_`]/g, "").replace(/\s+[—–-]\s+.*$/, "").trim(), body: "" };
      sections.push(current);
      continue;
    }
    if (current) current.body += `${line}\n`;
    else lead.push(line);
  }

  return { lead: lead.join("\n").trim(), sections: sections.map((s) => ({ ...s, body: s.body.trim() })) };
}
