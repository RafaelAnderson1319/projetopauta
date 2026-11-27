import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
const files = [
    "index.html",
    "app.js",
    "insights.js",
    "publish.js",
    "cleanup.js",
    "confirm.js",
    "confirm.css",
    "style.css",
    ...(await readdir("dist/assets")).map((n) => "assets/" + n),
  ],
  assets = {};
for (const f of files) {
  let content = await readFile("dist/" + f);
  if (f === "index.html")
    content = Buffer.from(
      content
        .toString()
        .replace(
          "</body>",
          '<script src="publish.js"></script><script src="cleanup.js"></script></body>',
        ),
    );
  assets["/" + f] = [
    content.toString("base64"),
    f.endsWith(".ttf")
      ? "font/ttf"
      : f.endsWith(".svg")
        ? "image/svg+xml"
        : f.endsWith(".png")
          ? "image/png"
          : f.endsWith(".txt")
            ? "text/plain"
            : f.endsWith(".jpg")
              ? "image/jpeg"
              : f.endsWith(".css")
                ? "text/css"
                : f.endsWith(".js")
                  ? "text/javascript"
                  : "text/html; charset=utf-8",
  ];
}
await mkdir("dist/server", { recursive: true });
const modules = await Promise.all(
  ["instagram.mjs", "api.mjs", "public-pages.mjs", "router.mjs"].map(
    async (f) => (await readFile(f, "utf8")).replace(/^import .*?;$/gm, ""),
  ),
);
await writeFile(
  "dist/server/index.js",
  modules.join("\n").replace(
    '<meta name="viewport" content="width=device-width, initial-scale=1"><title>',
    '<meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" type="image/png" href="/assets/favicon.png"><title>',
  ) +
    "\nconst assets=" +
    JSON.stringify(assets) +
    ';\nexport default {scheduled(event,env,ctx){ctx.waitUntil(scheduledIg(env))},async fetch(req,env){return route(req,env,p=>{let f=assets[p];return f?new Response(Uint8Array.from(atob(f[0]),c=>c.charCodeAt(0)),{headers:{"Content-Type":f[1],"Cache-Control":"private,no-store"}}):new Response(null,{status:404})})}};',
);
