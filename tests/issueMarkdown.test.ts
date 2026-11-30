import { describe, expect, it } from "vitest";
import {
  issueMarkdownBlocks,
  issueMarkdownInline,
  issueMarkdownTask,
} from "$lib/issueMarkdown";
import { markdownInline } from "$lib/markdownInline";

describe("Issue本文の安全な表示", () => {
  it("HTMLを表示用文字列として保持し、リンクの実行スキームを拒否する", () => {
    expect(issueMarkdownBlocks("<script>alert(1)</script>")[0].lines[0]).toBe(
      "<script>alert(1)</script>",
    );
    expect(
      issueMarkdownInline(
        "[実行](javascript:alert) [外部](https://example.com)",
        "https://github.com/org/repo/issues/1",
      ),
    ).toEqual([
      { kind: "text", text: "[実行](javascript:alert)" },
      { kind: "text", text: " " },
      { kind: "link", text: "外部", href: "https://example.com/" },
    ]);
  });
  it("コード内の見出しや箇条書きを解釈しない", () => {
    expect(
      issueMarkdownBlocks("```md\n## title\n- [x] item\n```\n## 完了条件"),
    ).toEqual([
      { kind: "code", lines: ["## title", "- [x] item"] },
      { kind: "heading", lines: ["完了条件"] },
    ]);
  });
  it("通常の箇条書きと混在してもタスクリストの完了状態を読み取る", () => {
    const [block] = issueMarkdownBlocks(
      "- [ ] 未完了\n- [x] 完了\n- [X] **確認済み**\n- 通常の項目",
    );
    expect(block.kind).toBe("list");
    expect(block.lines.map(issueMarkdownTask)).toEqual([
      { checked: false, text: "未完了" },
      { checked: true, text: "完了" },
      { checked: true, text: "**確認済み**" },
      null,
    ]);
  });
  it("リンクや本文中のチェック記号をタスクリストと誤認しない", () => {
    expect(issueMarkdownTask("[x](https://example.com)")).toBeNull();
    expect(issueMarkdownTask("本文中の [ ] 記号")).toBeNull();
    expect(issueMarkdownTask("[ ]直後に空白がない記号")).toBeNull();
  });
});

describe("インラインMarkdown", () => {
  it("URLに括弧を含むリンク、太字、インラインコードを表示する", () => {
    expect(
      markdownInline(
        "[参考ページ](https://example.com/guide_(2026)?a=1&b=2) **重要** `項目`",
      ),
    ).toEqual([
      {
        kind: "link",
        text: "参考ページ",
        href: "https://example.com/guide_(2026)?a=1&b=2",
      },
      { kind: "text", text: " " },
      { kind: "strong", text: "重要" },
      { kind: "text", text: " " },
      { kind: "code", text: "項目" },
    ]);
  });

  it("基準URLがない画面では絶対HTTP URLだけをリンクにする", () => {
    const relative = "[相対パス](/guide)";
    const mail = "[メール](mailto:help@example.com)";
    expect(markdownInline(relative)).toEqual([
      { kind: "text", text: relative },
    ]);
    expect(markdownInline(mail)).toEqual([{ kind: "text", text: mail }]);
    expect(
      issueMarkdownInline(relative, "https://github.com/org/repo/issues/1"),
    ).toEqual([
      { kind: "link", text: "相対パス", href: "https://github.com/guide" },
    ]);
  });
});
