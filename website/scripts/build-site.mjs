// Build the GitHub Pages site from website/ into _site/.
// Pages follow @hugocxl/design, with Stroke icons
// from @hugocxl/icons and vectors from @hugocxl/vectors (npm devDependencies).
// It also writes what search engines and AI assistants read: the head's canonical, social and
// JSON-LD tags, robots.txt, sitemap.xml, llms.txt, llms-full.txt and a Markdown copy of each page.
// Run from website/ after npm ci: npm run build:site
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { design, designFiles, icon, vector } from "./site-artwork.mjs";
import { all, markdown, parse } from "./site-html.mjs";

const out = "_site";
const read = (path) => readFileSync(path, "utf8");
const escape = (text) =>
  String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// ─── Changelog: CHANGELOG.md is the version source ─────────────────────
const releases = [];
for (const line of read("../CHANGELOG.md").split("\n")) {
  const heading = line.match(/^## (\d+\.\d+\.\d+) - (\d{4}-\d{2}-\d{2})$/);
  const group = line.match(/^### (\w+)$/);
  const groups = releases.at(-1)?.groups;
  if (heading) releases.push({ version: heading[1], date: heading[2], groups: [] });
  else if (group && groups) groups.push({ name: group[1], entries: [] });
  else if (line.startsWith("- ") && groups) {
    if (!groups.length) groups.push({ name: "", entries: [] });
    groups.at(-1).entries.push(line.slice(2));
  } else if (/^ {2}\S/.test(line) && groups?.at(-1)?.entries.length) {
    const entries = groups.at(-1).entries;
    entries.push(`${entries.pop()} ${line.trim()}`);
  }
}
if (!releases.length) throw new Error("CHANGELOG.md has no versions");

const inline = (text) =>
  escape(text)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>');
const day = (iso) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
// The versions follow the page's h1 with no h2 between, so each one is an h2.
const changelog = [
  '      <ol class="ds-index">',
  ...releases.map(
    (release) =>
      `        <li id="v${release.version}"><span class="ds-label"><time datetime="${release.date}">${day(release.date)}</time></span><h2>Version ${release.version}</h2>${release.groups
        .map((group) => `<p>${group.name ? `<strong>${escape(group.name)}.</strong> ` : ""}${group.entries.map(inline).join(" ")}</p>`)
        .join("")}</li>`,
  ),
  "      </ol>",
].join("\n");

// ─── Artwork the templates name, from the packages ──────────────────────
const templates = [
  ...readdirSync(".").filter((name) => name.endsWith(".html")),
  ...readdirSync("partials").map((name) => `partials/${name}`),
];
const artwork = async (kind, markup) => {
  const names = new Set(templates.flatMap((path) => [...read(path).matchAll(new RegExp(`\\{\\{${kind} ([\\w-]+)\\}\\}`, "g"))].map((m) => m[1])));
  return new Map(await Promise.all([...names].map(async (name) => [name, await markup(name)])));
};
const icons = await artwork("icon", icon);
const vectors = await artwork("vector", vector);

// ─── What each page says about itself ───────────────────────────────────
// Every fact here restates the pages, the README, the LICENSE or CHANGELOG.md.
const origin = "https://snapshot.hugocxl.com";
const repository = "https://github.com/hugocxl/snapshot";
const pages = ["index.html", "docs.html", "changelog.html"];
const headOf = (page) => Object.fromEntries([...read(page).match(/\{\{head ([^}]*)\}\}/)[1].matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const urlOf = (page) => `${origin}/${headOf(page).canonical}`;
const latest = releases[0];
const social = { image: `${origin}/og.png`, alt: "Snapshot. Capture your screen with both Command keys and paste it into your tools." };
const author = { "@type": "Person", "@id": "https://hugocxl.com/#person", name: "Hugo Corta", url: "https://hugocxl.com/", sameAs: ["https://github.com/hugocxl", "https://www.npmjs.com/~hugocxl"] };
const app = { "@id": `${origin}/#app` };
const crumbs = (page, name) => ({
  "@type": "BreadcrumbList",
  itemListElement: [["Snapshot", `${origin}/`], [name, urlOf(page)]].map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })),
});
const graphs = {
  "index.html": ({ description }) => [
    { "@type": "WebSite", "@id": `${origin}/#website`, url: `${origin}/`, name: "Snapshot", description, inLanguage: "en", publisher: { "@id": author["@id"] } },
    {
      "@type": "SoftwareApplication",
      ...app,
      name: "Snapshot",
      description,
      url: `${origin}/`,
      image: `${origin}/icon.png`,
      screenshot: `${origin}/assets/pictures/hero-light-2600.webp`,
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "macOS 14 or later",
      processorRequirements: "Apple silicon or Intel",
      softwareVersion: latest.version,
      dateModified: latest.date,
      releaseNotes: urlOf("changelog.html"),
      softwareHelp: { "@type": "CreativeWork", url: urlOf("docs.html") },
      downloadUrl: `${repository}/releases`,
      sameAs: repository,
      license: `${repository}/blob/main/LICENSE`,
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      author: { "@id": author["@id"] },
    },
    author,
  ],
  "docs.html": ({ description }) => [
    { "@type": "TechArticle", "@id": `${urlOf("docs.html")}#article`, headline: "Using Snapshot", description, url: urlOf("docs.html"), mainEntityOfPage: urlOf("docs.html"), inLanguage: "en", image: social.image, dateModified: latest.date, about: app, author, publisher: { "@id": author["@id"] } },
    crumbs("docs.html", "Docs"),
  ],
  "changelog.html": ({ description }) => [
    { "@type": "WebPage", "@id": `${urlOf("changelog.html")}#page`, name: "Snapshot changelog", description, url: urlOf("changelog.html"), inLanguage: "en", dateModified: latest.date, about: app, isPartOf: { "@id": `${origin}/#website` } },
    crumbs("changelog.html", "Changelog"),
  ],
};
function meta(page) {
  // The 404 page is served at any path, so its links resolve from the root.
  if (!pages.includes(page)) return '  <base href="/">\n  <meta name="robots" content="noindex">';
  const { title, description } = headOf(page);
  const jsonld = JSON.stringify({ "@context": "https://schema.org", "@graph": graphs[page]({ description }) }).replace(/</g, "\\u003c");
  const tag = (key, name, content) => `  <meta ${key}="${name}" content="${escape(content)}">`;
  return [
    `  <link rel="canonical" href="${urlOf(page)}">`,
    `  <link rel="alternate" type="text/markdown" href="${page}.md">`,
    '  <link rel="sitemap" type="application/xml" href="sitemap.xml">',
    tag("property", "og:type", "website"),
    tag("property", "og:site_name", "Snapshot"),
    tag("property", "og:locale", "en_US"),
    tag("property", "og:title", title),
    tag("property", "og:description", description),
    tag("property", "og:url", urlOf(page)),
    tag("property", "og:image", social.image),
    tag("property", "og:image:type", "image/png"),
    tag("property", "og:image:width", 1200),
    tag("property", "og:image:height", 630),
    tag("property", "og:image:alt", social.alt),
    tag("name", "twitter:card", "summary_large_image"),
    tag("name", "twitter:site", "@hugocxl"),
    tag("name", "twitter:creator", "@hugocxl"),
    tag("name", "twitter:title", title),
    tag("name", "twitter:description", description),
    tag("name", "twitter:image", social.image),
    tag("name", "twitter:image:alt", social.alt),
    `  <script type="application/ld+json">${jsonld}</script>`,
  ].join("\n");
}

