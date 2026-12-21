/* PoloPrompt — static pre-render step.

   The site's content lives in the database, mirrored in the repo by the
   assets/js/*-data.js files that seed it. Those files are the build input
   here: this script bakes the same content the front-end JavaScript would
   render into the HTML itself, so crawlers, AdSense reviewers, and anyone
   without JavaScript see the real content instead of an empty container.

   The existing JS still runs and hydrates on top for search, filtering, and
   pagination — the markup generated here matches what those scripts produce,
   so nothing visibly shifts when they take over.

   Run it whenever the data files change (i.e. alongside `npm run seed`):
     npm run prerender
*/
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "..");
const SITE_URL = "https://poloprompt.com";
const OG_IMAGE = SITE_URL + "/assets/img/og-image.png";

function loadGlobalsFromScript(filePath, globalNames) {
  const code = fs.readFileSync(filePath, "utf8");
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  const result = {};
  globalNames.forEach((name) => {
    result[name] = sandbox[name];
  });
  return result;
}

function escapeHtml(str) {
  return String(str == null ? "" : str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeRe(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/* Writes `inner` into the element with the given id, wrapped in comment
   markers so re-runs replace cleanly instead of nesting. */
function fillContainer(html, id, inner) {
  const start = "<!--PRERENDER:" + id + "-->";
  const end = "<!--/PRERENDER:" + id + "-->";
  const markerRe = new RegExp(escapeRe(start) + "[\\s\\S]*?" + escapeRe(end));
  if (markerRe.test(html)) {
    return html.replace(markerRe, start + inner + end);
  }
  const emptyRe = new RegExp('(<div[^>]*id="' + id + '"[^>]*>)\\s*(<\\/div>)');
  if (!emptyRe.test(html)) return null;
  return html.replace(emptyRe, "$1" + start + inner + end + "$2");
}

/* ---------- card markup (mirrors the front-end JS renderers) ---------- */

let PROMPT_EXAMPLES = {};

/* Mirrors exampleHtml() in assets/js/library.js. */
function exampleHtml(id) {
  const ex = PROMPT_EXAMPLES[id];
  if (!ex) return "";
  return (
    '<details class="prompt-example"><summary>See our test run</summary>' +
      '<p class="muted">One unedited reply from ' + escapeHtml(ex.model) + ", " + escapeHtml(ex.tested) +
        ". The sample business is made up.</p>" +
      "<h4>What we noticed</h4><ul>" + ex.notes.map((n) => "<li>" + escapeHtml(n) + "</li>").join("") + "</ul>" +
      '<h4>Details we filled in</h4><pre class="output-block">' + escapeHtml(ex.input) + "</pre>" +
      '<h4>Reply</h4><pre class="output-block">' + escapeHtml(ex.output) + "</pre>" +
    "</details>"
  );
}

function promptCardHtml(item) {
  const tagsHtml = (item.tags || [])
    .map((t) => '<span class="badge">' + escapeHtml(t) + "</span>")
    .join(" ");
  return (
    '<div class="card prompt-card" data-id="' + escapeHtml(item.id) + '">' +
      '<div class="icon">💡</div>' +
      '<span class="badge" style="margin-bottom:8px">' + escapeHtml(item.category) + "</span>" +
      "<h3>" + escapeHtml(item.title) + "</h3>" +
      "<p>" + escapeHtml(item.description) + "</p>" +
      '<div style="margin:10px 0">' + tagsHtml + "</div>" +
      '<button type="button" class="btn btn-secondary btn-block toggle-prompt-btn" data-target="prompt-body-' +
        escapeHtml(item.id) + '">View &amp; Copy Prompt</button>' +
      '<div class="output-wrap prompt-body" id="prompt-body-' + escapeHtml(item.id) + '" hidden>' +
        '<div class="output-head">' +
          "<h3>Full Prompt</h3>" +
          '<button class="btn btn-copy" data-copy-target="#prompt-text-' + escapeHtml(item.id) +
            '">Copy to Clipboard</button>' +
        "</div>" +
        '<pre class="output-block" id="prompt-text-' + escapeHtml(item.id) + '">' +
          escapeHtml(item.prompt) + "</pre>" +
      "</div>" +
      exampleHtml(item.id) +
    "</div>"
  );
}

function blogCardHtml(post) {
  return (
    '<a class="card" href="/blog/' + encodeURIComponent(post.slug) + '">' +
      '<span class="badge" style="margin-bottom:10px">' + escapeHtml(post.badge) + "</span>" +
      "<h3>" + escapeHtml(post.title) + "</h3>" +
      "<p>" + escapeHtml(post.description) + "</p>" +
      '<p class="muted" style="font-size:.8rem;margin-top:10px">' + post.read_minutes + " min read</p>" +
    "</a>"
  );
}

/* Mirrors TILE_GRADIENTS/tileGradient() in assets/js/image-trends.js — both
   renderers must emit identical markup so hydration doesn't repaint the card. */
const TILE_GRADIENTS = [
  ["#4f46e5", "#7c3aed"], ["#0ea5e9", "#2563eb"], ["#0d9488", "#0f766e"],
  ["#db2777", "#9d174d"], ["#ea580c", "#c2410c"], ["#7c3aed", "#a21caf"],
  ["#059669", "#047857"], ["#475569", "#1e293b"], ["#b45309", "#78350f"],
  ["#be123c", "#881337"]
];

function tileGradient(id) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 100000;
  const pair = TILE_GRADIENTS[h % TILE_GRADIENTS.length];
  return "linear-gradient(135deg," + pair[0] + "," + pair[1] + ")";
}

function thumbHtml(item) {
  if (item.image_url) {
    return (
      '<div class="image-trend-thumb">' +
        '<span class="image-trend-badge">Image Trend</span>' +
        '<img src="' + escapeHtml(item.image_url) + '" alt="' + escapeHtml(item.theme) +
          ' style illustration" width="800" height="600" loading="lazy">' +
      "</div>"
    );
  }
  return (
    '<div class="image-trend-thumb image-trend-thumb--tile" style="background:' +
      tileGradient(item.id) + '">' +
      '<span class="image-trend-badge">Image Trend</span>' +
      '<span class="image-trend-tile-label">' + escapeHtml(item.theme) + "</span>" +
    "</div>"
  );
}

function imageTrendCardHtml(item) {
  const tagsHtml = (item.tags || [])
    .map((t) => '<span class="badge">' + escapeHtml(t) + "</span>")
    .join("");
  return (
    '<div class="card image-trend-card" data-id="' + escapeHtml(item.id) + '">' +
      thumbHtml(item) +
      "<h3>" + escapeHtml(item.theme) + "</h3>" +
      '<p class="image-trend-snippet">' + escapeHtml(item.description) + "</p>" +
      '<div class="image-trend-tags">' + tagsHtml + "</div>" +
      '<button type="button" class="btn btn-secondary btn-block toggle-prompt-btn" data-target="trend-body-' +
        escapeHtml(item.id) + '">View &amp; Copy Prompt</button>' +
      '<div class="output-wrap prompt-body" id="trend-body-' + escapeHtml(item.id) + '" hidden>' +
        '<div class="output-head">' +
          "<h3>Prompt</h3>" +
          '<button class="btn btn-copy" data-copy-target="#trend-text-' + escapeHtml(item.id) +
            '">Copy to Clipboard</button>' +
        "</div>" +
        '<pre class="output-block" id="trend-text-' + escapeHtml(item.id) + '">' +
          escapeHtml(item.prompt) + "</pre>" +
      "</div>" +
    "</div>"
  );
}

/* The homepage shows only a teaser — tile, name, description — with no prompt
   text, so it isn't a near-duplicate of the Image Library page. */
function imageTrendTeaserHtml(item) {
  const tagsHtml = (item.tags || [])
    .map((t) => '<span class="badge">' + escapeHtml(t) + "</span>")
    .join("");
  return (
    '<a class="card image-trend-card" href="/image-library">' +
      thumbHtml(item) +
      "<h3>" + escapeHtml(item.theme) + "</h3>" +
      '<p class="image-trend-snippet">' + escapeHtml(item.description) + "</p>" +
      '<div class="image-trend-tags">' + tagsHtml + "</div>" +
    "</a>"
  );
}

/* ---------- related-prompt matching (mirrors blog-post.js) ---------- */

const STOPWORDS = {
  the: 1, and: 1, for: 1, that: 1, your: 1, you: 1, with: 1, into: 1, from: 1,
  this: 1, are: 1, have: 1, prompt: 1, prompts: 1, write: 1, writing: 1, ai: 1,
  generator: 1, generators: 1, tool: 1, tools: 1, free: 1, how: 1, what: 1,
  use: 1, using: 1, like: 1, one: 1, sound: 1, sounds: 1, else: 1, everyone: 1,
  make: 1
};

function tokenize(str) {
  return ((str || "").toLowerCase().match(/[a-z0-9]+/g) || []).filter(
    (t) => t.length > 3 && !STOPWORDS[t]
  );
}

function relatedPrompts(post, library) {
  const postTokens = tokenize(post.title + " " + post.badge + " " + post.description);
  return library
    .map((p) => {
      const set = {};
      tokenize(p.category + " " + p.title + " " + (p.tags || []).join(" ")).forEach((t) => {
        set[t] = true;
      });
      let score = 0;
      postTokens.forEach((t) => {
        if (set[t]) score++;
      });
      return { prompt: p, score };
    })
    .filter((s) => s.score >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((s) => s.prompt);
}

function relatedPromptCardHtml(item) {
  const url =
    "/library?category=" + encodeURIComponent(item.category) + "&q=" + encodeURIComponent(item.title);
  return (
    '<a class="card" href="' + url + '">' +
      '<span class="badge" style="margin-bottom:8px">' + escapeHtml(item.category) + "</span>" +
      "<h3>" + escapeHtml(item.title) + "</h3>" +
      "<p>" + escapeHtml(item.description) + "</p>" +
    "</a>"
  );
}

/* ---------- page builders ---------- */

function writeIfChanged(filePath, html, label) {
  const existing = fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8") : null;
  if (existing === html) {
    console.log("  unchanged: " + label);
    return false;
  }
  fs.writeFileSync(filePath, html, "utf8");
  console.log("  wrote: " + label);
  return true;
}

function prerenderGrid(relPath, containerId, cardsHtml) {
  const filePath = path.join(ROOT, relPath);
  const html = fs.readFileSync(filePath, "utf8");
  const filled = fillContainer(html, containerId, cardsHtml);
  if (filled === null) {
    throw new Error(
      "Could not find an empty <div id=\"" + containerId + "\"> or existing markers in " + relPath
    );
  }
  writeIfChanged(filePath, filled, relPath + " (#" + containerId + ")");
}

/* scripts/author.json holds the real person behind the site. While "name" is
   empty no byline is shown; fill it in and re-run to add it everywhere. */
const AUTHOR = JSON.parse(fs.readFileSync(path.join(__dirname, "author.json"), "utf8"));

function authorSchema() {
  if (!AUTHOR.name) return { "@type": "Organization", name: "PoloPrompt", url: SITE_URL + "/" };
  const person = { "@type": "Person", name: AUTHOR.name, url: AUTHOR.url || SITE_URL + "/about" };
  if (AUTHOR.bio) person.description = AUTHOR.bio;
  return person;
}

function formatDate(iso) {
  return new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", {
    year: "numeric", month: "long", day: "numeric", timeZone: "UTC"
  });
}

function bylineHtml(post) {
  const parts = [];
  if (AUTHOR.name) parts.push('By <a href="/about" rel="author">' + escapeHtml(AUTHOR.name) + "</a>");
  parts.push("Published " + formatDate(post.published_at));
  if (post.updated_at && post.updated_at !== post.published_at) parts.push("Updated " + formatDate(post.updated_at));
  return '<p class="post-byline">' + parts.join(" · ") + "</p>";
}

function authorBoxHtml() {
  if (!AUTHOR.name || !AUTHOR.bio) return "";
  return '<div class="author-box"><strong>' + escapeHtml(AUTHOR.name) + "</strong><p>" + escapeHtml(AUTHOR.bio) + "</p></div>";
}

function articleSchema(post) {
  const url = SITE_URL + "/blog/" + post.slug;
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Article",
    headline: post.title,
    description: post.description,
    url: url,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    image: OG_IMAGE,
    datePublished: post.published_at,
    dateModified: post.updated_at || post.published_at,
    author: authorSchema(),
    publisher: { "@type": "Organization", name: "PoloPrompt", url: SITE_URL + "/" }
  });
}

