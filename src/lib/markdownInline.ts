export type MarkdownInline =
  | { kind: "text" | "strong" | "code"; text: string }
  | { kind: "link"; text: string; href: string };

export const markdownInline = (
  text: string,
  baseUrl?: string,
): MarkdownInline[] => {
  const parts: MarkdownInline[] = [];
  const pattern =
    /\*\*([^*\n]+)\*\*|`([^`\n]+)`|!?\[([^\]\n]+)\]\(((?:[^\s()]|\([^\s()]*\))+)\)/g;
  let offset = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > offset)
      parts.push({ kind: "text", text: text.slice(offset, match.index) });
    if (match[1]) parts.push({ kind: "strong", text: match[1] });
    else if (match[2]) parts.push({ kind: "code", text: match[2] });
    else {
      let href: string | undefined;
      try {
        const url = new URL(match[4], baseUrl);
        if (["https:", "http:"].includes(url.protocol)) href = url.href;
      } catch {
        /* 不正なリンクは文字列として表示する。 */
      }
      // 外部画像は自動で読み込まず、ラベル付きリンクとして表示する。
      parts.push(
        href
          ? { kind: "link", text: match[3], href }
          : { kind: "text", text: match[0] },
      );
    }
    offset = match.index + match[0].length;
  }
  if (offset < text.length)
    parts.push({ kind: "text", text: text.slice(offset) });
  return parts;
};
