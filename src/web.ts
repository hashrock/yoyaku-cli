import { serve } from "@hono/node-server";
import { createContainer } from "./presentation/cli/container.js";
import { createRoutes } from "./presentation/web/routes.js";

const container = createContainer();
const app = createRoutes(container);

const port = Number(process.env.PORT) || 3000;

console.log(`Yoyaku Web UI を起動中... http://localhost:${port}`);

serve({
  fetch: app.fetch,
  port,
});
