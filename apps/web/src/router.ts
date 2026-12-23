import { ref } from "vue";

const BASE = "/day39";

export type Route = { name: "landing" } | { name: "studio" } | { name: "episode"; id: string };

function parse(pathname: string): Route {
  const m = pathname.match(/^\/day39\/episode\/([\w-]+)\/?$/);
  if (m) return { name: "episode", id: m[1]! };
  return /^\/day39\/studio\/?$/.test(pathname) ? { name: "studio" } : { name: "landing" };
}

export const route = ref<Route>(parse(location.pathname));
addEventListener("popstate", () => (route.value = parse(location.pathname)));

export function go(path: string) {
  history.pushState(null, "", BASE + path);
  route.value = parse(location.pathname);
  scrollTo(0, 0);
}
