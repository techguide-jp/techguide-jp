import { requireAdmin } from "$lib/server/auth/guards";
import { listCampaigns, listTasks } from "$lib/server/reviews/repository";
import { listThreads, threadAction } from "$lib/server/reviews/home";
export const load = async (event) => {
  requireAdmin(event);
  event.setHeaders({ "cache-control": "private, no-store" });
  const [campaigns, tasks, entries] = await Promise.all([
    listCampaigns(true),
    listTasks({}),
    listThreads(),
  ]);
  return { campaigns, tasks, entries };
};
export const actions = { default: (event) => threadAction(event, true) };
