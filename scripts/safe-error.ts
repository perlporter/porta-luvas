/** Descrição de um erro sem o token: a URL da API do Telegram o carrega. */
export function safeError(error: unknown): string {
  if (!(error instanceof Error)) return "erro desconhecido";
  const cause = (error as { error?: unknown }).error;
  const text = `${error.name}: ${error.message}${cause instanceof Error ? ` (${cause.message})` : ""}`;
  return text.replace(/bot\d+:[\w-]+/g, "bot<token>");
}
