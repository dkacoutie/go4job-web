import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { build, type Plugin } from "vite";
import { trialHeaders } from "./src/cloudflare/trial";

// Construction pour Cloudflare Pages (25/12/2026). Ne fait rien ailleurs :
// Cloudflare pose CF_PAGES=1 pendant sa construction, Netlify non.
//
// Remplace les fichiers _headers et _redirects de Netlify (dossier public/) par
// leur equivalent Cloudflare, et ajoute le petit programme de
// src/cloudflare/worker.ts quand le site en a un.

const ON_CLOUDFLARE = process.env.CF_PAGES === "1";

function headersFile(supabaseUrl: string): string {
  const trial = Object.entries(trialHeaders(supabaseUrl))
    .map(([name, value]) => `  ${name}: ${value}`)
    .join("\n");
  return `/assets/*
  Cache-Control: public, max-age=31536000, immutable

/sw.js
  Cache-Control: no-cache

/manifest.webmanifest
  Content-Type: application/manifest+json; charset=utf-8

https://:project.pages.dev/*
${trial}

https://:version.:project.pages.dev/*
${trial}
`;
}

/** staticJobPaths : adresses sous /offres/ servies par un fichier, sans programme. */
export function cloudflarePages(staticJobPaths: string[] = []): Plugin {
  let root = "";
  let outDir = "dist";
  return {
    name: "cloudflare-pages",
    apply: () => ON_CLOUDFLARE,
    configResolved(config) {
      root = config.root;
      outDir = join(config.root, config.build.outDir);
    },
    async closeBundle() {
      const supabaseUrl = (process.env.VITE_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
      const anonKey = (process.env.VITE_SUPABASE_ANON_KEY ?? "").trim();
      if (!supabaseUrl || !anonKey) throw new Error("Cloudflare : VITE_SUPABASE_URL ou VITE_SUPABASE_ANON_KEY manque");

      writeFileSync(join(outDir, "_headers"), headersFile(supabaseUrl));
      writeFileSync(join(outDir, "_redirects"), "/landing / 301\n");

      const worker = join(root, "src/cloudflare/worker.ts");
      if (!existsSync(worker)) return;
      writeFileSync(
        join(outDir, "_routes.json"),
        JSON.stringify({
          version: 1,
          include: ["/offres/*", "/sitemap.xml", "/sitemap-pages.xml", "/sitemap-offres.xml"],
          exclude: staticJobPaths,
        }),
      );
      await build({
        configFile: false,
        root,
        logLevel: "warn",
        define: {
          __SUPABASE_URL__: JSON.stringify(supabaseUrl),
          __SUPABASE_ANON_KEY__: JSON.stringify(anonKey),
          "process.env.NODE_ENV": '"production"',
        },
        build: {
          outDir,
          emptyOutDir: false,
          copyPublicDir: false,
          target: "es2022",
          lib: { entry: worker, formats: ["es"], fileName: () => "_worker.js" },
        },
      });
      console.log("cloudflare : _headers, _redirects, _routes.json et _worker.js");
    },
  };
}
