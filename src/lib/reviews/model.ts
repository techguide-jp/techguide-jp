export const products = [
  {
    name: "email-check",
    label: "アドレス確認",
    icon: "mailcheck",
    color: "#257168",
    bg: "#d6f4e9",
    description: "メールを送る前に、宛先の書式やドメイン設定を確認できます。",
    href: "https://email-check.techguide.jp/",
  },
  {
    name: "AudioScript",
    label: "AI文字起こし",
    icon: "wave",
    color: "#fff",
    bg: "#6489ed",
    description: "録音や動画から文字起こしを作り、気になる発言を探せます。",
    href: "https://audioscript.work/",
  },
  {
    name: "Koi-Tre",
    label: "AI会話練習",
    icon: "chatpair",
    color: "#be526f",
    bg: "#ffe2e8",
    description: "初対面の人とのやりとりを想定して、AIと会話の練習ができます。",
    href: "https://app.koi-tre.com/",
  },
  {
    name: "MacClipy",
    label: "コピー履歴",
    icon: "clip",
    color: "#6c5acd",
    bg: "#e6e3ff",
    description: "Macでコピーした文章を履歴から探し、繰り返し使えます。",
    href: "https://techguide.jp/macclipy/",
  },
  {
    name: "TicketCraft",
    label: "イベント運営",
    icon: "ticket",
    color: "#046f71",
    bg: "#cef2ef",
    description: "イベントの受付やチケットの販売をまとめて管理できます。",
    href: "https://ticketcraft.jp/",
  },
  {
    name: "MailMaga",
    label: "メルマガ配信",
    icon: "send",
    color: "#3658ba",
    bg: "#deebff",
    description: "メルマガを配信し、読者からの返信も同じ場所で確認できます。",
    href: "https://app.mailmaga.net/",
  },
  {
    name: "Artisan Core",
    label: "修理・工房管理",
    icon: "tool",
    color: "#9d591e",
    bg: "#ffe8bc",
    description: "工房でお預かりした品の修理状況や引き渡し日を管理できます。",
    href: "https://artisan-core-xi.vercel.app/",
  },
  {
    name: "TaskCheck",
    label: "依頼文チェック",
    icon: "list",
    color: "#367451",
    bg: "#dcf1d8",
    description:
      "お願いしたい仕事の内容を入力すると、説明の足りない点をAIが教えてくれます。",
    href: "https://taskcheck-puce.vercel.app/",
  },
];
export const devices = ["iPhone", "Android", "Mac", "Windows", "その他"];
export type Campaign = {
  product: string;
  title: string;
  goal: string;
  scenes: string[];
  slots: Record<string, number>;
  time: string;
  deadline: string;
  due: string;
  reward: number;
};
export type Application = {
  device: string;
  model: string;
  browser: string;
  available: string;
  note: string;
};
export type Impression = {
  rating: string;
  reason: string;
  expected: string;
  image: string;
};
export type Suggestion = {
  scene: string;
  text: string;
  reason: string;
  image: string;
};
export type Bug = Suggestion & { expected: string };
export type Report = {
  impressions: Impression[];
  suggestions: Suggestion[];
  good: string;
  bugs: Bug[];
};
export type Message = { admin: boolean; body: string; at: string };
export type Discussion = { status: string; messages: Message[] };
export type Order = {
  publicIssue?: boolean;
  repo: string;
  title: string;
  body: string;
  reward: number;
  due: string;
};
export const states = {
  applied: "応募済み",
  passed: "見送り",
  preparing: "依頼準備中",
  failed: "連携要確認",
  offered: "受諾待ち",
  declining: "辞退処理中",
  declined: "辞退",
  accepted: "受諾済み",
  starting: "計測開始中",
  submitting: "提出処理中",
  submitted: "確認待ち",
  approving: "確認処理中",
  completed: "確認済み",
} as const;
export type State = keyof typeof states;
export const decisions = ["未確認", "改善候補", "保留"];
export const ratings = ["スムーズ", "迷った", "進めない"];
export const numberLabel = (i: number) => String(i + 1).padStart(2, "0");
export const yen = (amount: number) => amount.toLocaleString("ja-JP") + "円";
export { todayJst } from "$lib/month";
export const displayDate = (day: string) =>
  day.replace(/^(\d+)-0?(\d+)-0?(\d+)$/, "$1年$2月$3日");
export const total = (c: Campaign) =>
  Object.values(c.slots).reduce((a, b) => a + (b || 0), 0);
export const completeText =
  "各場面の使い心地と、印象に残ったことをひとつ。使いやすかった点だけでも大丈夫です。提案や不具合の件数で報酬は変わりません。";
export const blankReport = (c: Campaign): Report => ({
  impressions: c.scenes.map(() => ({
    rating: "",
    reason: "",
    expected: "",
    image: "",
  })),
  suggestions: [],
  good: "",
  bugs: [],
});
export const waiting = (discussion?: Discussion) =>
  discussion?.messages.at(-1)?.admin === true;
export const productFor = (name: string) =>
  products.find((p) => p.name === name);
