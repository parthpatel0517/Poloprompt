/* PoloPrompt — prompt library browse/search/filter logic.
   Loads once from the backend API (if API_BASE is set) with automatic fallback to the
   bundled PROMPT_LIBRARY (prompt-library-data.js) if the API is unreachable or unset —
   then all searching/filtering happens locally against that in-memory list, so typing
   in the search box never waits on a network request. */
(function () {
  "use strict";

  /* Content ships with the site. The database copy lagged behind it and replaced
     newer pages with older ones, so it is no longer read here. */
  var API_BASE = "";
  var PAGE_SIZE = 12;

  var state = { query: "", category: "All", page: 1 };
  var library = [];
  var grid, searchInput, categoryBar, resultsCount, emptyState, pagination;

  function loadLibrary() {
    if (!API_BASE) return Promise.resolve(PROMPT_LIBRARY);
    return fetch(API_BASE + "/api/prompts")
      .then(function (res) {
        if (!res.ok) throw new Error("Request failed");
        return res.json();
      })
      .catch(function () {
        return PROMPT_LIBRARY;
      });
  }

  function loadBlogPosts() {
    if (!API_BASE) return Promise.resolve((typeof BLOG_POSTS !== "undefined" ? BLOG_POSTS : []).slice().sort(function (a, b) {
      return String(b.published_at).localeCompare(String(a.published_at));
    }));
    return fetch(API_BASE + "/api/blog-posts")
      .then(function (res) {
        if (!res.ok) throw new Error("Request failed");
        return res.json();
      })
      .catch(function () {
        return typeof BLOG_POSTS !== "undefined" ? BLOG_POSTS : [];
      });
  }

  function escapeHtmlBlog(str) {
    var div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  function renderRelatedBlogWidget() {
    var section = document.getElementById("library-related-blog-section");
    var grid = document.getElementById("library-related-blog-grid");
    if (!section || !grid) return;

    loadBlogPosts().then(function (posts) {
      var latest = posts.slice(0, 3);
      if (!latest.length) return;
      grid.innerHTML = latest.map(function (post) {
        return (
          "<a class=\"card\" href=\"/blog/" + encodeURIComponent(post.slug) + "\">" +
            "<span class=\"badge\" style=\"margin-bottom:8px\">" + escapeHtmlBlog(post.badge) + "</span>" +
            "<h3>" + escapeHtmlBlog(post.title) + "</h3>" +
            "<p>" + escapeHtmlBlog(post.description) + "</p>" +
          "</a>"
        );
      }).join("");
      section.hidden = false;
    });
  }

  function getCategories() {
    var set = {};
    library.forEach(function (p) { set[p.category] = true; });
    return Object.keys(set).sort();
  }

  function updateCountBadges() {
    document.querySelectorAll('[data-lib-count="prompts"]').forEach(function (el) {
      el.textContent = library.length;
    });
    document.querySelectorAll('[data-lib-count="categories"]').forEach(function (el) {
      el.textContent = getCategories().length;
    });
  }

  function matches(item) {
    var byCategory = state.category === "All" || item.category === state.category;
    if (!byCategory) return false;
    if (!state.query) return true;
    var haystack = (item.title + " " + item.description + " " + item.category + " " + item.tags.join(" ")).toLowerCase();
    return haystack.indexOf(state.query.toLowerCase()) !== -1;
  }

  function escapeHtml(str) {
    var div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  /* Mirrors exampleHtml() in scripts/prerender.js. */
  function exampleHtml(id) {
    var ex = (typeof PROMPT_EXAMPLES !== "undefined" ? PROMPT_EXAMPLES : {})[id];
    if (!ex) return "";
    return (
      "<details class=\"prompt-example\"><summary>See our test run</summary>" +
        "<p class=\"muted\">One unedited reply from " + escapeHtml(ex.model) + ", " + escapeHtml(ex.tested) + ". The sample business is made up.</p>" +
        "<h4>What we noticed</h4><ul>" + ex.notes.map(function (n) { return "<li>" + escapeHtml(n) + "</li>"; }).join("") + "</ul>" +
        "<h4>Details we filled in</h4><pre class=\"output-block\">" + escapeHtml(ex.input) + "</pre>" +
        "<h4>Reply</h4><pre class=\"output-block\">" + escapeHtml(ex.output) + "</pre>" +
      "</details>"
    );
  }

  function cardHtml(item) {
    var tagsHtml = item.tags.map(function (t) { return "<span class=\"badge\">" + escapeHtml(t) + "</span>"; }).join(" ");
    return (
      "<div class=\"card prompt-card\" data-id=\"" + item.id + "\">" +
        "<div class=\"icon\">💡</div>" +
        "<span class=\"badge\" style=\"margin-bottom:8px\">" + escapeHtml(item.category) + "</span>" +
        "<h3>" + escapeHtml(item.title) + "</h3>" +
        "<p>" + escapeHtml(item.description) + "</p>" +
        "<div style=\"margin:10px 0\">" + tagsHtml + "</div>" +
        "<button type=\"button\" class=\"btn btn-secondary btn-block toggle-prompt-btn\" data-target=\"prompt-body-" + item.id + "\">View &amp; Copy Prompt</button>" +
        "<div class=\"output-wrap prompt-body\" id=\"prompt-body-" + item.id + "\" hidden>" +
          "<div class=\"output-head\">" +
            "<h3>Full Prompt</h3>" +
            "<button class=\"btn btn-copy\" data-copy-target=\"#prompt-text-" + item.id + "\">Copy to Clipboard</button>" +
          "</div>" +
          "<pre class=\"output-block\" id=\"prompt-text-" + item.id + "\">" + escapeHtml(item.prompt) + "</pre>" +
        "</div>" +
        exampleHtml(item.id) +
      "</div>"
    );
  }

  function injectItemListSchema(data) {
    var ld = document.createElement("script");
    ld.type = "application/ld+json";
    ld.textContent = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "ItemList",
      "itemListElement": data.map(function (p, i) {
        return {
          "@type": "ListItem",
          "position": i + 1,
          "url": "https://poloprompt.com/library?category=" + encodeURIComponent(p.category),
          "name": p.title
        };
      })
    });
    document.head.appendChild(ld);
  }

  function render() {
    var filtered = library.filter(matches);
    var totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (state.page > totalPages) state.page = totalPages;
    if (state.page < 1) state.page = 1;

    var start = (state.page - 1) * PAGE_SIZE;
    var pageItems = filtered.slice(start, start + PAGE_SIZE);

    grid.innerHTML = pageItems.map(cardHtml).join("");
    resultsCount.textContent = filtered.length + (filtered.length === 1 ? " prompt found" : " prompts found");
    emptyState.hidden = filtered.length !== 0;
    renderPagination(totalPages);
  }

  function renderPagination(totalPages) {
    if (!pagination) return;
    pagination.innerHTML = PoloPagination.render(state.page, totalPages);
  }

  function buildCategoryBar() {
    var categories = ["All"].concat(getCategories());
    categoryBar.innerHTML = categories.map(function (c) {
      var active = c === state.category ? " active" : "";
      return "<button type=\"button\" class=\"btn btn-secondary category-pill" + active + "\" data-category=\"" + escapeHtml(c) + "\">" + escapeHtml(c) + "</button>";
    }).join("");
  }

  function highlightActiveCategory() {
    categoryBar.querySelectorAll(".category-pill").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-category") === state.category);
    });
  }

  function readInitialFilters() {
    var params = new URLSearchParams(window.location.search);
    var cat = params.get("category");
    var q = params.get("q");
    if (cat) state.category = cat;
    if (q) state.query = q;
  }

  function init() {
    grid = document.getElementById("library-grid");
    searchInput = document.getElementById("library-search");
    categoryBar = document.getElementById("category-bar");
    resultsCount = document.getElementById("library-results-count");
    emptyState = document.getElementById("library-empty-state");
    pagination = document.getElementById("library-pagination");

    readInitialFilters();
    if (searchInput) searchInput.value = state.query;

    loadLibrary().then(function (data) {
      library = data;
      updateCountBadges();
      if (!grid) return;
      injectItemListSchema(data);
      buildCategoryBar();
      render();
      highlightActiveCategory();
    });

    renderRelatedBlogWidget();

    if (!grid) return;

    if (searchInput) {
      var searchTrackTimer = null;
      searchInput.addEventListener("input", function () {
        state.query = searchInput.value.trim();
        state.page = 1;
        render();
        clearTimeout(searchTrackTimer);
        searchTrackTimer = setTimeout(function () {
          if (state.query && window.PoloTrack) {
            window.PoloTrack("search_library", { search_term: state.query });
          }
        }, 800);
      });
    }

    categoryBar.addEventListener("click", function (e) {
      var btn = e.target.closest(".category-pill");
      if (!btn) return;
      state.category = btn.getAttribute("data-category");
      state.page = 1;
      highlightActiveCategory();
      render();
      if (window.PoloTrack) window.PoloTrack("filter_category", { category: state.category });
    });

    if (pagination) {
      pagination.addEventListener("click", function (e) {
        var btn = e.target.closest("button[data-page]");
        if (!btn || btn.disabled) return;
        var target = btn.getAttribute("data-page");
        if (target === "prev") state.page -= 1;
        else if (target === "next") state.page += 1;
        else state.page = parseInt(target, 10);
        render();
        grid.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }

    grid.addEventListener("click", function (e) {
      var btn = e.target.closest(".toggle-prompt-btn");
      if (!btn) return;
      var target = document.getElementById(btn.getAttribute("data-target"));
      if (!target) return;
      var willShow = target.hidden;
      target.hidden = !willShow;
      btn.textContent = willShow ? "Hide Prompt" : "View & Copy Prompt";
      if (willShow && window.PoloTrack) {
        window.PoloTrack("view_prompt", { item_id: btn.closest("[data-id]").getAttribute("data-id") });
      }
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
