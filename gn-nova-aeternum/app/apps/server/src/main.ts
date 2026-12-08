import { loadConfig } from "./config";
import { createPool, migrate } from "./db/db";
import { buildServer } from "./server";
import { startScheduler } from "./scheduler";

const config = loadConfig();
const pool = createPool(config.databaseUrl);
const applied = await migrate(pool);
if (applied.length) console.log(`Migrations appliquées : ${applied.join(", ")}`);
const { fastify, app } = await buildServer(config, pool, { logger: true });
const stopScheduler = startScheduler(pool, app.engine);
await fastify.listen({ port: config.port, host: config.host });

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    stopScheduler();
    await fastify.close();
    await pool.end();
    process.exit(0);
  });
}
