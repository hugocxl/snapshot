// Check the built site in _site/: links, anchors, assets and the design system's page contract.
// A small HTML tree parser is enough for the pages build-site.mjs writes. Artwork and
// the design files are compared with the @hugocxl packages in node_modules.
// Run from website/ after npm run build:site.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { design, designFiles, icon, vector } from "./site-artwork.mjs";
import { all, elements, parse, text } from "./site-html.mjs";

const site = "_site";
const origin = "https://snapshot.hugocxl.com";
// The pages search engines index, and the 404 page GitHub Pages serves for everything else.
const indexed = ["index.html", "docs.html", "changelog.html"];
const pages = [...indexed, "404.html"];

const has = (element, name) => (element.attrs?.class ?? "").split(/\s+/).includes(name);
const find = (node, test) => all(node).filter(test);

// _site/design holds @hugocxl/design's stylesheet and scripts verbatim, and nothing else:
// no fonts, sounds or old system folder.
assert.deepEqual(readdirSync(`${site}/design`).sort(), [...designFiles].sort(), "design: files");
for (const file of designFiles) {
  assert.ok(readFileSync(join(design, file)).equals(readFileSync(`${site}/design/${file}`)), `design/${file} differs from @hugocxl/design`);
}
assert.ok(!existsSync(`${site}/system`), "no system/ folder from @hugocxl/design-system");
assert.deepEqual(readdirSync(site, { recursive: true }).map(String).filter((path) => /\.(woff2?|ttf|otf|mp3|wav|ogg|css)$/.test(path) && path !== "design/design.css"), [], "no fonts, sounds or extra stylesheets");

// Every inlined icon and vector is exactly the package's artwork.
const sources = new Map(pages.map((name) => [name, readFileSync(`${site}/${name}`, "utf8")]));
for (const [name, html] of sources) {
  const artworks = [...html.matchAll(/<svg class="ds-(icon|vector)" data-(?:icon|vector)="([\w-]+)"[\s\S]*?<\/svg>/g)];
  assert.equal(artworks.length, html.match(/<svg\b/g)?.length ?? 0, `${name}: svg that is not an inlined icon or vector`);
  for (const [markup, kind, artwork] of artworks) {
    assert.equal(markup, await (kind === "icon" ? icon : vector)(artwork), `${name}: ${kind} ${artwork} differs from @hugocxl/${kind}s`);
  }
}

const docs = new Map(pages.map((name) => [name, parse(sources.get(name))]));
const ids = (doc) => new Set(all(doc).map((el) => el.attrs.id).filter(Boolean));
const local = (href) => !/^(https?:|mailto:|data:)/.test(href);
let links = 0;

