// Last step of `pnpm build`. The built page becomes dist/shell.html (every route but "/"), and dist/index.html gets the
// landing's HTML inside #root, so the hero paints before any script has loaded. src/main.tsx hydrates it.
// On that page the stylesheet is inlined and the scripts are low priority: on a slow link they would otherwise share the
// bandwidth with the CSS and hold the first paint back.
import { readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { build } from "vite"

const outDir = path.resolve("node_modules/.prerender")
await build({ logLevel: "warn", build: { ssr: "src/prerender.tsx", outDir, emptyOutDir: true, copyPublicDir: false } })
const { renderLanding } = await import(pathToFileURL(path.join(outDir, "prerender.js")).href)

const shell = readFileSync("dist/index.html", "utf8")
// Every replacement must happen: a silent miss would bring the slow first paint back.
const replace = (html, pattern, to) => {
  if (!pattern.test(html)) throw new Error(`dist/index.html does not match ${pattern}`)
  return html.replace(pattern, to)
}
const css = (_, href) => `<style>${readFileSync(path.join("dist", href), "utf8")}</style>`
let page = replace(shell, /<div id="root">.*<\/div>/, () => `<div id="root" data-prerendered>${renderLanding()}</div>`)
page = replace(page, /<link rel="stylesheet"[^>]* href="([^"]+)">/, css)
page = replace(page, /<script type="module"/, '$& fetchpriority="low"')
page = page.replaceAll('<link rel="modulepreload"', '$& fetchpriority="low"')
writeFileSync("dist/shell.html", shell)
writeFileSync("dist/index.html", page)
