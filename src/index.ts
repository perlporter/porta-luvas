import { createApp } from "./app.ts";
import type { Env } from "./env.ts";
import { runDaily } from "./jobs/daily.ts";

const app = createApp();

export default {
  fetch: app.fetch,
  async scheduled(controller, env) {
    await runDaily(env, new Date(controller.scheduledTime));
  },
} satisfies ExportedHandler<Env>;
