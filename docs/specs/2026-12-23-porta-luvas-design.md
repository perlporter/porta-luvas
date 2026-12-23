# porta-luvas: especificação

Data: 2026-12-23

## Objetivo

Controlar abastecimentos, manutenções, lembretes e vencimentos de um carro (Citroën C4 Picasso 2010/11) por uma conversa no Telegram, usando apenas os planos gratuitos da Cloudflare (Workers e D1).

## Usuários e veículos

- Um único usuário, em conversa privada com o bot. Mensagens de qualquer outro ID do Telegram são ignoradas.
- Cada registro guarda quem o lançou.
- O banco tem uma tabela de veículos desde o início. A versão 1 não oferece cadastro nem troca de veículo.

## Versão 1

### Lançamentos

Cada lançamento pode ser feito passo a passo, por botões, ou em uma linha (ex.: `/abast 98500 45,2 289,90`). Antes de salvar, o bot mostra um resumo com "Confirmar" e "Cancelar".

**Abastecimento**

| Campo | Regra |
|---|---|
| Data | Hoje por padrão, editável |
| Km | Alerta se for menor que o último informado |
| Litros e valor total | Obrigatórios |
| Completou o tanque? | Sempre perguntado |
| Combustível | Comum ou aditivada; repete o último |
| Posto | Opcional |

Na linha única, os campos ausentes usam o padrão, e o bot pergunta se o tanque foi completado.

**Visita à oficina:** data, km, oficina, valor total e um ou mais itens, com valor por item opcional. Cada item ligado a um plano de manutenção reinicia o lembrete dele.

**Correções:** editar ou apagar os últimos 5 lançamentos.

### Consumo

km/l só é calculado entre dois abastecimentos de tanque cheio: a distância entre eles dividida pela soma dos litros abastecidos depois do primeiro, até o segundo, incluindo os parciais. O custo por km usa o mesmo intervalo.

### Lembretes

- **Manutenção:** intervalo em km, em meses ou em ambos; vale o que vencer primeiro. O aviso começa 30 dias ou 1.000 km antes e se repete semanalmente até o item ser marcado como feito.
- **Lista inicial de intervalos:** será proposta na implementação e conferida pelo dono com o manual e o mecânico. Todos os itens são editáveis.
- **Vencimentos** (IPVA, licenciamento, seguro, CNH): data e valor informados pelo usuário. Avisos 30, 7 e 1 dia antes; depois do vencimento, semanalmente até ser marcado como pago.
- **Km desatualizado:** se passarem 30 dias sem um km informado, o bot pede a leitura atual.
- **Entrega:** no máximo uma mensagem por dia, às 9h de Brasília, reunindo os avisos pendentes.

### Exportação e backup

- `/exportar` envia os dados em CSV no próprio chat.
- No dia 1 de cada mês, o bot envia o mesmo arquivo automaticamente; se o envio falhar, tenta de novo até o dia 7.

## Arquitetura

- **Linguagem e bibliotecas:** TypeScript, grammY (bot), Hono (rotas), Drizzle (D1 e migrações), Vitest (testes).
- **Entrada:** webhook do Telegram em um Worker, validado pelo cabeçalho `X-Telegram-Bot-Api-Secret-Token` e pelo ID do usuário.
- **Agendamento:** Cron Trigger diário às 12:00 UTC (9h em Brasília).
- **Estado das conversas:** gravado no D1, porque o Worker não mantém memória entre requisições.
- **Valores:** dinheiro em centavos e volume em mililitros, sempre inteiros. Datas do usuário no fuso `America/Sao_Paulo`.
- **Organização:** regras de consumo e de lembretes em módulos puros, sem dependência de Telegram ou D1, para testar isoladamente e reaproveitar na Mini App.
- **Risco:** o plano gratuito limita o tempo de CPU por requisição. A base do projeto deve ser publicada e medida cedo.

## Ambientes

Local e produção, cada um com seu bot e seu banco.

## Segurança e privacidade

O repositório é público. Tokens e o ID do Telegram ficam em secrets (`.dev.vars` localmente, fora do git). Placa, Renavam, chassi, notas fiscais, exportações e dados reais nunca entram no repositório, nem em testes.

## Idioma

Bot, documentação e issues em português; código e nomes de tabelas em inglês.

## GitHub

Licença MIT, issues com templates, milestones, Projects, pull requests com CI (lint, tipos e testes), sem aprovação obrigatória, deploy automático ao entrar na `main`, Dependabot, secret scanning, proteção de branch e releases com changelog.

## Fora da versão 1

Mini App com histórico e gráficos, importação das notas antigas, despesas gerais, diário de sintomas, armazenamento de fotos e documentos, e leitura de texto livre ou de fotos por IA.
