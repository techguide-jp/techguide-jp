type LetterBlock =
  | { kind: "paragraph"; lines: string[] }
  | { kind: "heading"; level: number; text: string }
  | { kind: "divider" }
  | { kind: "list"; start: number | null; items: string[][] };

export const readLetterBlocks = (body: string): LetterBlock[] => {
  const blocks: LetterBlock[] = [];
  let current: LetterBlock | undefined;
  for (const line of body.split(/\r\n?|\n/)) {
    if (!line.trim()) {
      current = undefined;
      continue;
    }
    if (/^ {0,3}-{3,}[ \t]*$/.test(line)) {
      blocks.push({ kind: "divider" });
      current = undefined;
      continue;
    }
    const heading = /^ {0,3}(#{1,6})[ \t]+(.+)$/.exec(line);
    if (heading) {
      blocks.push({
        kind: "heading",
        level: heading[1].length,
        text: heading[2],
      });
      current = undefined;
      continue;
    }
    const item = /^ {0,3}(?:[-+*]|(\d{1,9})[.)])[ \t]+(.*)$/.exec(line);
    if (item) {
      const start = item[1] ? Number(item[1]) : null;
      if (
        current?.kind === "list" &&
        (current.start === null) === (start === null)
      ) {
        current.items.push([item[2]]);
      } else {
        current = { kind: "list", start, items: [[item[2]]] };
        blocks.push(current);
      }
      continue;
    }
    if (current?.kind === "list" && /^(?: {2,}|\t)/.test(line)) {
      current.items.at(-1)?.push(line.trimStart());
      continue;
    }
    if (current?.kind === "paragraph") {
      current.lines.push(line);
    } else {
      current = { kind: "paragraph", lines: [line] };
      blocks.push(current);
    }
  }
  return blocks;
};
