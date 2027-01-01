import { loadCampaign, manageCampaign } from "$lib/server/reviews/campaigns";
export const load = (event) => loadCampaign(event, true);
export const actions = { default: manageCampaign };
