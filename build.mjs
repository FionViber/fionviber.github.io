import {
  readFile,
  writeFile,
  mkdir,
  readdir,
  copyFile,
  rm,
} from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { resolveView, escapeHTML, renamedProjects } from "./src/model.js";
import { renderPage } from "./src/render.js";
import { buildCloudflare } from "./cloudflare/build.js";

const root = fileURLToPath(new URL(".", import.meta.url));
const { build, transform } = createRequire(import.meta.url)("esbuild");
const catalog = JSON.parse(
  await readFile(new URL("data/projects.json", import.meta.url)),
);
const platforms = JSON.parse(
  await readFile(new URL("data/platforms.json", import.meta.url)),
);
function validateProjects(projects) {
  const ids = new Set();
  for (const project of projects) {
    assert(
      /^[a-z0-9-]+$/.test(project.id) && !ids.has(project.id),
      "Invalid or duplicate project ID",
    );
    ids.add(project.id);
    for (const field of ["names", "descriptions", "tips"]) {
      assert(
        project[field]?.length === 3 &&
          project[field].every(
            (value) => typeof value === "string" && value.trim(),
          ),
        `${project.id}: incomplete ${field}`,
      );
    }
    assert(
      ["tool", "game"].includes(project.category),
      `${project.id}: invalid category`,
    );
    assert(
      new URL(project.url).protocol === "https:",
      `${project.id}: invalid launch URL`,
    );
  }
}
validateProjects(catalog);
const digest = (bytes) =>
  createHash("sha256").update(bytes).digest("hex").slice(0, 12);
const routes = [
  "index.html",
  "tools.html",
  "games.html",
  "about.html",
  "search.html",
  "404.html",
  "project.html",
  ...catalog.map((p) => "projects/" + p.id + ".html"),
];

for (const [platform, config] of Object.entries(platforms)) {
  if (platform === "cloudflare") {
    await buildCloudflare({ root, directory: root + "dist/cloudflare", baseUrl: config.baseUrl, validateProjects, writeAliases });
    continue;
  }
  const projects = catalog.map((p) => ({
    ...p,
    url: config.launchUrls?.[p.id] || p.url,
  }));
  const directory = root + "dist/" + platform;
  await mkdir(directory + "/assets", { recursive: true });
  await mkdir(directory + "/projects", { recursive: true });
  const bundle = await build({
    entryPoints: [root + "src/app.js"],
    bundle: true,
    write: false,
    minify: true,
    format: "esm",
    target: "es2022",
    legalComments: "none",
    plugins: [
      {
        name: "catalog-data",
        setup(b) {
          b.onResolve({ filter: /^@catalog$/ }, () => ({
            path: "catalog",
            namespace: "data",
          }));
          b.onLoad({ filter: /.*/, namespace: "data" }, () => ({
            contents: "export const projects=" + JSON.stringify(projects),
            loader: "js",
          }));
        },
      },
    ],
  });
  const code = bundle.outputFiles[0].contents,
    css = (
      await transform(await readFile(root + "styles.css", "utf8"), {
        loader: "css",
        minify: true,
        target: "es2022",
      })
    ).code;
  const scriptName = "app." + digest(code) + ".js",
    styleName = "styles." + digest(css) + ".css";
  for (const file of await readdir(directory + "/assets"))
    if (/^(app|styles)\.[a-f0-9]{12}\.(js|css)$/.test(file))
      await rm(directory + "/assets/" + file);
  await writeFile(directory + "/assets/" + scriptName, code);
  await writeFile(directory + "/assets/" + styleName, css);
  await copyFile(root + "favicon.svg", directory + "/assets/favicon.svg");
  await copyFile(root + "assets/tabler-license.txt", directory + "/assets/tabler-license.txt");
  for (const path of routes) {
    const url = new URL(path, config.baseUrl),
      view = resolveView(url, config.baseUrl, projects, "en");
    const page = renderPage(view, projects, config.baseUrl);
    const prefix =
      path === "404.html"
        ? config.baseUrl
        : path.startsWith("projects/")
          ? "../"
          : "";
    const html = `<!doctype html>\n<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="${escapeHTML(view.id ? projects.find((p) => p.id === view.id)?.descriptions[0] || "Project directory" : "FionViber’s collection of browser tools and games.")}"><meta name="theme-color" content="#e6f0f8"><title>${escapeHTML(page.title)}</title><link rel="icon" href="${prefix}assets/favicon.svg"><link rel="stylesheet" href="${prefix}assets/${styleName}"><script type="module" src="${prefix}assets/${scriptName}"></script></head><body data-page="${view.page}" data-project="${view.id || ""}"><div id="app">${page.html}</div><noscript><p class="wrap">Project links work without JavaScript. Enable it for search and language selection.</p></noscript></body></html>\n`;
    await writeFile(directory + "/" + path, html);
  }
  const aliases = await writeAliases(platform, projects, directory);
  await writeFile(directory + "/.nojekyll", "");
  await writeFile(
    directory + "/build-manifest.json",
    JSON.stringify(
      {
        platform,
        baseUrl: config.baseUrl,
        scripts: [scriptName],
        styles: [styleName],
        pages: [...routes, ...aliases],
        projects: projects.map((p) => ({ id: p.id, url: p.url })),
      },
      null,
      2,
    ),
  );
  console.log(
    `${platform}: ${routes.length} pages; JS ${code.length} B, CSS ${Buffer.byteLength(css)} B`,
  );
}

