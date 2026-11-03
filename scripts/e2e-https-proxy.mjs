// End-to-end tests only. Serves the production build over HTTPS, the way Caddy does in
// production, so every browser keeps and sends the __Host- cookies with Secure. WebKit stores
// Secure cookies on http://localhost but never sends them back.
//
// Usage: node scripts/e2e-https-proxy.mjs <listen port> <app port>

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";

const [listenPort, appPort] = process.argv.slice(2).map(Number);
if (!listenPort || !appPort) {
  console.error("Usage: node scripts/e2e-https-proxy.mjs <listen port> <app port>");
  process.exit(1);
}

// A throwaway self-signed certificate, outside the repository (.gitignore).
const certDir = path.resolve(".e2e-cert");
const keyPath = path.join(certDir, "key.pem");
const certPath = path.join(certDir, "cert.pem");

if (!existsSync(keyPath) || !existsSync(certPath)) {
  mkdirSync(certDir, { recursive: true });
  try {
    execFileSync(
      "openssl",
      [
        "req",
        "-x509",
        "-newkey",
        "rsa:2048",
        "-nodes",
        "-days",
        "30",
        "-subj",
        "/CN=localhost",
        "-addext",
        "subjectAltName=DNS:localhost,IP:127.0.0.1",
        "-keyout",
        keyPath,
        "-out",
        certPath,
      ],
      { stdio: "ignore" },
    );
  } catch (error) {
    console.error("The e2e HTTPS proxy needs openssl on PATH (README, browser tests).");
    throw error;
  }
}

const server = https.createServer(
  { key: readFileSync(keyPath), cert: readFileSync(certPath) },
  (request, response) => {
    const forwardedFor = [request.headers["x-forwarded-for"], request.socket.remoteAddress]
      .filter(Boolean)
      .join(", ");

    const upstream = http.request(
      {
        host: "localhost",
        port: appPort,
        method: request.method,
        path: request.url,
        // Host stays as the browser sent it, so Server Actions see a matching Origin.
        headers: {
          ...request.headers,
          "x-forwarded-for": forwardedFor,
          "x-forwarded-proto": "https",
        },
      },
      (upstreamResponse) => {
        response.writeHead(upstreamResponse.statusCode ?? 502, upstreamResponse.headers);
        upstreamResponse.pipe(response);
      },
    );

    upstream.on("error", () => {
      if (!response.headersSent) {
        response.writeHead(502, { "content-type": "text/plain" });
      }
      response.end("e2e proxy: the app is not reachable");
    });
    request.pipe(upstream);
  },
);

server.listen(listenPort, () => {
  console.log(`e2e HTTPS proxy: https://localhost:${listenPort} -> http://localhost:${appPort}`);
});
