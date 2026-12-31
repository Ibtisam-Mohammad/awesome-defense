import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HOST = "127.0.0.1";
const PORT = 4175;
const BASE_PATH = "/awesome-defense/";
const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "dist");
const CONTENT_TYPES = new Map([
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".jpg", "image/jpeg"],
  [".json", "application/json; charset=utf-8"],
  [".png", "image/png"],
  [".svg", "image/svg+xml"],
  [".webmanifest", "application/manifest+json; charset=utf-8"],
  [".woff2", "font/woff2"],
]);

function isInsideDist(filePath) {
  return filePath === DIST || filePath.startsWith(`${DIST}${path.sep}`);
}

export async function startDistServer() {
  const server = createServer(async (request, response) => {
    try {
      const requestUrl = new URL(request.url, `http://${HOST}:${PORT}`);
      const pathname = decodeURIComponent(requestUrl.pathname);
      if (!pathname.startsWith(BASE_PATH)) {
        response.writeHead(404).end();
        return;
      }
      const relativePath = pathname.slice(BASE_PATH.length) || "index.html";
      let filePath = path.resolve(DIST, relativePath);
      if (!isInsideDist(filePath)) {
        response.writeHead(403).end();
        return;
      }

      const fileStats = await stat(filePath).catch(() => null);
      if (!fileStats?.isFile()) {
        if (!request.headers.accept?.includes("text/html")) {
          response.writeHead(404).end();
          return;
        }
        filePath = path.join(DIST, "index.html");
      }

      const body = await readFile(filePath);
      response.writeHead(200, {
        "Cache-Control": "no-store",
        "Content-Type": CONTENT_TYPES.get(path.extname(filePath)) || "application/octet-stream",
      });
      response.end(body);
    } catch (error) {
      response.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      response.end(error instanceof Error ? error.message : "Server error");
    }
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(PORT, HOST, resolve);
  });
  return server;
}

export async function stopDistServer(server) {
  if (!server) return;
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
    server.closeAllConnections();
  });
}
