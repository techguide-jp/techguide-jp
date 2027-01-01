<script lang="ts">
  import { page } from "$app/state";
  import { onMount } from "svelte";
  import type { PageProps } from "./$types";
  import { products, states, yen } from "$lib/reviews/model";
  import { formatMonthLabel } from "$lib/month";
  import Action from "$lib/reviews/Action.svelte";
  import Threads from "$lib/reviews/Threads.svelte";
  import Modal from "$lib/reviews/Modal.svelte";
  import Icon from "$lib/reviews/Icon.svelte";
  let { data }: PageProps = $props();
  let product = $state<(typeof products)[number]>();
  let topic = $state(""),
    subject = $state(""),
    category = $state(""),
    articleIndex = $state(0),
    sent = $state(false);
  const article = $derived(data.articles[articleIndex] ?? data.articles[0]);
  const unread = $derived(
    data.entries.filter((e) => e.unreadBy === "member").length,
  );
  const orders = $derived(
    data.tasks.filter(
      (t) =>
        !["completed", "declined", "passed"].includes(t.state) || t.questions,
    ),
  );
  const history = $derived(data.tasks.filter((t) => !orders.includes(t)));
  function ask(kind: string, about = "高橋さんに相談・提案") {
    category = kind;
    topic = about;
    subject = kind;
    product = undefined;
    sent = false;
  }
  onMount(() => {
    const t = data.tasks.find(
      (t) => t.id === page.url.searchParams.get("consult"),
    );
    if (t) ask("依頼についての質問", t.terms?.title ?? t.title);
  });
</script>

