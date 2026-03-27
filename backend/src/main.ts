import Fastify from "fastify";
import cors from "@fastify/cors";
import { registerApiRoutes } from "./api/routes";
import { env } from "./config/env";

const app = Fastify({ logger: true });

app.register(cors, {
  origin: true,
});

registerApiRoutes(app);

const port = env.port;

app
  .listen({ host: "0.0.0.0", port })
  .then(() => {
    app.log.info(`backend listening on ${port}`);
  })
  .catch((err) => {
    app.log.error(err);
    process.exit(1);
  });
