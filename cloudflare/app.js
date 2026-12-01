import { projects } from "./catalog.js";
import { languages, pageURL, resolveView } from "./model.js";
import { renderPage } from "./render.js";
import { initLocaleMenu } from "./control-adapter.js";
import { revealPage } from "./motion.js";

const baseURL = new URL("../", document.currentScript.src);
const app = document.querySelector("#app");
const preferenceKey = "fionviber.lang";
const preferences = {
  read() {
    try {
      return localStorage.getItem(preferenceKey);
    } catch {
      return null;
    }
  },
  write(language) {
    try {
      localStorage.setItem(preferenceKey, language);
    } catch {}
  },
};
const browserLanguages = navigator.languages?.length ? navigator.languages : [navigator.language];
let current = resolveView(location.href, baseURL, projects, preferences.read(), browserLanguages);
let picker;
const scrollPositions = new Map();
let currentEntry = history.state?.catalogEntry || crypto.randomUUID();
function render(view, { rebuildShell = false, draft } = {}) {
  const output = renderPage(view, projects, baseURL);
  if (rebuildShell) {
    picker?.destroy();
    app.innerHTML = output.html;
    picker = initLocaleMenu(app, changeLanguage);
  } else {
    app.querySelector("#main").innerHTML = output.content;
    for (const link of app.querySelectorAll(".main-nav [data-section]")) {
      if (link.dataset.section === view.page) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
  }
  document.documentElement.lang = languages[view.lang];
  document.title = output.title;
  document.body.dataset.page = view.page;
  document.body.dataset.project = view.id || "";
  const searchInput = app.querySelector("#query");
  if (searchInput && draft !== undefined) searchInput.value = draft;
  if (!rebuildShell) picker?.close();
}

function rememberScroll() {
  scrollPositions.set(currentEntry, [scrollX, scrollY]);
  history.replaceState(
    {
      ...history.state,
      catalogEntry: currentEntry,
      catalogScroll: [scrollX, scrollY],
    },
    "",
    location.href,
  );
}

function navigate(
  destination,
  {
    replace = false,
    restore,
    focus = "main",
    preserveDraft = false,
    entry,
  } = {},
) {
  let view = resolveView(destination, baseURL, projects, current.lang);
  if (view.redirect)
    view = resolveView(view.redirect, baseURL, projects, view.lang);
  if (!restore && view.url.href === location.href) return;
  const scroll = restore || [0, 0];
  const draft = preserveDraft ? app.querySelector("#query")?.value : undefined;
  const rebuildShell = view.lang !== current.lang;
  if (!restore) {
    rememberScroll();
    currentEntry = replace ? currentEntry : crypto.randomUUID();
    history[replace ? "replaceState" : "pushState"](
      { catalogEntry: currentEntry, catalogScroll: scroll }, "", view.url
    );
  } else {
    currentEntry = entry || crypto.randomUUID();
  }
  current = view;
  render(view, { rebuildShell, draft });
  scrollTo({ left: scroll[0], top: scroll[1], behavior: "instant" });
  const main = app.querySelector("#main");
  if (focus === "language") picker.focus();
  else if (view.page === "home" && view.url.hash === "#query") {
    app.querySelector("#query").focus();
  } else main.focus({ preventScroll: true });
  revealPage(main);
}

app.addEventListener("click", (event) => {
  const anchor = event.target.closest("a[href]");
  if (
    !anchor ||
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    anchor.target === "_blank" ||
    anchor.hasAttribute("download")
  )
    return;
  if (location.protocol === "file:") return;
  const url = new URL(anchor.href);
  if (
    url.hash &&
    url.pathname === location.pathname &&
    url.search === location.search
  )
    return;
  if (!resolveView(url, baseURL, projects, current.lang).internal) return;
  event.preventDefault();
  navigate(url);
});

app.addEventListener("submit", (event) => {
  if (event.target.id !== "search-form") return;
  if (location.protocol === "file:") return;
  event.preventDefault();
  navigate(
    pageURL("search.html", baseURL, current.lang, {
      q: app.querySelector("#query").value.trim(),
    }),
  );
});

function changeLanguage(value) {
  if (value === current.lang) return;
  preferences.write(value);
  const url = new URL(location.href);
  url.searchParams.set("lang", value);
  if (location.protocol === "file:") location.replace(url);
  else navigate(url, { replace: true, focus: "language", preserveDraft: true });
}

history.scrollRestoration = "manual";
addEventListener("popstate", (event) => {
  scrollPositions.set(currentEntry, [scrollX, scrollY]);
  const entry = event.state?.catalogEntry;
  navigate(location.href, {
    entry,
    restore: scrollPositions.get(entry) || event.state?.catalogScroll || [0, 0],
  });
});
if (current.redirect) {
  current = resolveView(current.redirect, baseURL, projects, current.lang);
}
current.url.searchParams.set("lang", current.lang);
if (location.protocol !== "file:") history.replaceState({ ...history.state, catalogEntry: currentEntry }, "", current.url);
render(current, { rebuildShell: true });
if (current.page === "home" && current.url.hash === "#query") app.querySelector("#query").focus();
document.documentElement.dataset.enhanced = "true";
