import { env } from "cloudflare:workers";
import { expect, it } from "vitest";

it("cria o veículo e os planos iniciais sem baseline", async () => {
  const vehicles = await env.DB.prepare("SELECT id, name FROM vehicles").all();
  expect(vehicles.results).toEqual([{ id: "default", name: "C4 Picasso" }]);
  const plans = await env.DB.prepare(
    "SELECT COUNT(*) AS total, COUNT(baseline_date) AS dated FROM maintenance_plans",
  ).first();
  expect(plans).toEqual({ total: 13, dated: 0 });
});
