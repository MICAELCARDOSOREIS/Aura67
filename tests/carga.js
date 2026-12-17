import http from "k6/http";
import { check, sleep } from "k6";
export const options = {
  vus: 5,
  duration: "20s",
  thresholds: { checks: ["rate>0.99"], http_req_duration: ["p(95)<800"] },
};
export default function () {
  const r = http.get("http://127.0.0.1:4173/");
  check(r, {
    "página disponível": (res) =>
      res.status === 200 && res.body.includes("aura1000"),
  });
  sleep(1);
}