function breadcrumbSchema(post) {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL + "/" },
      { "@type": "ListItem", position: 2, name: "Blog", item: SITE_URL + "/blog" },
      { "@type": "ListItem", position: 3, name: post.title, item: SITE_URL + "/blog/" + post.slug }
    ]
  });
}

/* Open Graph / Twitter tags in the template carry placeholder values; swap in
   this post's title, description, and URL so shared links preview correctly. */
function fillSocialMeta(html, post, url) {
  const set = (attr, name, value) => html.replace(
    new RegExp('<meta ' + attr + '="' + name + '" content="[^"]*">'),
    '<meta ' + attr + '="' + name + '" content="' + escapeHtml(value) + '">'
  );
  html = set("property", "og:title", post.title);
  html = set("property", "og:description", post.description);
  html = set("property", "og:url", url);
  html = set("name", "twitter:title", post.title);
  html = set("name", "twitter:description", post.description);
  return html;
}

function prerenderBlogPosts(posts, library) {
  const template = fs.readFileSync(path.join(ROOT, "blog", "post.html"), "utf8");

  posts.forEach((post) => {
    let html = template;
    const url = SITE_URL + "/blog/" + post.slug;

    html = html.replace(
      /<title id="post-title-tag">[\s\S]*?<\/title>/,
      '<title id="post-title-tag">' + escapeHtml(post.title) + " | PoloPrompt</title>"
    );
    html = html.replace(
      /<meta name="description" id="post-meta-description"[^>]*>/,
      '<meta name="description" id="post-meta-description" content="' +
        escapeHtml(post.description) + '">'
    );
    html = html.replace(
      /<link rel="canonical" id="post-canonical"[^>]*>/,
      '<link rel="canonical" id="post-canonical" href="' + url + '">'
    );
    // The bare template is noindex; real articles are not.
    html = html.replace('content="noindex"', 'content="index, follow, max-image-preview:large"');
    html = fillSocialMeta(html, post, url);
    html = html.replace(
      /<span id="post-breadcrumb-title">[\s\S]*?<\/span>/,
      '<span id="post-breadcrumb-title">' + escapeHtml(post.title) + "</span>"
    );
    html = html.replace(
      /<\/head>/,
      '<script type="application/ld+json">\n' + articleSchema(post) + "\n</script>\n" +
        '<script type="application/ld+json">\n' + breadcrumbSchema(post) + "\n</script>\n</head>"
    );
    html = html.replace(
      /<div class="container prose" id="post-body">[\s\S]*?<\/div>\s*<\/section>/,
      '<div class="container prose" id="post-body" data-prerendered="1">' +
        "<h1>" + escapeHtml(post.title) + "</h1>" +
        bylineHtml(post) +
        post.content_html.replace(/\r\n/g, "\n") +
        authorBoxHtml() +
      "</div>\n  </section>"
    );

    const related = relatedPrompts(post, library);
    if (related.length) {
      html = html.replace(
        /<section id="related-prompts-section" hidden>/,
        '<section id="related-prompts-section">'
      );
      const filled = fillContainer(
        html,
        "related-prompts-grid",
        related.map(relatedPromptCardHtml).join("")
      );
      if (filled !== null) html = filled;
    }

    writeIfChanged(path.join(ROOT, "blog", post.slug + ".html"), html, "blog/" + post.slug + ".html");
  });
}

