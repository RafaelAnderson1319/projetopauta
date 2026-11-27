import worker from "../dist/server/index.js";
import { vercelEnv } from "../vercel-adapter.mjs";

export const maxDuration = 300;

export default {
  async fetch(request) {
    try {
      return await worker.fetch(request, vercelEnv());
    } catch (error) {
      console.error("vercel_runtime", error);
      return Response.json(
        { error: "O serviço ainda não foi configurado na Vercel." },
        { status: 503 },
      );
    }
  },
};
