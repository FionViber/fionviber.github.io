# FionViber

A multilingual directory of browser tools and games.

- [Cloudflare edition](https://fionviber.pages.dev/)

The GitHub and Cloudflare editions publish separate project lists.

## Structure

| File | Responsibility |
| --- | --- |
| `data/projects.json` | GitHub project names, descriptions, guides and launch links |
| `data/platforms.json` | Hosting origins and the earlier Cloudflare URL mapping |
| `src/messages.js` | English, Simplified Chinese and Traditional Chinese interface text |
| `src/model.js` | Routes, language selection, search and URL construction |
| `src/render.js` | Shared page and component templates |
| `src/app.js` | Navigation, history, focus, preferences and search controls |
| `src/motion.js` | Content entrance and reduced-motion preferences |
| `styles.css` | Design tokens, components, motion and responsive layout |
| `cloudflare/catalog.js` | Cloudflare projects, launch URLs and translations |
| `cloudflare/` | Cloudflare page templates, navigation, styles, fonts and controls |
| `build.mjs` | Generates both editions in their own output folders |

## Build and test

Use Node.js 22 or later. The test suite includes a production build.

```sh
npm install
npm test
npm run build
```

The output folders are `dist/github` and `dist/cloudflare`. Each contains complete static pages and local assets. No application server is needed.

For the existing GitHub Pages root deployment, run `npm run sync:github` after building and commit the generated files. Upload `dist/cloudflare` to the Cloudflare Pages project `fionviber`.

Edit the source files above rather than the generated HTML or minified assets. Hashed filenames prevent old browser caches from mixing releases.

For GitHub, edit `data/projects.json` and the files in `src/`. For Cloudflare, edit `cloudflare/catalog.js`, the scripts in `cloudflare/` and `cloudflare/collection.css`. Supply English, Simplified Chinese and Traditional Chinese text for each project. Each edition uses the launch URL in its own catalogue. The packaged controls, Material assets, base stylesheet and Source Han fonts for Cloudflare are in `cloudflare/assets/` with their notices. The previous hashed stylesheet remains available for cached pages.

## Navigation and motion

Internal navigation uses one route and rendering pipeline, including search, language changes and browser Back/Forward. Every route also has a physical HTML page for direct visits and refreshes. External project links keep their normal new-tab behaviour.

Navigation updates the main content immediately and fades it in for 150 ms. The header and footer persist across routes in the same language. Rapid navigation cancels the previous entrance, and reduced-motion preferences disable it. The mobile search is a disclosure with its own toggle and a shared focus boundary around the field and submit button.
