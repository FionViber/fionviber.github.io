import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { projects } from "../cloudflare/catalog.js";
import { pageURL, renamedProjects, resolveView } from "../cloudflare/model.js";
import { renderPage } from "../cloudflare/render.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const run = promisify(execFile);

test("the normal build publishes each edition's catalogue and Cloudflare theme", async () => {
  await run(process.execPath, ["build.mjs"], { cwd: root });
  const cloudflare = join(root, "dist/cloudflare");
  const manifest = JSON.parse(await readFile(join(cloudflare, "build-manifest.json"), "utf8"));
  assert.deepEqual(manifest.projects, projects.map(({ id, url }) => ({ id, url })));
  const expected = [...projects.map(project => project.id), ...Object.keys(renamedProjects)];
  assert.deepEqual((await readdir(join(cloudflare, "projects"))).sort(), expected.map(id => id + ".html").sort());
  const home = await readFile(join(cloudflare, "index.html"), "utf8");
  for (const asset of [...manifest.scripts, ...manifest.styles]) {
    assert.ok(home.includes("assets/" + asset), asset);
    assert.ok((await readFile(join(cloudflare, "assets", asset))).length > 0);
  }
  assert.ok(home.includes("data-fv-material"));
  const github = JSON.parse(await readFile(join(root, "dist/github/build-manifest.json"), "utf8"));
  const source = JSON.parse(await readFile(join(root, "data/projects.json"), "utf8"));
  assert.deepEqual(github.projects, source.map(({ id, url }) => ({ id, url })));
  const platforms = JSON.parse(await readFile(join(root, "data/platforms.json"), "utf8"));
  for (const project of source) {
    const path = new URL(project.url).pathname.slice(1) + "index.html";
    const retired = platforms.github.retiredLaunches.includes(project.id);
    assert.equal(github.pages.includes(path), retired, path);
    if (!retired) continue;
    const html = await readFile(join(root, "dist/github", path), "utf8");
    const target = new URL(platforms.cloudflare.launchUrls[project.id]);
    assert.ok(html.includes(`rel="canonical" href="${target.href}"`));
    assert.ok(html.includes(`content="0;url=${target.href}"`));
    assert.ok(html.includes(`<a href="${target.href}">`));
    const script = html.match(/<script>([\s\S]+?)<\/script>/)[1];
    for (const search of ["", "?lang=tw&x=1&x=2", "?config=custom.json"]) {
      let result;
      const location = { search, hash: "#saved", replace: href => { result = new URL(href); } };
      runInNewContext(script, { location, URL, URLSearchParams });
      assert.equal(result.origin + result.pathname, target.origin + target.pathname);
      assert.equal(result.hash, location.hash);
      const expected = new URLSearchParams(search);
      for (const [key, value] of target.searchParams) if (!expected.has(key)) expected.append(key, value);
      assert.deepEqual([...result.searchParams], [...expected]);
    }
  }
});

test("every Cloudflare detail uses its own translation and launch URL", () => {
  const base = "https://fionviber.pages.dev/";
  for (const [index, lang] of ["en", "zh", "tw"].entries()) {
    for (const project of projects) {
      const route = pageURL("projects/" + project.id + ".html", base, lang);
      const view = resolveView(route, base, projects);
      const page = renderPage(view, projects, base);
      assert.equal(view.id, project.id);
      assert.equal(view.lang, lang);
      assert.ok(page.title.includes(project.names[index]));
      assert.ok(page.html.includes(project.url.replaceAll("&", "&amp;")));
    }
  }
});
