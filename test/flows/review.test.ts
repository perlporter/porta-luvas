import { expect, it } from "vitest";
import { run } from "./run.ts";

const plans = [
  {
    id: "oil",
    name: "Óleo e filtro de óleo",
    intervalKm: 10000,
    intervalMonths: 12,
    lastDate: null,
    lastKm: null,
  },
];

it("valor de item ilegível é recusado, não descartado", () => {
  const line = run(["/servico 98500 450 Oficina; palheta=35 reais"], { plans });
  expect(line.session).toBeNull();
  expect(line.text).toContain("palheta");
  const guided = run(["/servico", "98500", "Oficina", "palheta=35 reais"], { plans });
  expect(guided.text).toContain("Não entendi o valor");
});

it("o resumo mostra quais itens reiniciam lembrete", () => {
  const text = run(["/servico 98500 450 Oficina; óleo, troca de óleo"], { plans }).text;
  expect(text).toContain("Óleo e filtro de óleo 🔔");
  expect(text).toContain("troca de óleo (sem plano)");
});
