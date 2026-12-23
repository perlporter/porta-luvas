import { expect, it } from "vitest";
import { run } from "./run.ts";

const expected = {
  type: "saveFueling",
  data: {
    km: 98500,
    volumeMl: 45200,
    totalCents: 28990,
    fullTank: true,
    date: "2026-12-23",
    fuelType: "additive",
    station: null,
  },
};

it("fluxo passo a passo gera o abastecimento", () => {
  const r = run(["/abast", "98.500", "45,2", "289,90", "[full:yes]", "[confirm]"]);
  expect(r.effects).toEqual([expected]);
  expect(r.session).toBeNull();
});

it("linha única só pergunta o tanque", () => {
  expect(run(["/abast 98500 45,2 R$ 289,90", "[full:yes]", "[confirm]"]).effects).toEqual([expected]);
});

it("alerta km menor que o último e ainda permite confirmar", () => {
  const steps = ["/abast 97000 45,2 289,90", "[full:yes]"];
  expect(run(steps).text).toContain("menor que o último");
  expect(run([...steps, "[confirm]"]).effects).toHaveLength(1);
});

it("valor inválido repete a pergunta sem avançar", () => {
  const r = run(["/abast", "98500", "muito", "45,2", "289,90", "[full:no]", "[confirm]"]);
  expect(r.effects).toHaveLength(1);
});

it("permite mudar data, combustível e posto no resumo", () => {
  const r = run([
    "/abast 98500 45,2 289,90",
    "[full:yes]",
    "[date]",
    "ontem",
    "[fuel]",
    "[station]",
    "Posto Teste",
    "[confirm]",
  ]);
  expect(r.effects).toEqual([
    {
      type: "saveFueling",
      data: { ...expected.data, date: "2026-12-22", fuelType: "regular", station: "Posto Teste" },
    },
  ]);
});

it("confirmar sem sessão não grava nada", () => {
  const r = run(["[confirm]"]);
  expect(r.text).toBe("Nada para confirmar.");
  expect(r.effects).toEqual([]);
});

it("cancelar descarta", () => {
  const r = run(["/abast 98500 45,2 289,90", "[full:yes]", "[cancel]"]);
  expect(r.session).toBeNull();
  expect(r.effects).toEqual([]);
});

it("/km pede confirmação antes de gravar", () => {
  expect(run(["/km 98600"]).effects).toEqual([]);
  expect(run(["/km 98600", "[confirm]"]).effects).toEqual([
    { type: "saveOdometer", data: { km: 98600, date: "2026-12-23" } },
  ]);
});

it("/consumo avisa quando faltam tanques cheios e calcula quando há", () => {
  expect(run(["/consumo"]).text).toContain("dois tanques cheios");
  const fuelings = [
    { id: "a", km: 1000, volumeMl: 40000, totalCents: 24000, fullTank: true },
    { id: "b", km: 1500, volumeMl: 50000, totalCents: 30000, fullTank: true },
  ];
  const text = run(["/consumo"], { fuelings }).text;
  expect(text).toContain("10,0 km/l");
  expect(text).toContain("R$ 0,60/km");
});