{#snippet react(target: string, label: string, icon: string, variant = "link")}
  {@const active = data.entries.some(
    (e) => e.topic === target && e.reaction === label,
  )}
  <Action
    intent="react"
    label={active ? label + " ✓" : label}
    {variant}
    {icon}
    fields={{ topic: target, reaction: label, remove: active ? "yes" : "no" }}
    pressed={active}
    quiet
  />
{/snippet}
{#snippet activity(t: PageProps["data"]["tasks"][number])}
  <a
    class="spread line"
    href={["applied", "passed"].includes(t.state)
      ? "/reviews/" + t.campaignId
      : "/reviews/tasks/" + t.id}
    >{t.terms?.title ?? t.title}<span class="tag"
      >{t.questions ? t.questions + "件の質問" : states[t.state]} →</span
    ></a
  >
{/snippet}
<div class="tg stack">
  <div class="spread">
    <h1>ホーム</h1>
    <div class="row">
      {#if unread}<a href="#threads">返信 {unread}件</a>{/if}<button
        class="btn"
        onclick={() => ask("相談したい")}
        ><Icon name="bubble" />高橋さんに相談・提案</button
      >
    </div>
  </div>
  {#if orders.length || history.length}
    <section class="box stack">
      <h2>応募・依頼の状況</h2>
      {#each orders as t (t.id)}{@render activity(t)}{/each}
      {#if history.length}<details>
          <summary>過去の応募・依頼 {history.length}件</summary
          >{#each history as t (t.id)}{@render activity(t)}{/each}
        </details>{/if}
    </section>
  {/if}
  <div class="cols">
    <div class="stack">
      <section class="box light hero">
        <div class="stack">
          <h2 class="row"><Icon name="flag" />今、一緒に取り組みたいこと</h2>
          <h3>使ってみた感想を、聞かせてください</h3>
          <p>
            どのプロダクトでも大歓迎です。<br
            />「ここで迷った」など、ひと言でもうれしいです。
          </p>
          <div class="row">
            {@render react(
              "使い心地レビュー",
              "興味がある",
              "heart",
              "alt",
            )}<button
              class="btn"
              onclick={() => ask("協力できること", "使い心地レビュー")}
              >協力できることを伝える</button
            ><button class="plain" onclick={() => ask("一度話したい")}
              >一度話したい</button
            >
          </div>
        </div>
        <img src="/home/tools.webp" alt="" width="275" height="194" />
      </section>
      <section class="box stack">
        <h2>プロダクトを試す <small>全{products.length}件</small></h2>
        <div class="products">
          {#each products as p (p.name)}
            <button onclick={() => (product = p)}
              ><span style:background={p.bg} style:color={p.color}
                ><Icon name={p.icon} /></span
              ><strong>{p.name}</strong><small>{p.label}</small></button
            >
          {/each}
        </div>
        <div class="row choice">
          {#each [["bubble", "感想・改善を伝える"], ["bug", "不具合を報告"], ["code", "開発に関わりたい"]] as pair (pair[0])}<button
              class="plain"
              onclick={() => ask(pair[1], products[0].name)}
              ><Icon name={pair[0]} />{pair[1]}</button
            >{/each}
        </div>
        <div class="spread line">
          <h2>開発ノウハウ・AI活用事例</h2>
          <a
            href="https://blog.valuegate.tech/"
            rel="noreferrer"
            target="_blank">ValueGate Blog ↗</a
          >
        </div>
        <div class="info">
          <span class="num"><Icon name="code" /></span>
          <div class="stack tight">
            <a
              class="article"
              href={article.url}
              rel="noreferrer"
              target="_blank">{article.title} ↗</a
            >
            <div class="row">
              {@render react(article.title, "参考になった", "like")}<button
                class="plain"
                onclick={() => ask("質問する", article.title)}
                ><Icon name="help" />質問する</button
              ><button
                class="plain"
                onclick={() => ask("もっと学びたい", article.title)}
                ><Icon name="learn" />もっと学びたい</button
              >
            </div>
            {#if data.articles.length > 1}<button
                class="plain"
                onclick={() =>
                  (articleIndex = (articleIndex + 1) % data.articles.length)}
                >次の記事 {articleIndex + 1} / {data.articles.length} →</button
              >{/if}
          </div>
        </div>
        <h2 class="line">現在募集中のお仕事</h2>
        {#each data.campaigns as c (c.id)}
          <div class="stack tight">
            <div class="spread">
              <h3>{c.terms.title}</h3>
              <a href={"/reviews/" + c.id}>条件を見る →</a>
            </div>
            <p class="sub">
              {c.terms.product} ・ {c.terms.time} ・ {yen(
                c.terms.reward,
              )}（税抜）
            </p>
            <div class="row">
              {@render react(c.terms.title, "気になる", "heart")}<button
                class="plain"
                onclick={() => ask("詳細を聞きたい", c.terms.title)}
                >詳細を聞きたい</button
              ><a href={"/reviews/" + c.id + "#apply"}>参画を希望する</a>
            </div>
          </div>
        {:else}<p class="sub">
            現在、新しい募集はありません。今後やってみたいことをアンケートで教えてください。
          </p>{/each}
      </section>
    </div>
    <aside class="stack">
      <section class="box stack">
        {#if data.letter}
          {@const name = formatMonthLabel(data.letter.month) + "のお手紙"}
          <h2>{name}</h2>
          <div class="letter">
            <div class="stack">
              <p>
                {data.letter.excerpt}{data.letter.excerpt.length === 66
                  ? "…"
                  : ""}
              </p>
              <a href={"/letters/" + data.letter.month}>お手紙を読む →</a>
            </div>
            <img src="/home/letter.webp" alt="" />
          </div>
          <div class="line row">
            {@render react(name, "いいね", "heart")}<button
              class="plain"
              onclick={() => ask("お手紙への返信", name)}
              ><Icon name="reply" />返信する</button
            >
          </div>
        {:else}<h2>お手紙</h2>
          <div class="letter">
            <p>お手紙が届くとここで読めます。</p>
            <img src="/home/letter.webp" alt="" />
          </div>
          <a href="/letters">お手紙一覧へ →</a>{/if}
      </section>
      <section class="box stack">
        <h2>今月の希望アンケート</h2>
        <p>今、どんなことに関わってみたいですか？</p>
        <a class="btn alt" href={"/work/preferences/" + data.month}
          >{data.answered ? "回答を確認する" : "希望を伝える"}</a
        >
      </section>
      <Threads entries={data.entries} />
    </aside>
  </div>
</div>
{#if product}
  {@const p = product}
  <Modal title={p.name} close={() => (product = undefined)}>
    <p>{p.description}</p>
    <a href={p.href} target="_blank" rel="noreferrer" class="btn"
      >プロダクトを試す ↗</a
    >
    {#each ["感想・改善を伝える", "不具合を報告", "開発に関わりたい"] as kind (kind)}<button
        class="btn alt"
        onclick={() => ask(kind, p.name)}>{kind}</button
      >{/each}
  </Modal>
{/if}
{#if topic}
  <Modal title={category} close={() => (topic = "")}>
    {#if sent}<p role="status">
        送りました。「あなたの相談・提案」で返信を確認できます。
      </p>
      <button class="btn" onclick={() => (topic = "")}>ホームに戻る</button>
    {:else}
      {#if products.some((p) => p.name === topic)}<label
          >プロダクト<select bind:value={topic}
            >{#each products as p (p.name)}<option>{p.name}</option
              >{/each}</select
          ></label
        >
      {:else if topic === "高橋さんに相談・提案"}<label
          >相談内容<select bind:value={subject}
            >{#each ["相談したい", "一度話したい", "商談に一緒に参加してほしい", "一緒に仕事をしたい", "スキルアップの相談", "改善を提案したい"] as s (s)}<option
                >{s}</option
              >{/each}</select
          ></label
        >
      {:else}<strong>{topic}</strong>{/if}
      <Action
        intent="ask"
        fields={{ topic, subject }}
        label="送る"
        pending="送信中…"
        done={() => (sent = true)}
        ><label
          >メッセージ<textarea
            required
            name="body"
            maxlength="3000"
            rows="5"
            placeholder="短いひと言でも大丈夫です。"></textarea></label
        ><small
          >ご本人と管理者だけが読めます。送信しても応募や契約は確定しません。</small
        ></Action
      >
    {/if}</Modal
  >
{/if}

<style>
  .hero,
  .letter {
    display: grid;
    grid-template-columns: 1fr 29%;
    align-items: center;
    gap: 8px;
  }
  .hero h2 {
    font-size: 1.14rem;
    color: var(--green);
  }
  .hero h3 {
    font-size: 1.53rem;
    font-weight: 850;
  }
  .hero img,
  .letter img {
    width: 100%;
    height: auto;
  }
  .products {
    display: grid;
    gap: 10px;
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .products button {
    display: grid;
    place-items: center;
    padding: 13px 3px;
    border-radius: 10px;
    border: 1px solid var(--line);
    line-height: 1.45;
  }
  .products button:hover {
    border-color: var(--green);
    background: #f3faf8;
  }
  .products span {
    padding: 9px;
    font-size: 1.25rem;
    border-radius: 11px;
    margin-bottom: 6px;
  }
  .tg .choice {
    justify-content: space-evenly;
  }
  .tg .article {
    font-size: 1.15rem;
    color: #102335;
    text-decoration: none;
  }
  .tg .article:hover {
    text-decoration: underline;
  }
  @media (max-width: 1080px) {
    .hero {
      grid-template-columns: 1fr;
      position: relative;
    }
    .hero img {
      display: none;
    }
  }
  @media (max-width: 620px) {
    .products {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .hero h3 {
      font-size: 1.26rem;
    }
    .hero img {
      display: block;
      grid-row: 1;
      width: 120px;
      justify-self: center;
    }
    .tg .choice {
      justify-content: flex-start;
      gap: 3px 12px;
    }
  }
  .letter img {
    aspect-ratio: 1;
    object-fit: cover;
    object-position: right center;
  }
  .letter {
    grid-template-columns: 1fr 36%;
  }
</style>
