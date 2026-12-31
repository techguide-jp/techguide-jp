import { error, fail } from "@sveltejs/kit";
import type { Actions, PageServerLoad } from "./$types";
import { requireAdmin } from "$lib/server/auth/guards";
import { latestPublishedSurveyMonth } from "$lib/monthlyLetter";
import { isMonthString } from "$lib/month";
import {
  loadWorkerDirectory,
  saveCollaboration,
} from "$lib/server/workers/collaborationService";
export const load: PageServerLoad = async (event) => {
  requireAdmin(event);
  const latest = latestPublishedSurveyMonth();
  const month = event.url.searchParams.get("month") ?? latest;
  if (!isMonthString(month) || month > latest)
    error(400, "公開済みの配信月を指定してください。");
  return { ...(await loadWorkerDirectory(month)), latest };
};
export const actions = {
  save: async (event) => {
    const admin = requireAdmin(event);
    const result = await saveCollaboration(
      await event.request.formData(),
      admin.login,
    );
    if (result.error) return fail(400, { message: result.error });
    return { message: "相談記録を保存しました。" };
  },
} satisfies Actions;
