import { createHash } from "node:crypto";
import { cp, copyFile, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { projects } from "./catalog.js";
import { escapeHTML, resolveView } from "./model.js";
import { renderPage } from "./render.js";

const source = fileURLToPath(new URL(".", import.meta.url));
const baseStyle = "styles.7d3ea2f9b6c6.css";
const scripts = ["collection-controls.js", "material-ink.js", "collection.js"];

export async function buildCloudflare({ root, directory, baseUrl, validateProjects, writeAliases }) {
  validateProjects(projects);
  const parent = dirname(directory);
  await mkdir(parent, { recursive: true });
  const staging = await mkdtemp(join(parent, ".cloudflare-"));
  const output = join(staging, "site");
  let keepPrevious = false;
  try {
    await mkdir(join(output, "projects"), { recursive: true });
    const assets = join(output, "assets");
    await cp(join(source, "assets"), assets, { recursive: true });
    await copyFile(join(root, "favicon.svg"), join(assets, "favicon.svg"));
    const tablerNotice = await readFile(join(root, "assets", "tabler-license.txt"), "utf8");
    await writeFile(join(assets, "tabler-license.txt"), tablerNotice.replace(/\r?\n/g, "\r\n"));
    const css = await readFile(join(source, "collection.css"));
    const styleName = "collection." + createHash("sha256").update(css).digest("hex").slice(0, 12) + ".css";
    await writeFile(join(assets, styleName), css);
    await writeFile(join(assets, "collection.css"), css);
    await build({
      entryPoints: [join(source, "app.js")], bundle: true, platform: "browser",
      format: "iife", target: "es2022", minify: true, legalComments: "none",
      outfile: join(assets, "collection.js"),
    });
    const pages = ["index", "tools", "games", "about", "search", "404", "project",
      ...projects.map(project => "projects/" + project.id)].map(route => route + ".html");
    for (const route of pages) {
      const prefix = route.startsWith("projects/") ? "../" : "./";
      const view = resolveView(route, baseUrl, projects, "en");
      const page = renderPage(view, projects, baseUrl, { languageLinks: false });
      const content = page.html.replace(/(href|action)="\/(?!\/)([^"]*)"/g, (_, attribute, url) =>
        attribute + "=\"" + prefix + url + "\"");
      const html = `<!doctype html>
<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHTML(page.title)}</title>
<link rel="icon" href="${prefix}assets/favicon.svg"><link rel="stylesheet" href="${prefix}assets/${baseStyle}"><link rel="stylesheet" href="${prefix}assets/material.css"><link rel="stylesheet" href="${prefix}assets/${styleName}">
<script defer src="${prefix}assets/collection-controls.js"></script><script defer src="${prefix}assets/material-ink.js"></script><script defer src="${prefix}assets/collection.js"></script>
</head><body data-fv-material data-page="${view.page}" data-project="${escapeHTML(view.id || "")}"><div id="app">${content}</div></body></html>
`;
      await writeFile(join(output, route), html);
    }
    const aliases = await writeAliases("cloudflare", projects, output);
    await writeFile(join(output, ".nojekyll"), "");
    await writeFile(join(output, "build-manifest.json"), JSON.stringify({
      platform: "cloudflare", baseUrl, scripts, styles: [baseStyle, "material.css", styleName],
      pages: [...pages, ...aliases], projects: projects.map(({ id, url }) => ({ id, url })),
    }, null, 2));
    const previous = join(staging, "previous");
    try {
      await rename(directory, previous);
      keepPrevious = true;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    try {
      await rename(output, directory);
    } catch (error) {
      if (keepPrevious) {
        await rename(previous, directory);
        keepPrevious = false;
      }
      throw error;
    }
    keepPrevious = false;
    console.log("cloudflare: " + pages.length + " pages, " + projects.length + " projects");
  } finally {
    if (!keepPrevious) await rm(staging, { recursive: true, force: true });
  }
}
