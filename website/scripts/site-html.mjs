// A minimal HTML tree for the pages build-site.mjs writes, and their text as Markdown.
// Shared by build-site.mjs (llms.txt and the .md copy of each page) and check-site.mjs.
import assert from "node:assert/strict";

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
export function parse(html) {
  const root = { tag: "#root", attrs: {}, children: [], parent: null };
  let node = root;
  const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<(script|style)\b([^>]*)>([\s\S]*?)<\/\1>|<(\/?)([a-zA-Z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)/gi;
  const attributes = (text = "") =>
    Object.fromEntries([...text.matchAll(/([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)].map((m) => [m[1].toLowerCase(), m[2] ?? m[3] ?? m[4] ?? ""]));
  for (const m of html.matchAll(re)) {
    if (m[1]) node.children.push({ tag: m[1].toLowerCase(), attrs: attributes(m[2]), children: [{ text: m[3] }], parent: node });
    else if (m[5] && m[4]) {
      const tag = m[5].toLowerCase();
      let open = node;
      while (open && open.tag !== tag) open = open.parent;
      assert.ok(open, `unexpected </${tag}>`);
      node = open.parent;
    } else if (m[5]) {
      const element = { tag: m[5].toLowerCase(), attrs: attributes(m[6]), children: [], parent: node };
      node.children.push(element);
      if (!m[7] && !VOID.has(element.tag)) node = element;
    } else if (m[8]) node.children.push({ text: m[8] });
  }
  assert.equal(node, root, "unclosed elements");
  return root;
}
export const elements = (node) => (node.children ?? []).filter((child) => child.tag);
export const all = (node) => elements(node).flatMap((child) => [child, ...all(child)]);
export const text = (node) => (node.text !== undefined ? node.text : (node.children ?? []).map(text).join(""));

// ─── Markdown ───────────────────────────────────────────────────────────
// Covers the elements the templates use. Artwork, images and buttons carry no text of their own.
const SKIP = new Set(["svg", "img", "button", "script", "style"]);
const decode = (value) =>
  value.replace(/&(amp|lt|gt|quot|#39);/g, (_, name) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" })[name]);

export function markdown(root, base) {
  const inline = (node) => {
    if (node.text !== undefined) return decode(node.text).replace(/\s+/g, " ");
    if (SKIP.has(node.tag)) return "";
    const inner = node.children.map(inline).join("");
    if (node.tag === "strong") return `**${inner.trim()}**`;
    if (node.tag === "code") return `\`${inner}\``;
    if (node.tag === "a" && node.attrs.href) return `[${inner.trim()}](${new URL(node.attrs.href, base)})`;
    return inner;
  };
  const line = (node) => inline(node).trim();
  const item = (li) => {
    const parts = elements(li).filter((el) => !SKIP.has(el.tag));
    const heading = parts.find((el) => /^h[1-6]$/.test(el.tag));
    if (heading) return `**${line(heading)}.** ${parts.filter((el) => el !== heading).map(line).join(" ")}`.trim();
    // A row of bare spans is a name and its value.
    if (parts.length > 1 && parts.every((el) => el.tag === "span") && !li.children.some((child) => child.text?.trim())) return parts.map(line).join(": ");
    return line(li);
  };
  const row = (tr) => `| ${elements(tr).map(line).join(" | ")} |`;
  const block = (node) => {
    if (SKIP.has(node.tag)) return [];
    if (/^h[1-6]$/.test(node.tag)) return [`${"#".repeat(Number(node.tag[1]))} ${line(node)}`];
    if (node.tag === "ul" || node.tag === "ol") {
      return [elements(node).map((li, i) => `${node.tag === "ol" ? `${i + 1}.` : "-"} ${item(li)}`).join("\n")];
    }
    if (node.tag === "table") {
      const rows = all(node).filter((el) => el.tag === "tr");
      return [[row(rows[0]), `|${" --- |".repeat(elements(rows[0]).length)}`, ...rows.slice(1).map(row)].join("\n")];
    }
    if (node.tag === "pre") return [`\`\`\`\n${decode(text(node)).trim()}\n\`\`\``];
    // A row of links alone, such as the download and docs buttons, reads as a list of choices.
    const links = elements(node).filter((el) => !SKIP.has(el.tag));
    if (node.tag === "p" && links.length > 1 && links.every((el) => el.tag === "a") && !node.children.some((child) => child.text?.trim())) return [links.map(line).join(" · ")];
    if (["p", "span", "a", "time"].includes(node.tag)) return line(node) ? [line(node)] : [];
    return elements(node).flatMap(block);
  };
  return block(root).join("\n\n");
}
