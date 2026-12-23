# porta-luvas

Bot do Telegram para controlar abastecimentos, manutenções, lembretes e vencimentos do carro, rodando em Cloudflare Workers com D1.

| Comando | O que faz |
|---|---|
| `/abast` | registra um abastecimento (`/abast 98500 45,2 289,90`) |
| `/km` | informa o km atual |
| `/consumo` | km/l e custo por km entre tanques cheios |
| `/servico` | registra uma visita à oficina (`/servico 98500 450,00 Oficina; óleo, filtro de ar`) |
| `/planos` | intervalos de manutenção e última execução |
| `/vencimento` | cadastra IPVA, licenciamento, seguro, CNH ou outro |
| `/vencimentos` | lista os abertos, marca como pago ou apaga |
| `/ultimos` | edita ou apaga os últimos lançamentos |
| `/exportar` | envia os dados em CSV |
| `/cancelar` | cancela o que está em andamento |

Todo dia às 9h o bot reúne os avisos em uma mensagem; no começo do mês envia o backup em CSV.

Os intervalos de manutenção iniciais são uma proposta: confira com o manual e o seu mecânico.

## Documentação

- [Configuração e desenvolvimento](docs/setup.md)
- [Especificação](docs/specs/2026-12-23-porta-luvas-design.md)
