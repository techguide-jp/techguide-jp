import { env } from "$lib/server/env";
const origin = "https://blog.valuegate.tech";
const fallback = {
  title: "AI時代ほど、レビュー観点を持つ人が強くなる理由",
  url: origin + "/articles/ai-review-checkpoints-role-value",
};
const entities: Record<string, string> = {
  amp: "&",
  gt: ">",
  lt: "<",
  quot: '"',
  apos: "'",
  "#39": "'",
};
export function readArticles(xml: string) {
  const articles: { title: string; url: string }[] = [];
  for (const [, item] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const url = item.match(/<link>([^<]+)<\/link>/)?.[1].trim();
    const title = item
      .match(/<title>([\s\S]*?)<\/title>/)?.[1]
      .trim()
      .replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, "$1")
      .replace(/&(amp|gt|lt|quot|apos|#39);/g, (_, key) => entities[key]);
    if (
      title &&
      title.length < 200 &&
      url &&
      /^https:\/\/blog\.valuegate\.tech\/articles\/[a-zA-Z0-9_-]+\/?$/.test(
        url,
      ) &&
      !articles.some((a) => a.url === url)
    )
      articles.push({ title, url });
  }
  // 相談や営業の記事も含むため、開発・AIに関する記事を新着順で優先する。
  const relevant = articles.filter((a) =>
    /AI|開発|プログラミング|レビュー|エンジニア|実装|コード|自動化|テスト|システム|アプリ|設計|GitHub|Claude|ChatGPT/i.test(
      a.title,
    ),
  );
  return (relevant.length ? relevant : articles).slice(0, 5);
}
let cached = [fallback],
  until = 0;
export async function loadArticles() {
  if (env.e2eTestMode || until > Date.now()) return cached;
  try {
    const res = await fetch(origin + "/rss.xml", {
      redirect: "error",
      signal: AbortSignal.timeout(2200),
    });
    if (!res.ok) throw new Error();
    const articles = readArticles(await res.text());
    if (!articles.length) throw new Error();
    cached = articles;
    until = Date.now() + 900000;
  } catch {
    until = Date.now() + 60000;
  }
  return cached;
}
