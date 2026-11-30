export { markdownInline as issueMarkdownInline } from "$lib/markdownInline";

export type MarkdownBlock = {
  kind: "heading" | "paragraph" | "list" | "code";
  lines: string[];
};

export const issueMarkdownTask = (
  line: string,
): { checked: boolean; text: string } | null => {
  const task = /^\[([ xX])\](?:[ \t]+(.*)|$)/.exec(line);
  return task
    ? { checked: task[1].toLowerCase() === "x", text: task[2] ?? "" }
    : null;
};

export const issueMarkdownBlocks = (body: string): MarkdownBlock[] => {
  const blocks: MarkdownBlock[] = [];
  let current: MarkdownBlock | null = null;
  let fenced = false;
  for (const line of body.replace(/\r\n/g, "\n").split("\n")) {
    if (/^\s*```/.test(line)) {
      fenced = !fenced;
      current = fenced ? { kind: "code", lines: [] } : null;
      if (current) blocks.push(current);
      continue;
    }
    if (fenced) {
      current?.lines.push(line);
      continue;
    }
    if (!line.trim()) {
      current = null;
      continue;
    }
    const heading = /^#{1,6}\s+(.+)$/.exec(line);
    if (heading) {
      blocks.push({ kind: "heading", lines: [heading[1]] });
      current = null;
      continue;
    }
    const item = /^\s*(?:[-*+] |\d+\. )(.+)$/.exec(line);
    const kind = item ? "list" : "paragraph";
    if (!current || current.kind !== kind) {
      current = { kind, lines: [] };
      blocks.push(current);
    }
    current.lines.push(item ? item[1] : line);
  }
  return blocks;
};
