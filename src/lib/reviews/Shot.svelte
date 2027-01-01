<script lang="ts">
  import { prepareLetterImage } from "$lib/components/prepareLetterImage";
  let {
    image = $bindable(),
    busy = $bindable(),
  }: { image: string; busy: boolean } = $props();
  let failure = $state("");
  async function select(file?: Parameters<typeof prepareLetterImage>[0]) {
    if (!file) return;
    failure = "";
    busy = true;
    try {
      image = await prepareLetterImage(file);
    } catch (e) {
      failure =
        e instanceof Error && e.message
          ? e.message
          : "画像を読み込めませんでした。";
    } finally {
      busy = false;
    }
  }
</script>

{#if image}<img
    class="thumb"
    src={"data:image/jpeg;base64," + image}
    alt="添付する画面"
  /><button class="plain" onclick={() => (image = "")}>画像を外す</button>
{:else}<details>
    <summary>スクリーンショットを添付（任意）</summary><label
      >個人情報を隠してから添付してください<input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={busy}
        onchange={(e) => select(e.currentTarget.files?.[0])}
      /></label
    ><small
      >JPEG・PNG・WebP、1枚10MBまで。圧縮後に全体で約1.1MB、8枚までです。</small
    >
  </details>{/if}
{#if busy}<small role="status">画像を準備中…</small>{/if}{#if failure}<p
    role="alert"
    class="bad"
  >
    {failure}
  </p>{/if}
