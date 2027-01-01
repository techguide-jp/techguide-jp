import { loadTask, actOnTask } from "$lib/server/reviews/tasks";
export const load = (event) => loadTask(event, true);
export const actions = { default: (event) => actOnTask(event, true) };
