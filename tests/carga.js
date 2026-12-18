import http from "k6/http";
import { check, sleep } from "k6";
const base = __ENV.BASE_URL || "http://127.0.0.1:4173";
export const options = {
  stages: [
    { duration: "10s", target: 10 },
    { duration: "40s", target: 25 },
    { duration: "10s", target: 0 },
  ],
  thresholds: {
    checks: ["rate>0.99"],
    http_req_duration: ["p(95)<800", "p(99)<1500"],
  },
};
export default function () {
  const r = http.get(base + "/", { tags: { page: "home" } });
  check(r, {
    "página disponível": (res) =>
      res.status === 200 && res.body.includes("aura67"),
  });
  sleep(1);
}
