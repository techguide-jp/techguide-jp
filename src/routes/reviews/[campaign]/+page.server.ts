import { loadCampaign, apply } from "$lib/server/reviews/campaigns";
export const load = (event) => loadCampaign(event, false);
export const actions = { default: apply };
