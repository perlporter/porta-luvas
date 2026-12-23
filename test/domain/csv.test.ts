import { expect, it } from "vitest";
import { toCsv } from "../../src/domain/csv.ts";

it("usa BOM, ponto e vírgula e vírgula decimal", () => {
  expect(toCsv(["a", "b", "c"], [[1.5, "x", null]])).toBe("\uFEFFa;b;c\r\n1,5;x;\r\n");
});

it("escapa separador, aspas, quebra de linha e fórmulas", () => {
  const out = toCsv(["t"], [['a;"b"'], ["l1\nl2"], ["=SOMA(A1)"], ["+1"], ["-2"], ["@x"], [-3]]);
  expect(out.split("\r\n").slice(1, -1)).toEqual([
    '"a;""b"""',
    '"l1\nl2"',
    "'=SOMA(A1)",
    "'+1",
    "'-2",
    "'@x",
    "-3",
  ]);
});
