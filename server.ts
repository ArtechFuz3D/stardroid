import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { handleCloudsRequest } from "./server/cloudsApi.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === "production";

async function startServer() {
  const app = express();
  app.disable("x-powered-by");

  // Exact migrated endpoint from api/ (handles all methods on /v1/clouds, no request logging).
  app.all("/v1/clouds", handleCloudsRequest);
  app.all(/^\/v1\/.*$/, (req, res) => {
    res.status(404).set("Cache-Control", "no-store").json({ error: "Not found" });
  });

  // Serve real NASA/ESA/Hubble/IAU imagery from the imported stardroid-v1 assets.
  const celestialImagesDir = path.resolve(
    __dirname,
    "stardroid-v1/app/src/main/assets/celestial_images",
  );
  app.use("/celestial_images", express.static(celestialImagesDir, { maxAge: "7d" }));

  if (isProd) {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get(/^\/(?!v1\/|celestial_images\/).*$/, (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Meridian Atlas server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
