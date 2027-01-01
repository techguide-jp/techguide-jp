<script lang="ts">
  import { page } from "$app/state";
  import { monthlyLetterHistoryHref } from "$lib/monthlyLetter";
</script>

<section class="panel space-y-4">
  <h1 class="text-2xl">過去の送信分</h1>
  <p>
    {page.status === 404
      ? "指定した送信履歴が見つかりません。"
      : "送信履歴を読み込めませんでした。もう一度お試しください。"}
  </p>
  <a href={monthlyLetterHistoryHref} class="button secondary">送信履歴に戻る</a>
</section>