for (const [name, doc] of docs) {
  // Links and anchors resolve, and assets exist.
  for (const a of find(doc, (el) => el.tag === "a")) {
    const href = a.attrs.href;
    assert.ok(href, `${name}: link without href`);
    if (!local(href)) continue;
    links++;
    const [path, hash] = href.split("#");
    const target = !path ? name : path === "./" ? "index.html" : path;
    assert.ok(existsSync(`${site}/${target}`), `${name}: missing ${href}`);
    if (hash) assert.ok(docs.has(target) && ids(docs.get(target)).has(hash), `${name}: missing anchor ${href}`);
  }
  for (const el of find(doc, (el) => el.attrs.src || (el.tag === "link" && el.attrs.href))) {
    const path = (el.attrs.src || el.attrs.href).split(/[?#]/)[0];
    if (local(path)) assert.ok(existsSync(`${site}/${path}`), `${name}: missing asset ${path}`);
  }
  // Headings never skip a level on the way down: an h3 needs an h2 before it.
  const levels = find(doc, (el) => /^h[1-6]$/.test(el.tag)).map((el) => Number(el.tag[1]));
  levels.forEach((level, i) => assert.ok(level <= (levels[i - 1] ?? 0) + 1, `${name}: heading order h${levels[i - 1]} to h${level}`));
  const allIds = all(doc).map((el) => el.attrs.id).filter(Boolean);
  assert.equal(new Set(allIds).size, allIds.length, `${name}: duplicate id`);

  // Every page is a plain design-system page with the shared masthead and footer.
  const head = find(doc, (el) => el.tag === "head")[0];
  const body = find(doc, (el) => el.tag === "body")[0];
  assert.ok(find(head, (el) => el.tag === "link" && el.attrs.rel === "stylesheet" && el.attrs.href === "design/design.css").length, `${name}: design.css`);
  assert.ok(find(head, (el) => el.tag === "script" && el.attrs.src === "design/theme.js" && !el.attrs.type).length, `${name}: theme.js`);
  assert.ok(find(head, (el) => el.tag === "script" && el.attrs.src === "design/design.js" && el.attrs.type === "module").length, `${name}: design.js`);
  assert.ok(find(head, (el) => el.tag === "title").length === 1, `${name}: title`);
  assert.ok(has(body, "ds"), `${name}: body.ds`);
  assert.equal(body.attrs["data-layout"], "plain", `${name}: plain layout`);
  assert.ok(!find(doc, (el) => el.attrs["data-layout"] && el.attrs["data-layout"] !== "plain" && !(has(el, "ds-tile") && el.attrs["data-layout"] === "split")).length, `${name}: only the plain layout and split cards`);
  const [first, ...rest] = elements(body);
  assert.ok(first.tag === "header" && has(first, "ds-masthead"), `${name}: masthead first`);
  assert.ok(rest.at(-1).tag === "footer" && has(rest.at(-1), "ds-footer"), `${name}: footer last`);
  assert.deepEqual(rest.map((el) => el.tag), ["main", "footer"], `${name}: body is masthead, main, footer`);

  // Masthead: wordmark, a nav of at most three icon items, one page link, the theme button.
  const linkList = (root) => find(root, (el) => el.tag === "a").map((a) => `${text(a).trim()} ${a.attrs.href}`);
  assert.deepEqual(elements(first).map((el) => el.tag), ["a", "nav", "a", "button"], `${name}: masthead order`);
  assert.ok(has(elements(first)[0], "ds-wordmark"), `${name}: wordmark`);
  assert.deepEqual(linkList(first), [
    "Snapshot ./",
    "Docs docs.html",
    "Changelog changelog.html",
    "GitHub https://github.com/hugocxl/snapshot",
  ]);
  const nav = elements(first)[1];
  assert.equal(nav.attrs["aria-label"], "Main", `${name}: nav label`);
  const items = elements(nav).filter((el) => el.tag === "a");
  assert.ok(items.length <= 3 && elements(nav).every((el) => el.tag === "a"), `${name}: at most three nav items`);
  for (const item of items) {
    const [glyph] = elements(item);
    assert.ok(glyph?.tag === "svg" && has(glyph, "ds-icon") && item.children[0] === glyph, `${name}: nav item ${text(item)} starts with an icon`);
  }
  const current = find(first, (el) => el.attrs["aria-current"] === "page").map((el) => el.attrs.href);
  assert.deepEqual(current, ["docs.html", "changelog.html"].includes(name) ? [name] : [], `${name}: current nav item`);
  assert.ok(!find(doc, (el) => "data-ds-sound" in el.attrs || (el.tag === "script" && /sounds\.js/.test(el.attrs.src ?? ""))).length, `${name}: no sounds`);
  const theme = elements(first).at(-1);
  assert.ok(theme.tag === "button" && has(theme, "ds-theme") && "data-ds-theme" in theme.attrs && theme.attrs["aria-label"], `${name}: theme button`);
  assert.equal(elements(theme)[0]?.attrs["data-icon"], "contrast", `${name}: theme icon`);
  const removed = ["ds-sound", "ds-menu", "ds-pager", "ds-form", "ds-input", "ds-note", "ds-dot", "ds-subnav", "ds-statement"];
  assert.ok(!find(doc, (el) => removed.some((name) => has(el, name))).length, `${name}: no classes @hugocxl/design removed`);

  // The generic @hugocxl footer.
  const footerLists = elements(rest.at(-1));
  assert.deepEqual(footerLists.map((ul) => ul.tag), ["ul", "ul"], `${name}: footer lists`);
  assert.equal(text(footerLists[0]).trim(), "© 2026 Hugo Corta", `${name}: footer copyright`);
  assert.deepEqual(linkList(rest.at(-1)), ["GitHub https://github.com/hugocxl", "npm https://www.npmjs.com/~hugocxl"], `${name}: footer links`);

  // Accent budget and filled buttons. The home page is a card grid; docs and changelog are one
  // prose column.
  assert.ok(find(doc, (el) => has(el, "ds-accent")).length <= 1, `${name}: accent budget`);
  assert.ok(find(doc, (el) => has(el, "ds-button")).length <= (name === "index.html" ? 2 : 1), `${name}: filled buttons`);
  for (const row of find(doc, (el) => has(el, "ds-actions"))) {
    assert.ok(elements(row).filter((el) => has(el, "ds-button")).length <= 1, `${name}: one filled button per row`);
  }
  const main = rest[0];
  if (name === "index.html") {
    assert.deepEqual(elements(main).map((el) => el.attrs.class), ["ds-bento"], `${name}: main holds the card grid`);
    assert.ok(!find(main, (el) => el.tag === "article").length, `${name}: no column`);
  } else {
    const articles = find(main, (el) => el.tag === "article");
    assert.equal(articles.length, 1, `${name}: one article`);
    assert.ok(has(articles[0], "ds-column") && has(articles[0], "ds-opening"), `${name}: ds-column ds-opening`);
  }

  // Artwork: Stroke icons and vectors only, never in the accent, never glyphs.
  for (const svg of find(body, (el) => el.tag === "svg")) {
    assert.ok(!find(doc, (el) => has(el, "ds-accent")).some((accent) => all(accent).includes(svg)), `${name}: artwork in accent`);
    if (has(svg, "ds-icon")) {
      assert.ok(svg.attrs["data-icon"], `${name}: icon without a name`);
      assert.equal(svg.attrs["aria-hidden"], "true", `${name}: icon aria-hidden`);
      assert.equal(svg.attrs.viewbox, "0 0 16 16", `${name}: icon viewBox`);
    } else {
      assert.ok(has(svg, "ds-vector"), `${name}: svg is neither an icon nor a vector`);
      assert.ok(svg.attrs["data-vector"], `${name}: vector without a name`);
      assert.ok(!("xmlns" in svg.attrs) && !("color" in svg.attrs), `${name}: vector root attributes`);
      assert.equal(svg.attrs.role, "img", `${name}: vector role`);
      assert.ok(elements(svg).some((el) => el.tag === "title" && text(el).trim()), `${name}: vector title`);
    }
  }
  // The app icon beside its own name is decorative (alt=""); every other picture says what it shows.
  for (const img of find(body, (el) => el.tag === "img")) {
    assert.ok(img.attrs.src === "icon.png" ? img.attrs.alt === "" : img.attrs.alt, `${name}: img alt`);
  }
  // The footer's copyright sign is a word, not an icon.
  const words = text(body).replace("© 2026 Hugo Corta", "");
  assert.doesNotMatch(words, /[←-⇿⌀-⏿■-◿☀-➿⬀-⯿]|\p{Extended_Pictographic}/u, `${name}: symbol or emoji used as an icon`);
  for (const button of find(body, (el) => el.tag === "button")) {
    assert.ok(text(button).trim() || button.attrs["aria-label"], `${name}: button without a name`);
  }
  for (const table of find(body, (el) => el.tag === "table")) {
    assert.ok(has(table, "ds-table") && has(table.parent, "ds-table-scroll") && table.parent.attrs.tabindex === "0", `${name}: table wrapper`);
  }
  for (const pre of find(body, (el) => el.tag === "pre")) {
    assert.ok(has(pre.parent, "ds-code") && pre.attrs.tabindex === "0", `${name}: code block`);
  }
}

// ─── Recipe order ───────────────────────────────────────────────────────
const component = (el) =>
  has(el, "ds-title") ? "title"
  : has(el, "ds-meta") ? "meta"
  : has(el, "ds-section") ? "section"
  : el.tag === "figure" && has(el, "ds-wide") ? "figure-wide"
  : has(el, "ds-index") ? "index"
  : has(el, "ds-table-scroll") ? "table"
  : has(el, "ds-button") ? "button"
  : `?${el.tag}`;
const recipes = {
  "docs.html": /^title( meta)? section( section| figure-wide)*$/,
  "changelog.html": /^title( section)? index$/,
};
for (const [name, recipe] of Object.entries(recipes)) {
  const article = find(docs.get(name), (el) => el.tag === "article")[0];
  const sequence = elements(article).map(component).join(" ");
  assert.match(sequence, recipe, `${name} recipe order: ${sequence}`);
  // After a title the lead section has no heading; every other section has one.
  const sections = elements(article).filter((el) => has(el, "ds-section"));
  const lead = elements(article)[0]?.tag === "hgroup" ? 1 : 0;
  if (lead) assert.ok(!elements(sections[0]).some((el) => el.tag === "h2"), `${name}: lead section has no heading`);
  for (const section of sections.slice(lead)) assert.equal(elements(section)[0]?.tag, "h2", `${name}: section heading`);
}

// Home: a card grid that opens with the hero card and closes with the download row. Text
// sections on the canvas (each with a faint heading) sit between rows of cards, never two in a row.
const home = docs.get("index.html");
const bento = find(home, (el) => has(el, "ds-bento"))[0];
const blocks = elements(bento);
const kind = (el) => (has(el, "ds-tile") ? "tile" : has(el, "ds-section") ? "section" : has(el, "ds-cta") ? "cta" : `?${el.tag}`);
const sequence = blocks.map(kind).join(" ");
assert.match(sequence, /^tile( section| tile)* cta$/, `index.html card order: ${sequence}`);
assert.doesNotMatch(sequence, /section section/, `index.html: cards between text sections: ${sequence}`);
for (const section of blocks.filter((el) => has(el, "ds-section"))) assert.equal(elements(section)[0]?.tag, "h2", "home: section heading");
const spans = new Set(["3", "4", "5", "6", "7", "8", "9", "12"]);
for (const tile of blocks.filter((el) => has(el, "ds-tile"))) {
  assert.ok(!tile.attrs["data-span"] || spans.has(tile.attrs["data-span"]), `home: tile span ${tile.attrs["data-span"]}`);
  assert.ok(!tile.attrs["data-tone"] || ["ink", "glow", "ember", "aurora", "meadow", "peach"].includes(tile.attrs["data-tone"]), "home: tile tone");
}
assert.ok(blocks.filter((el) => ["aurora", "meadow", "peach"].includes(el.attrs["data-tone"])).length <= 2, "home: pastel tones are scarce");

// Pictures are scarce: the screen beside the hero, and after that a picture only beside the words
// it illustrates, never two side by side. Each has a file per theme, shown by data-theme-only,
// and only the hero's light one loads with the page.
const tiles = blocks.filter((el) => has(el, "ds-tile"));
const pictureTiles = tiles.filter((el) => elements(el).length === 1 && elements(el)[0].tag === "figure");
assert.ok(pictureTiles.length >= 1 && pictureTiles.length <= 3 && pictureTiles.length < tiles.length - pictureTiles.length, "home: pictures are scarce");
assert.equal(pictureTiles[0], blocks[1], "home: the screen follows the hero");
for (const tile of pictureTiles) {
  const at = blocks.indexOf(tile);
  const neighbours = [blocks[at - 1], blocks[at + 1]].filter(Boolean);
  assert.ok(neighbours.some((el) => has(el, "ds-tile") && !pictureTiles.includes(el)), "home: picture beside its words");
  assert.ok(!neighbours.some((el) => pictureTiles.includes(el)), "home: no two pictures side by side");
  const [light, dark, ...extra] = elements(elements(tile)[0]);
  assert.ok(light?.tag === "img" && dark?.tag === "img" && !extra.length, "home: a picture is two images");
  assert.deepEqual([light.attrs["data-theme-only"], dark.attrs["data-theme-only"]], ["light", "dark"], "home: picture per theme");
  assert.equal(light.attrs.alt, dark.attrs.alt, "home: one description per picture");
  assert.equal(dark.attrs.loading, "lazy", "home: the dark picture waits");
  assert.ok(light.attrs.loading === "lazy" || tile === pictureTiles[0], "home: pictures under the hero load lazily");
  for (const img of [light, dark]) {
    assert.ok(img.attrs.width && img.attrs.height && img.attrs.sizes, "home: picture size");
    for (const candidate of img.attrs.srcset.split(", ")) assert.ok(existsSync(`${site}/${candidate.split(" ")[0]}`), `home: missing ${candidate}`);
  }
}
assert.ok(!find(home, (el) => has(el, "ds-vector")).length, "home: no line illustrations standing in for the app");

// The hero card: the app icon, a two-tone headline ending in the one accent phrase, a lead, the
// download and the docs, and the version from the changelog.
const [latest] = [...readFileSync("../CHANGELOG.md", "utf8").matchAll(/^## (\d+\.\d+\.\d+) /gm)].map((m) => m[1]);
const version = new RegExp(`Version ${latest.replaceAll(".", "\\.")}`);
const hero = blocks[0];
assert.equal(hero.attrs["data-kind"], "hero", "home: hero card first");
assert.deepEqual(elements(hero).map((el) => el.tag), ["img", "h1", "p", "p", "p"], "home: hero parts");
const headline = elements(hero)[1];
assert.ok(has(elements(headline).at(-1), "ds-muted"), "home: headline continues in muted");
assert.equal(find(home, (el) => has(el, "ds-accent")).length, 1, "home: one accent phrase");
assert.ok(has(elements(elements(headline).at(-1)).at(-1), "ds-accent"), "home: accent ends the headline");
assert.ok(has(elements(hero)[3], "ds-actions"), "home: hero actions");
const [download, more] = elements(elements(hero)[3]);
assert.ok(has(download, "ds-button") && download.attrs.href === "https://github.com/hugocxl/snapshot/releases", "home: download button");
assert.ok(has(more, "ds-more") && more.attrs.href === "docs.html" && elements(more).at(-1)?.attrs["data-icon"] === "arrow-right" && more.children.at(-1).tag === "svg", "home: secondary button");
assert.match(text(elements(hero)[4]), version, "home: hero version");
assert.match(text(find(home, (el) => el.attrs.id === "native")[0]), version, "home: native version");
for (const points of find(home, (el) => has(el, "ds-points") && el.attrs["data-columns"])) {
  assert.equal(String(elements(points).length), points.attrs["data-columns"], "home: points columns");
}
const cta = blocks.at(-1);
assert.ok(find(cta, (el) => has(el, "ds-button") && el.attrs.href === "https://github.com/hugocxl/snapshot/releases").length, "home: closing download");

// ─── Search engines and assistants ──────────────────────────────────────
const metas = (doc, key) => Object.fromEntries(find(doc, (el) => el.tag === "meta" && el.attrs[key]).map((el) => [el.attrs[key], el.attrs.content]));
const file = (path) => readFileSync(`${site}/${path}`, "utf8");
const titles = new Set();
const descriptions = new Set();
for (const name of indexed) {
  const doc = docs.get(name);
  const url = `${origin}/${name === "index.html" ? "" : name}`;
  const named = metas(doc, "name");
  const og = metas(doc, "property");
  const title = text(find(doc, (el) => el.tag === "title")[0]);
  assert.ok(title.length >= 30 && title.length <= 60, `${name}: title length ${title.length}`);
  assert.ok(named.description.length >= 110 && named.description.length <= 160, `${name}: description length ${named.description.length}`);
  titles.add(title);
  descriptions.add(named.description);
  assert.equal(find(doc, (el) => el.tag === "h1").length, 1, `${name}: one h1`);
  assert.ok(!named.robots, `${name}: indexable`);
  assert.deepEqual(find(doc, (el) => el.tag === "link" && el.attrs.rel === "canonical").map((el) => el.attrs.href), [url], `${name}: canonical`);
  assert.ok(existsSync(`${site}/${name}.md`) && find(doc, (el) => el.tag === "link" && el.attrs.type === "text/markdown" && el.attrs.href === `${name}.md`).length, `${name}: Markdown copy`);
  for (const key of ["og:type", "og:site_name", "og:locale", "og:title", "og:description", "og:image:alt"]) assert.ok(og[key], `${name}: ${key}`);
  assert.equal(og["og:url"], url, `${name}: og:url`);
  assert.equal(og["og:image"], `${origin}/og.png`, `${name}: og:image`);
  assert.equal(named["twitter:card"], "summary_large_image", `${name}: twitter:card`);
  assert.equal(named["twitter:image"], og["og:image"], `${name}: twitter:image`);
  const [jsonld, ...more] = find(doc, (el) => el.tag === "script" && el.attrs.type === "application/ld+json");
  assert.ok(jsonld && !more.length, `${name}: one JSON-LD block`);
  const graph = JSON.parse(text(jsonld))["@graph"];
  assert.ok(graph.length && graph.every((node) => node["@type"]), `${name}: JSON-LD types`);
  if (name === "index.html") assert.equal(graph.find((node) => node["@type"] === "SoftwareApplication").softwareVersion, latest, "home: JSON-LD version");
  else assert.equal(graph.find((node) => node["@type"] === "BreadcrumbList").itemListElement.at(-1).item, url, `${name}: breadcrumb`);
  assert.ok(file("sitemap.xml").includes(`<loc>${url}</loc>`), `sitemap: ${url}`);
}
assert.equal(titles.size, indexed.length, "titles are unique");
assert.equal(descriptions.size, indexed.length, "descriptions are unique");
// The social image is a PNG of 1200 by 630: width and height sit at bytes 16 and 20.
const picture = readFileSync(`${site}/og.png`);
assert.deepEqual([picture.readUInt32BE(16), picture.readUInt32BE(20)], [1200, 630], "og.png size");
const missing = docs.get("404.html");
assert.equal(metas(missing, "name").robots, "noindex", "404: noindex");
assert.equal(find(missing, (el) => el.tag === "base")[0]?.attrs.href, "/", "404: links resolve from the root");
assert.ok(!find(missing, (el) => el.tag === "link" && el.attrs.rel === "canonical").length, "404: no canonical");
assert.ok(file("robots.txt").includes(`Sitemap: ${origin}/sitemap.xml`) && !/^Disallow: \S/m.test(file("robots.txt")), "robots.txt: sitemap, nothing disallowed");
JSON.parse(file("site.webmanifest"));
assert.match(file("llms.txt"), /^# Snapshot\n\n> .+\n/, "llms.txt: name and summary");
for (const [, path] of [file("llms.txt"), file("llms-full.txt")].join("\n").matchAll(new RegExp(`\\]\\(${origin}/([^)#]*)`, "g"))) {
  assert.ok(existsSync(`${site}/${path || "index.html"}`), `llms: missing ${path}`);
}

// Changelog: one row per version in CHANGELOG.md.
const versions = [...readFileSync("../CHANGELOG.md", "utf8").matchAll(/^## (\d+\.\d+\.\d+) - (\d{4}-\d{2}-\d{2})$/gm)];
const rows = elements(find(docs.get("changelog.html"), (el) => has(el, "ds-index"))[0]);
assert.equal(rows.length, versions.length, "changelog: one row per version");
rows.forEach((row, i) => {
  assert.equal(find(row, (el) => el.tag === "time")[0].attrs.datetime, versions[i][2]);
  assert.equal(text(find(row, (el) => el.tag === "h2")[0]), `Version ${versions[i][1]}`);
});

console.log(`Site verified: ${pages.length} pages, ${links} local links, ${rows.length} changelog versions.`);
