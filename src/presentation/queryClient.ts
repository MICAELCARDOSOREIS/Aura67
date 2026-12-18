import { QueryClient } from "@tanstack/react-query";
export function createCache(local: boolean) {
  const networkMode = local ? "always" : "online";
  return new QueryClient({
    defaultOptions: { queries: { networkMode }, mutations: { networkMode } },
  });
}
