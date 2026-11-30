import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const publicPages = ["", "about", "visit", "worship", "ministries", "missions", "get-involved", "events", "contact", "give"];
test("Every indexable public page declares unique metadata", () => {
 const titles = new Set();
 for (const page of publicPages) {
   const file = read("src/app/" + (page ? page + "/" : "") + "page.tsx");
   assert.match(file, /export const metadata/);
   const title = file.match(/title:\s*"([^"]+)"/)?.[1];
   assert.ok(title, page + " is missing a title");
   assert.ok(!titles.has(title), "Duplicate title " + title);
   titles.add(title);
 }
});
test("Sitemap and robots exclude staff and admin", () => {
 const sitemap = read("src/app/sitemap.ts");
 const robots = read("src/app/robots.ts");
 assert.match(sitemap, /\/get-involved/);
 assert.doesNotMatch(sitemap, /"\/admin"/);
 assert.doesNotMatch(sitemap, /"\/staff"/);
 assert.match(robots, /\/admin\//);
});
test("Keyboard skip link and mobile disclosure attributes", () => {
 const layout = read("src/app/layout.tsx");
 const header = read("src/components/layout/site-header.tsx");
 assert.match(layout, /href="#main-content"/);
 assert.match(layout, /id="main-content"/);
 assert.match(header, /aria-controls="site-mobile-navigation"/);
 assert.match(header, /aria-expanded=/);
 assert.match(header, /Escape/);
});
test("Giving questions route to contact, not visit", () => {
 const giving = read("src/app/give/page.tsx");
 assert.match(giving, /href="\/contact" variant="light">Ask About Giving/);
});
