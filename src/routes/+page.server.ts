import { loadHome, threadAction } from "$lib/server/reviews/home";
export const load = loadHome;
export const actions = { default: (event) => threadAction(event, false) };
