export const languages = { en: "en-GB", zh: "zh-CN", tw: "zh-TW" };
const pages = {
  "": "home",
  index: "home",
  tools: "tool",
  games: "game",
  about: "about",
  search: "search",
  404: "missing",
};

export const renamedProjects = {
  "xiaohammer-converter": "chinese-converter",
  "xiaohammer-qrcode": "qr-code",
  "webpp": "particlespace",
};

export const languageIndex = (language) => ({ en: 0, zh: 1, tw: 2 })[language];

/** Return a supported language code, or null for an unknown value. */
export function normalizeLanguage(value) {
  const code = String(value ?? "").trim().toLowerCase();
  return Object.hasOwn(languages, code) ? code : null;
}

/**
 * Pick a supported language from navigator.languages.
 * Script and region-specific Chinese tags are intentionally more specific than
 * a generic `zh` tag; unsupported languages are ignored and fall back to en.
 */
export function detectLanguage(navigatorLanguages = []) {
  const values = Array.isArray(navigatorLanguages)
    ? navigatorLanguages
    : [navigatorLanguages];
  for (const value of values) {
    const tag = String(value ?? "").trim().toLowerCase().replaceAll("_", "-");
    if (!tag) continue;
    const parts = tag.split("-");
    const base = parts[0];
    if (base === "zh") {
      // An explicit script is authoritative over a contradictory region,
      // e.g. zh-Hans-HK is simplified and zh-Hant-CN is traditional.
      if (parts.includes("hant")) return "tw";
      if (parts.includes("hans")) return "zh";
      if (["tw", "hk", "mo"].some((region) => parts.includes(region))) return "tw";
      return "zh";
    }
    if (base === "en") return "en";
  }
  return "en";
}

/** Explicit URL language > previously selected language > browser language. */
export function resolvePreferredLanguage(input, storedLanguage, navigatorLanguages) {
  const url = new URL(input, "https://language.invalid/");
  return (
    normalizeLanguage(url.searchParams.get("lang")) ||
    normalizeLanguage(storedLanguage) ||
    detectLanguage(navigatorLanguages)
  );
}
export const escapeHTML = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ],
  );

export function pageURL(path, base, language, query = {}) {
  const url = new URL(path, base);
  const code = normalizeLanguage(language);
  if (code) url.searchParams.set("lang", code);
  for (const [key, value] of Object.entries(query))
    if (value) url.searchParams.set(key, value);
  return url;
}

export function resolveView(input, base, projects, preferredLanguage, navigatorLanguages) {
  const url = new URL(input, base);
  const root = new URL(base);
  const lang = resolvePreferredLanguage(url, preferredLanguage, navigatorLanguages);
  const view = {
    url,
    lang,
    page: "missing",
    id: null,
    internal: false,
    redirect: null,
  };
  if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname))
    return view;
  let path;
  try {
    path = decodeURIComponent(url.pathname.slice(root.pathname.length))
      .replace(/\/$/, "")
      .replace(/\.html$/, "");
  } catch {
    return view;
  }
  if (Object.hasOwn(pages, path))
    return { ...view, page: pages[path], internal: true };
  const project = path.match(/^projects\/([a-z0-9-]+)$/);
  if (project && Object.hasOwn(renamedProjects, project[1])) {
    const redirect = new URL(url);
    redirect.pathname = new URL("projects/" + renamedProjects[project[1]] + ".html", root).pathname;
    return { ...view, internal: true, redirect };
  }
  if (project)
    return {
      ...view,
      page: projects.some((p) => p.id === project[1]) ? "detail" : "missing",
      id: project[1],
      internal: true,
    };
  if (path === "project") {
    const requested = url.searchParams.get("id");
    const id = Object.hasOwn(renamedProjects, requested) ? renamedProjects[requested] : requested;
    if (!projects.some((p) => p.id === id)) return { ...view, internal: true };
    const redirect = new URL(url);
    redirect.pathname = pageURL(`projects/${id}.html`, root).pathname;
    redirect.searchParams.delete("id");
    redirect.searchParams.set("lang", lang);
    return { ...view, internal: true, redirect };
  }
  return view;
}

export function searchProjects(projects, query) {
  const terms = query
    .trim()
    .slice(0, 120)
    .toLocaleLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  return terms.length
    ? projects.filter((project) =>
        terms.every((term) =>
          [project.id, ...project.names, ...project.descriptions]
            .join(" ")
            .toLocaleLowerCase()
            .includes(term),
        ),
      )
    : [];
}
