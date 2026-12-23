import { exports } from "cloudflare:workers";
import { expect, it } from "vitest";

it("responde o health check", async () => {
  const res = await exports.default.fetch("https://x/health");
  expect(res.status).toBe(200);
  expect(await res.text()).toBe("ok");
});
