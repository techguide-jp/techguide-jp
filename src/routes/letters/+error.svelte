<script lang="ts">
  import { page } from "$app/state";
</script>

<section class="panel space-y-4">
  <h1 class="text-2xl">お手紙</h1>
  <p>
    {page.status === 404
      ? "この月のお手紙は公開されていません。"
      : "お手紙を読み込めませんでした。しばらくしてからもう一度お試しください。"}
  </p>
  <a class="button secondary" href="/letters">お手紙一覧に戻る</a>
</section>
