/** Só o dono, e só em conversa privada. */
export function isOwner(from: number | undefined, chatType: string | undefined, allowed: string): boolean {
  return chatType === "private" && from !== undefined && String(from) === allowed;
}
