import { HttpError } from "grammy";
import { expect, it } from "vitest";
import { safeError } from "../../scripts/safe-error.ts";

it("erro de rede não mostra o token, mas diz o que falhou", () => {
  const cause = new Error(
    "request to https://api.telegram.org/bot123:abc-DEF_1/getUpdates failed, reason: read ETIMEDOUT",
  );
  const text = safeError(new HttpError("Network request for 'getUpdates' failed!", cause));
  expect(text).not.toContain("abc-DEF_1");
  expect(text).toContain("getUpdates");
  expect(text).toContain("ETIMEDOUT");
});