/* Read straight from the markup so this can't drift from the data-teaser
   attribute that the front-end JS reads at runtime. */
function teaserCountFor(relPath) {
  const html = fs.readFileSync(path.join(ROOT, relPath), "utf8");
  const m = html.match(/id="image-trends-grid"[^>]*data-teaser="(\d+)"/);
  return m ? parseInt(m[1], 10) : 0;
}

function main() {
  const dataDir = path.join(ROOT, "assets", "js");
  const { PROMPT_LIBRARY } = loadGlobalsFromScript(
    path.join(dataDir, "prompt-library-data.js"),
    ["PROMPT_LIBRARY"]
  );
  PROMPT_EXAMPLES = loadGlobalsFromScript(
    path.join(dataDir, "prompt-examples-data.js"),
    ["PROMPT_EXAMPLES"]
  ).PROMPT_EXAMPLES;
  const { BLOG_POSTS } = loadGlobalsFromScript(path.join(dataDir, "blog-data.js"), ["BLOG_POSTS"]);
  const { IMAGE_TRENDS } = loadGlobalsFromScript(
    path.join(dataDir, "image-trends-data.js"),
    ["IMAGE_TRENDS"]
  );

  const posts = BLOG_POSTS.slice().sort((a, b) =>
    String(b.published_at).localeCompare(String(a.published_at))
  );

  console.log(
    "Pre-rendering " + PROMPT_LIBRARY.length + " prompts, " + posts.length + " posts, " +
    IMAGE_TRENDS.length + " image styles..."
  );

  prerenderGrid("library.html", "library-grid", PROMPT_LIBRARY.map(promptCardHtml).join(""));
  prerenderGrid("blog.html", "blog-grid", posts.map(blogCardHtml).join(""));
  prerenderGrid(
    "image-library.html",
    "image-trends-grid",
    IMAGE_TRENDS.map(imageTrendCardHtml).join("")
  );
  const teaser = teaserCountFor("index.html");
  prerenderGrid(
    "index.html",
    "image-trends-grid",
    IMAGE_TRENDS.slice(0, teaser || IMAGE_TRENDS.length)
      .map(teaser ? imageTrendTeaserHtml : imageTrendCardHtml)
      .join("")
  );

  prerenderBlogPosts(posts, PROMPT_LIBRARY);

  const aboutPath = path.join(ROOT, "about.html");
  const about = fillContainer(fs.readFileSync(aboutPath, "utf8"), "about-author", authorBoxHtml());
  if (about === null) throw new Error("about.html is missing #about-author");
  writeIfChanged(aboutPath, about, "about.html (#about-author)");

  console.log("Pre-render complete.");
}

main();
