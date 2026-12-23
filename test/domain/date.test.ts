import { expect, it } from "vitest";
import { addMonths, daysBetween, formatDate, parseDate, todayInSaoPaulo } from "../../src/domain/date.ts";

it("usa a data de São Paulo, não a de UTC", () => {
  expect(todayInSaoPaulo(new Date("2027-01-01T01:30:00Z"))).toBe("2026-12-31");
});

it("completa o ano conforme o sentido pedido", () => {
  expect(parseDate("30/12", "2027-01-02", "past")).toBe("2026-12-30");
  expect(parseDate("15/01", "2026-12-23", "future")).toBe("2027-01-15");
  expect(parseDate("hoje", "2026-12-23", "past")).toBe("2026-12-23");
  expect(parseDate("Ontem", "2027-01-01", "past")).toBe("2026-12-31");
  expect(parseDate("15/01/2027", "2026-12-23", "past")).toBe("2027-01-15");
});

it("recusa datas que não existem", () => {
  expect(parseDate("31/02", "2026-12-23", "past")).toBeNull();
  expect(parseDate("abc", "2026-12-23", "past")).toBeNull();
});

it("soma meses sem estourar o fim do mês", () => {
  expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
  expect(addMonths("2026-11-15", 3)).toBe("2027-02-15");
});

it("conta dias e formata", () => {
  expect(daysBetween("2026-12-23", "2027-01-02")).toBe(10);
  expect(daysBetween("2027-01-02", "2026-12-23")).toBe(-10);
  expect(formatDate("2026-12-23")).toBe("23/12/2026");
});
