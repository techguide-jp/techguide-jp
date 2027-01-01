import { error } from "@sveltejs/kit";
import { requireAdmin } from "$lib/server/auth/guards";
import { loadMonthlyLetterHistory } from "$lib/server/notifications/monthlyLetterHistoryService";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async (event) => {
  requireAdmin(event);
  event.setHeaders({ "cache-control": "private, no-store" });
  const archive = await loadMonthlyLetterHistory(
    event.params.month,
    event.url.searchParams.get("delivery"),
  );
  if (!archive) error(404, "指定した送信履歴が見つかりません。");
  return archive;
};
