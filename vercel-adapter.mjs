import { neon } from "@neondatabase/serverless";
import { put, get } from "@vercel/blob";

function postgresSql(source) {
  let index = 0;
  return source
    .replace(/\b(expires|until_ts|lease|expiry|ts|created|updated)\s+INTEGER\b/g, "$1 BIGINT")
    .replace(/\?/g, () => `$${++index}`);
}

function statement(client, source, values = []) {
  const execute = async () => client.query(postgresSql(source), values);
  return {
    bind(...next) {
      return statement(client, source, next);
    },
    async run() {
      const result = await execute();
      return { meta: { changes: result.rowCount ?? result.length ?? 0 } };
    },
    async first() {
      const result = await execute();
      return result[0] ?? null;
    },
    async all() {
      const result = await execute();
      return { results: Array.from(result) };
    },
  };
}

export function vercelEnv() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL não configurada.");
  const client = neon(process.env.DATABASE_URL);
  return {
    ...process.env,
    DB: {
      prepare(source) {
        return statement(client, source);
      },
      async batch(statements) {
        return Promise.all(statements.map((item) => item.run()));
      },
    },
    FILES: {
      async put(pathname, data) {
        return put(pathname, data, {
          access: "private",
          addRandomSuffix: false,
          allowOverwrite: true,
        });
      },
      async get(pathname) {
        const result = await get(pathname, { access: "private" });
        return result ? { body: result.stream } : null;
      },
    },
  };
}
