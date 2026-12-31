import { error } from "@sveltejs/kit";
import { requireUser } from "$lib/server/auth/guards";
import { loadLetterArchive } from "$lib/server/notifications/letterArchiveService";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async (event) => {
  const user = requireUser(event);
  event.setHeaders({ "cache-control": "private, no-store" });
  const archive = await loadLetterArchive(user.login, event.params.month);
  if (!archive) error(404, "この月のお手紙は公開されていません。");
  return archive;
};
