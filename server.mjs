// Servidor estático mínimo para o SPA (os tiles precisam ser servidos por HTTP).
import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";

const ROOT = path.join(import.meta.dirname, "public");
const PORT = Number(process.env.PORT ?? 8123);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  let file = path.join(ROOT, decodeURIComponent(url.pathname));
  if (!file.startsWith(ROOT)) return res.writeHead(403).end("forbidden");

  try {
    if ((await stat(file)).isDirectory()) file = path.join(file, "index.html");
  } catch (err) {
    console.warn("404", url.pathname, err.message);
    return res.writeHead(404).end("not found");
  }

  const ext = path.extname(file);
  res.writeHead(200, {
    "content-type": TYPES[ext] ?? "application/octet-stream",
    "cache-control": ext === ".webp" ? "public, max-age=604800" : "no-cache",
  });
  createReadStream(file).pipe(res);
}).listen(PORT, () => console.log(`Johto Map → http://localhost:${PORT}`));
