import { expect, it } from "vitest";
import { parseKm, parseMoney, parseVolume } from "../../src/domain/parse.ts";

it("lê km com ponto de milhar e recusa fração", () => {
  expect(parseKm("98.500")).toBe(98500);
  expect(parseKm("98500")).toBe(98500);
  expect(parseKm("98500,5")).toBeNull();
  expect(parseKm("98.5")).toBeNull();
});

it("lê litros com vírgula ou ponto", () => {
  expect(parseVolume("45,2")).toBe(45200);
  expect(parseVolume("45.2")).toBe(45200);
  expect(parseVolume("45")).toBe(45000);
  expect(parseVolume("0")).toBeNull();
});

it("lê dinheiro no formato brasileiro", () => {
  expect(parseMoney("R$ 1.289,90")).toBe(128990);
  expect(parseMoney("289.90")).toBe(28990);
  expect(parseMoney("289")).toBe(28900);
  expect(parseMoney("1.850")).toBe(185000);
  expect(parseMoney("-10")).toBeNull();
  expect(parseMoney("abc")).toBeNull();
});
