import { type Api, InputFile } from "grammy";
import { exportData } from "../db/repo.ts";
import { toCsv } from "../domain/csv.ts";
import { formatDate } from "../domain/date.ts";
import type { Env } from "../env.ts";

const date = (d: string | null) => (d ? formatDate(d) : null);
const reais = (cents: number | null) => (cents === null ? null : cents / 100);

export async function sendExport(api: Api, env: Env, chatId: number | string) {
  const data = await exportData(env.DB);
  const files: [string, string][] = [
    [
      "abastecimentos.csv",
      toCsv(
        ["data", "km", "litros", "valor", "tanque_cheio", "combustivel", "posto"],
        data.fuelings.map((f) => [
          date(f.date),
          f.km,
          f.volumeMl / 1000,
          reais(f.totalCents),
          f.fullTank ? "sim" : "não",
          f.fuelType === "regular" ? "comum" : "aditivada",
          f.station,
        ]),
      ),
    ],
    [
      "servicos.csv",
      toCsv(
        ["data", "km", "oficina", "valor_visita", "item", "valor_item"],
        data.services.map((v) => [
          date(v.date),
          v.km,
          v.shop,
          reais(v.totalCents),
          v.description,
          reais(v.costCents),
        ]),
      ),
    ],
    [
      "km.csv",
      toCsv(
        ["data", "km"],
        data.readings.map((r) => [date(r.date), r.km]),
      ),
    ],
    [
      "planos.csv",
      toCsv(
        ["plano", "intervalo_km", "intervalo_meses", "ultima_data", "ultimo_km"],
        data.plans.map((p) => [p.name, p.intervalKm, p.intervalMonths, date(p.lastDate), p.lastKm]),
      ),
    ],
    [
      "vencimentos.csv",
      toCsv(
        ["nome", "vencimento", "valor", "pago_em"],
        data.dues.map((d) => [d.label, date(d.dueDate), reais(d.amountCents), date(d.paidAt)]),
      ),
    ],
  ];
  for (const [name, content] of files) {
    await api.sendDocument(chatId, new InputFile(new TextEncoder().encode(content), name));
  }
}