// ─── Pictures ───────────────────────────────────────────────────────────
// {{picture NAME WxH widths="…" sizes="…" alt="…" [eager]}}: a figure with the picture's light
// and dark files from assets/pictures/ (scripts/pictures.sh), each shown in its own theme by
// @hugocxl/design's data-theme-only. Only an eager picture's light file loads with the page.
const picture = (_, name, width, height, widths, sizes, alt, eager) => {
  const img = (theme) => {
    const files = widths.split(" ").map((w) => `assets/pictures/${name}-${theme}-${w}.webp ${w}w`);
    const loading = eager && theme === "light" ? 'fetchpriority="high"' : 'loading="lazy"';
    return `<img data-theme-only="${theme}" src="${files.at(-1).split(" ")[0]}" srcset="${files.join(", ")}" sizes="${sizes}" width="${width}" height="${height}" alt="${escape(alt)}" ${loading}>`;
  };
  return `<figure>${img("light")}${img("dark")}</figure>`;
};

// ─── Templates ──────────────────────────────────────────────────────────
const partial = (name) => read(`partials/${name}.html`).replace(/\n$/, "");
function render(template, values, page) {
  const html = template
    .replace(/\{\{head [^}]*\}\}/, () => partial("head").replace(/\{\{(\w+)\}\}/g, (_, key) => (key === "meta" ? meta(page) : (headOf(page)[key] ?? ""))))
    .replace("{{masthead}}", partial("masthead").replace(`<a href="${page}">`, `<a href="${page}" aria-current="page">`))
    .replace("{{footer}}", partial("footer"))
    .replace(/\{\{picture ([\w-]+) (\d+)x(\d+) widths="([^"]*)" sizes="([^"]*)" alt="([^"]*)"( eager)?\}\}/g, picture)
    .replace(/\{\{icon ([\w-]+)\}\}/g, (_, name) => icons.get(name))
    .replace(/\{\{vector ([\w-]+)\}\}/g, (_, name) => vectors.get(name))
    .replace(/\{\{([\w-]+)\}\}/g, (match, key) => (key in values ? values[key] : match));
  const unknown = html.match(/\{\{[^}]*\}\}/);
  if (unknown) throw new Error(`Unknown template value ${unknown[0]}`);
  return html;
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
mkdirSync(`${out}/design`);
for (const file of designFiles) cpSync(join(design, file), `${out}/design/${file}`);
cpSync("../media/icon.png", `${out}/icon.png`);

