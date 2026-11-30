import { error, redirect } from "@sveltejs/kit";
import {
  isPublishedWorkerSurveyMonth,
  workerPreferencesAnchor,
} from "$lib/workerPreferences";
import { requireUser } from "$lib/server/auth/guards";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = (event) => {
  const user = requireUser(event);
  const month = event.params.month;
  if (month && !isPublishedWorkerSurveyMonth(month)) {
    error(404, "この月のアンケートは公開されていません。");
  }
  const query = month ? `?surveyMonth=${month}` : "";
  redirect(
    303,
    `/workers/${encodeURIComponent(user.login)}${query}#${workerPreferencesAnchor}`,
  );
};