async function writeAliases(platform, projects, directory) {
  // Hosted redirects also work before the directory application loads.
  const pages = [];
  for (const [oldId, id] of Object.entries(renamedProjects)) {
    const destination = projects.find(project => project.id === id);
    assert(destination, "Invalid project redirect");
    const oldPages = [[`projects/${oldId}.html`, `./${id}.html`]];
    if (platform === "github") {
      const name = new URL(destination.url).pathname.split("/").filter(Boolean).at(-1);
      const previousRepository = oldId === "webpp" ? "WebPP" : `XiaoHammer${name}`;
      oldPages.push([`${previousRepository}/index.html`, destination.url]);
    }
    for (const [alias, target] of oldPages) {
      pages.push({ alias, target, name: destination.names[0] });
    }
  }
  if (platform === "github") {
    for (const id of platforms.github.retiredLaunches) {
      const project = projects.find(project => project.id === id);
      assert(project, `Unknown retired launch: ${id}`);
      const previous = new URL(project.url);
      assert.equal(previous.origin, new URL(platforms.github.baseUrl).origin);
      assert.match(previous.pathname, /^\/[\w-]+\/$/);
      const target = new URL(platforms.cloudflare.launchUrls[id]);
      assert.equal(target.protocol, "https:");
      pages.push({ alias: previous.pathname.slice(1) + "index.html", target: target.href, name: project.names[0] });
    }
  }
  for (const { alias, target, name } of pages) {
    const title = escapeHTML(name);
    const href = escapeHTML(target);
    const script = target.includes("?")
      ? `(${replaceWithQueryDefaults.toString()})(${JSON.stringify(target)})`
      : `location.replace(${JSON.stringify(target)}+location.search+location.hash)`;
    const html = `<!doctype html><html lang="en-GB"><meta charset="utf-8"><title>${title}</title><link rel="canonical" href="${href}"><script>${script}</script><meta http-equiv="refresh" content="0;url=${href}"><a href="${href}">${title}</a></html>\n`;
    await mkdir(directory + "/" + alias.split("/")[0], { recursive: true });
    await writeFile(directory + "/" + alias, html);
  }
  return pages.map(page => page.alias);
}

// This function is embedded in redirect pages whose launch URL has default options.
function replaceWithQueryDefaults(target) {
  const destination = new URL(target);
  if (location.search) {
    const defaults = new URLSearchParams(destination.search);
    destination.search = location.search;
    for (const [name, value] of defaults) {
      if (!destination.searchParams.has(name)) destination.searchParams.append(name, value);
    }
  }
  destination.hash = location.hash;
  location.replace(destination.href);
}