cpSync("assets", `${out}/assets`, { recursive: true });
cpSync("og.png", `${out}/og.png`);
writeFileSync(
  `${out}/site.webmanifest`,
  `${JSON.stringify({ name: "Snapshot", short_name: "Snapshot", description: headOf("index.html").description, start_url: "/", display: "browser", background_color: "#ffffff", theme_color: "#ffffff", icons: [{ src: "icon.png", sizes: "512x512", type: "image/png" }] }, null, 2)}\n`,
);

const values = { version: latest.version, changelog };
const main = (html) => all(parse(html)).find((el) => el.tag === "main");
const text = new Map();
for (const page of [...pages, "404.html"]) {
  writeFileSync(`${out}/${page}`, render(read(page), values, page));
  if (!pages.includes(page)) continue;
  // The Markdown copy of the changelog lists the versions as CHANGELOG.md does.
  const versions = releases.map((release) =>
    [`## ${release.version} - ${release.date}`, ...release.groups.flatMap((group) => [...(group.name ? [`### ${group.name}`] : []), group.entries.map((entry) => `- ${entry}`).join("\n")])].join("\n\n"),
  );
  const body = page === "changelog.html" ? [markdown(main(render(read(page), { ...values, changelog: "" }, page)), urlOf(page)), ...versions].join("\n\n") : markdown(main(render(read(page), values, page)), urlOf(page));
  text.set(page, body);
  writeFileSync(`${out}/${page}.md`, `${body}\n`);
}

// ─── For crawlers and assistants ────────────────────────────────────────
// Every crawler is welcome, training included. The named agents are listed so the choice is
// explicit and easy to narrow.
const agents = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot-Extended", "CCBot", "Bingbot", "Amazonbot", "meta-externalagent", "DuckAssistBot", "MistralAI-User"];
writeFileSync(`${out}/robots.txt`, ["User-agent: *", "Allow: /", "", ...agents.map((agent) => `User-agent: ${agent}`), "Allow: /", "", `Sitemap: ${origin}/sitemap.xml`, ""].join("\n"));
writeFileSync(
  `${out}/sitemap.xml`,
  ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...pages.map((page) => `  <url><loc>${urlOf(page)}</loc><lastmod>${latest.date}</lastmod></url>`), "</urlset>", ""].join("\n"),
);
const names = { "index.html": "Home", "docs.html": "Docs", "changelog.html": "Changelog" };
const summary = `> ${headOf("index.html").description}`;
const facts = `Snapshot is free and open source under the MIT license, made by Hugo Corta. Version ${latest.version} was released on ${latest.date}. It needs macOS 14 or later and runs natively on Apple silicon and Intel. It captures a whole display and does not offer region selection or annotation.`;
writeFileSync(
  `${out}/llms.txt`,
  [
    "# Snapshot",
    summary,
    facts,
    "## Pages",
    pages.map((page) => `- [${names[page]}](${origin}/${page}.md): ${headOf(page).description}`).join("\n"),
    "## Source",
    [`- [Releases](${repository}/releases): Download the universal ZIP for macOS.`, `- [Source code](${repository}): The Swift and AppKit source on GitHub.`, `- [License](${repository}/blob/main/LICENSE): The MIT license.`].join("\n"),
    "## Optional",
    `- [Full text](${origin}/llms-full.txt): Every page of this site in one Markdown file.`,
    "",
  ].join("\n\n").replace(/\n\n$/, "\n"),
);
writeFileSync(`${out}/llms-full.txt`, ["# Snapshot", summary, facts, ...pages.map((page) => `---\n\nSource: ${urlOf(page)}\n\n${text.get(page)}`), ""].join("\n\n").replace(/\n\n$/, "\n"));
writeFileSync(`${out}/.nojekyll`, "");
console.log(`Built the Snapshot site for version ${latest.version} with ${releases.length} changelog entries.`);
