export const COMMANDS: { command: string; description: string }[] = [
  { command: "abast", description: "Registrar abastecimento" },
  { command: "km", description: "Informar o km atual" },
  { command: "consumo", description: "Ver consumo e custo por km" },
  { command: "servico", description: "Registrar visita à oficina" },
  { command: "planos", description: "Ver e ajustar os planos de manutenção" },
  { command: "vencimento", description: "Cadastrar um vencimento" },
  { command: "vencimentos", description: "Ver vencimentos em aberto" },
  { command: "ultimos", description: "Editar ou apagar lançamentos" },
  { command: "exportar", description: "Receber os dados em CSV" },
  { command: "cancelar", description: "Cancelar o que está em andamento" },
];

export const HELP = `Comandos:\n${COMMANDS.map((c) => `/${c.command} — ${c.description}`).join("\n")}`;
