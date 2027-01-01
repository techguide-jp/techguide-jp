import { loadTask, actOnTask } from "$lib/server/reviews/tasks";
export const load = (event) => loadTask(event, false);
export const actions = { default: (event) => actOnTask(event, false) };
