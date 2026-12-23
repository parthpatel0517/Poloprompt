/* PoloPrompt — AI Output Limit Checker.
   Paste what an AI wrote, pick where it's going (Google Ads, Etsy, an SMS…)
   and see what actually fits. Counts the way each platform counts: Google Ads
   doubles wide CJK characters, X weighs links and emoji, SMS switches to
   Unicode for a single curly quote. Also compares the AI's own counts, like
   "(28)", with the real ones, because models get these wrong.
   Runs entirely in the browser. The core is exposed as window.PoloLimits so
   it can be tested in Node. */
(function (root) {
  "use strict";

  /* hard: the platform rejects or cuts text over the limit.
     soft: a display guideline; longer text is allowed but may be cut off. */
  var FIELDS = {
    "gads-headline": { group: "Google Ads", label: "Search ad headlines", limit: 30, hard: true, split: "lines",
      maxItems: 15, unique: true, wide: true, noun: "headline" },
    "gads-description": { group: "Google Ads", label: "Search ad descriptions", limit: 90, hard: true, split: "lines",
      maxItems: 4, unique: true, wide: true, noun: "description" },
    "gads-path": { group: "Google Ads", label: "Display URL paths", limit: 15, hard: true, split: "lines",
      maxItems: 2, wide: true, noun: "path" },
    "meta-primary": { group: "Facebook & Instagram ads", label: "Primary text", limit: 125, hard: false, split: "whole",
      noun: "primary text", softNote: "Meta shows about 125 characters before \"See more\" in most placements. Longer text is allowed." },
    "meta-headline": { group: "Facebook & Instagram ads", label: "Headlines", limit: 40, hard: false, split: "lines",
      unique: true, noun: "headline", softNote: "Meta recommends about 40 characters. Some placements show fewer, so put the key words first." },
    "meta-description": { group: "Facebook & Instagram ads", label: "Descriptions", limit: 30, hard: false, split: "lines",
      unique: true, noun: "description", softNote: "Meta recommends about 30 characters, and some placements hide the description." },
    "seo-title": { group: "SEO", label: "Title tags", limit: 60, hard: false, split: "lines", unique: true,
      noun: "title", softNote: "Google has no character limit. It shortens titles by pixel width, which is usually 50 to 60 characters." },
    "seo-meta": { group: "SEO", label: "Meta descriptions", limit: 155, hard: false, split: "lines", unique: true,
      noun: "meta description", softNote: "Google shortens snippets by width and may rewrite them. About 155 characters usually shows in full." },
    "etsy-title": { group: "Etsy", label: "Listing title", limit: 140, hard: true, split: "whole", noun: "title" },
    "etsy-tags": { group: "Etsy", label: "Tags", limit: 20, hard: true, split: "tags", maxItems: 13, unique: true,
      etsyTags: true, noun: "tag" },
    "ig-caption": { group: "Social posts", label: "Instagram caption", limit: 2200, hard: true, split: "whole",
      maxHashtags: 5, preview: 125, noun: "caption" },
    "x-post": { group: "Social posts", label: "X (Twitter) post", limit: 280, hard: true, split: "whole", xWeighted: true,
      noun: "post" },
    "linkedin-post": { group: "Social posts", label: "LinkedIn post", limit: 3000, hard: true, split: "whole", noun: "post" },
    "yt-title": { group: "YouTube & Pinterest", label: "YouTube titles", limit: 100, hard: true, split: "lines", noun: "title" },
    "yt-description": { group: "YouTube & Pinterest", label: "YouTube description", limit: 5000, hard: true, split: "whole",
      noun: "description" },
    "pin-title": { group: "YouTube & Pinterest", label: "Pinterest pin titles", limit: 100, hard: true, split: "lines", noun: "title" },
    "pin-description": { group: "YouTube & Pinterest", label: "Pinterest pin description", limit: 500, hard: true, split: "whole",
      noun: "description" },
    "sms": { group: "Text messages", label: "SMS message", limit: 160, hard: true, split: "whole", sms: true, noun: "message" },
    "custom": { group: "Other", label: "Custom limit", limit: 100, hard: true, split: "lines", noun: "item", custom: true }
  };

  /* ---------- counting ---------- */
  var segmenter = (typeof Intl !== "undefined" && Intl.Segmenter) ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
  function graphemes(s) {
    if (segmenter) { var out = []; var it = segmenter.segment(s); for (var seg of it) out.push(seg.segment); return out; }
    return Array.from(s);
  }

  // East Asian wide and fullwidth characters, which Google Ads counts as 2.
  var WIDE = /[\u1100-\u115F\u2E80-\u303E\u3041-\u33FF\u3400-\u4DBF\u4E00-\u9FFF\uA000-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6]|[\uD840-\uD87F][\uDC00-\uDFFF]/;
  var EMOJI;
  try { EMOJI = new RegExp("\\p{Extended_Pictographic}", "u"); } catch (e) { EMOJI = /[\uD83C-\uD83E][\uDC00-\uDFFF]|[\u2600-\u27BF]/; }

  // X counts these code points as 1 and everything else as 2 (twitter-text v3).
  function xWeightOf(cp) {
    return (cp <= 0x10FF || (cp >= 0x2000 && cp <= 0x200D) || (cp >= 0x2010 && cp <= 0x201F) ||
      (cp >= 0x2032 && cp <= 0x2037)) ? 1 : 2;
  }
  var URL_RE = /\bhttps?:\/\/[^\s]+|\b(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|org|net|io|co|ai|app|dev|in|uk|us|me|info|biz|shop|store)\b(?:\/[^\s]*)?/gi;

  // Returns one weight per grapheme, so a cut point can be marked.
  function weights(text, field) {
    var g = graphemes(text);
    if (field.xWeighted) {
      var w = [];
      var urls = [];
      var m; URL_RE.lastIndex = 0;
      while ((m = URL_RE.exec(text))) urls.push([m.index, m.index + m[0].length]);
      var pos = 0;
      for (var i = 0; i < g.length; i++) {
        var inUrl = null;
        for (var u = 0; u < urls.length; u++) if (pos >= urls[u][0] && pos < urls[u][1]) { inUrl = urls[u]; break; }
        if (inUrl) {
          w.push(pos === inUrl[0] ? 23 : 0); // a link counts as 23, whatever its length
        } else if (EMOJI.test(g[i])) {
          w.push(2);
        } else {
          var sum = 0;
          for (var ch of g[i]) sum += xWeightOf(ch.codePointAt(0));
          w.push(sum);
        }
        pos += g[i].length;
      }
      return { g: g, w: w };
    }
    return { g: g, w: g.map(function (c) { return field.wide && WIDE.test(c) ? 2 : 1; }) };
  }

  /* ---------- SMS ---------- */
  var GSM = "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
  var GSM_EXT = "^{}\\[~]|€\f";
  function smsInfo(text) {
    var bad = [];
    var septets = 0;
    for (var ch of text) {
      if (GSM.indexOf(ch) !== -1) septets += 1;
      else if (GSM_EXT.indexOf(ch) !== -1) septets += 2;
      else if (bad.indexOf(ch) === -1) bad.push(ch);
    }
    if (!bad.length) {
      return { unicode: false, units: septets, perOne: 160, perPart: 153,
        parts: septets <= 160 ? 1 : Math.ceil(septets / 153), bad: [] };
    }
    var units = text.length; // UTF-16 code units
    return { unicode: true, units: units, perOne: 70, perPart: 67,
      parts: units <= 70 ? 1 : Math.ceil(units / 67), bad: bad };
  }
  function describeChar(ch) {
    var names = { "\u2019": "curly apostrophe ’", "\u2018": "curly quote ‘", "\u201C": "curly quote “", "\u201D": "curly quote ”",
      "\u2014": "em dash —", "\u2013": "en dash –", "\u2026": "ellipsis …", "\u00A0": "non-breaking space" };
    if (names[ch]) return names[ch];
    if (EMOJI.test(ch)) return "emoji " + ch;
    return "\"" + ch + "\"";
  }

  /* ---------- splitting and cleaning ---------- */
  var CLAIM_RE = /\s*[\(\[]\s*(\d{1,4})\s*(?:c|ch|chars?|characters?)?\s*[\)\]]\s*$|\s*[–—-]\s*(\d{1,4})\s*(?:chars?|characters?)\s*$/i;
  function cleanItem(raw) {
    var s = raw.trim();
    var claimed = null;
    var m = s.match(CLAIM_RE);
    if (m) { claimed = parseInt(m[1] || m[2], 10); s = s.slice(0, m.index).trim(); }
    s = s.replace(/^\s*(?:\d{1,2}[.)]|[-*•–]|#\d+\.?)\s+/, "")
      .replace(/^(?:headline|description|desc|title|tag|path|option|variation|version|meta description|meta title)\s*\d*\s*[:–—-]\s*/i, "")
      .replace(/^\*\*(.+)\*\*$/, "$1")
      .replace(/^["“”'‘’](.+)["“”'‘’]$/, "$1")
      .trim();
    if (!claimed) { // the count can also sit after the quotes or bold
      m = s.match(CLAIM_RE);
      if (m) { claimed = parseInt(m[1] || m[2], 10); s = s.slice(0, m.index).trim().replace(/^["“”'‘’](.+)["“”'‘’]$/, "$1"); }
    }
    return { text: s, claimed: claimed };
  }
  function isNoise(line) {
    return !line.trim() || /^\s*\|?[\s:|-]+\|?\s*$/.test(line) || /^\s*#{1,6}\s/.test(line) || /^\s*---+\s*$/.test(line);
  }

  // Markdown tables, which AI answers often use: take the text column and, if
  // there is one, the column where the AI wrote its own count.
  function tableCells(line) {
    return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(function (c) { return c.trim(); });
  }
  function isSeparator(line) { return /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line); }
  function readTable(lines, start, out) {
    var head = tableCells(lines[start]);
    var hasHead = start + 1 < lines.length && isSeparator(lines[start + 1]);
    var textCol = -1, countCol = -1;
    if (hasHead) {
      head.forEach(function (h, i) {
        if (countCol < 0 && /char|count|length|len\b/i.test(h)) countCol = i;
        else if (textCol < 0 && /headline|title|tag|text|copy|description|caption|path|line|option|subject|message/i.test(h)) textCol = i;
      });
    }
    var i = hasHead ? start + 2 : start;
    for (; i < lines.length && /^\s*\|/.test(lines[i]); i++) {
      if (isSeparator(lines[i])) continue;
      var cells = tableCells(lines[i]);
      var col = textCol, cCol = countCol;
      if (col < 0) { // no useful header: the first cell that isn't just a number,
        for (var j = 0; j < cells.length; j++) if (cells[j] && !/^\d+$/.test(cells[j])) { col = j; break; }
        if (!hasHead && cells[col + 1] && /^\d+$/.test(cells[col + 1])) cCol = col + 1; // and a count right after it
      }
      var cell = (cells[col] || "").replace(/^\*\*(.+)\*\*$/, "$1").replace(/^["“”'‘’](.+)["“”'‘’]$/, "$1").trim();
      var claimed = cCol >= 0 && /^\d+$/.test(cells[cCol] || "") ? parseInt(cells[cCol], 10) : null;
      if (cell) out.push({ text: cell, claimed: claimed });
    }
    return i;
  }

  function splitItems(text, field, clean) {
    var parts;
    if (field.split === "whole") parts = [text];
    else if (field.split === "tags") parts = text.split(/[,\n]+/);
    else parts = text.split(/\n/);
    var out = [];
    if (clean && field.split === "lines") {
      var rest = [];
      for (var li = 0; li < parts.length; li++) {
        if (/^\s*\|.*\|\s*$/.test(parts[li])) { li = readTable(parts, li, out) - 1; continue; }
        rest.push(parts[li]);
      }
      parts = rest;
    }
    parts.forEach(function (p) {
      if (field.split !== "whole" && isNoise(p)) return;
      var it = clean && field.split !== "whole" ? cleanItem(p) : { text: field.split === "whole" ? p.trim() : p.trim(), claimed: null };
      if (it.text) out.push(it);
    });
    return out;
  }

  /* ---------- the check ---------- */
  function wordCount(s) { var m = s.trim().match(/\S+/g); return m ? m.length : 0; }

  function check(fieldId, text, opts) {
    opts = opts || {};
    var base = FIELDS[fieldId] || FIELDS.custom;
    var field = {};
    for (var k in base) field[k] = base[k];
    if (field.custom) {
      field.limit = Math.max(1, Math.min(100000, parseInt(opts.limit, 10) || 100));
      field.unit = opts.unit === "words" ? "words" : "characters";
      field.split = opts.split === "whole" ? "whole" : "lines";
    }
    var unit = field.unit || "characters";
    var items = splitItems(text, field, opts.clean !== false).map(function (it) {
      var r = { text: it.text, claimed: it.claimed };
      if (unit === "words") {
        r.count = wordCount(it.text);
        r.cut = -1;
        if (r.count > field.limit) {
          var re = /\S+/g, n = 0, mm;
          while ((mm = re.exec(it.text))) { n++; if (n > field.limit) { r.cut = mm.index; break; } }
        }
      } else if (field.sms) {
        r.sms = smsInfo(it.text);
        r.count = r.sms.units;
        r.limit = r.sms.perOne;
        r.cut = -1;
        if (r.count > r.sms.perOne) r.cut = cutAt(weights(it.text, field), r.sms.perOne);
      } else {
        var wg = weights(it.text, field);
        r.count = wg.w.reduce(function (a, b) { return a + b; }, 0);
        r.cut = r.count > field.limit ? cutAt(wg, field.limit) : -1;
      }
      if (!r.limit) r.limit = field.limit;
      r.over = r.count > r.limit;
      r.claimWrong = r.claimed != null && r.claimed !== r.count;
      return r;
    });

    var issues = [];
    if (field.maxItems && items.length > field.maxItems) {
      issues.push((field.group === "Etsy" ? "Etsy" : field.group) + " allows " + field.maxItems + " " + field.noun +
        "s. You have " + items.length + ", so " + (items.length - field.maxItems) + " won't fit.");
    }
    if (field.unique) {
      var seen = {}, dups = [];
      items.forEach(function (it) {
        var key = it.text.toLowerCase();
        if (seen[key] && dups.indexOf(it.text) === -1) dups.push(it.text);
        seen[key] = true;
      });
      if (dups.length) issues.push("Repeated: " + dups.map(function (d) { return "\"" + d + "\""; }).join(", ") + ". Each " + field.noun + " should be different.");
    }
    if (field.etsyTags) {
      items.forEach(function (it) {
        var badChar = it.text.replace(/[\p{L}\p{N} '\-]/gu, "");
        if (badChar) it.note = "Etsy tags can only use letters, numbers, spaces, apostrophes and hyphens. Remove: " + Array.from(new Set(badChar)).join(" ");
        else if (/^['\-]/.test(it.text)) it.note = "An Etsy tag can't start with an apostrophe or hyphen.";
      });
      var badTags = items.filter(function (it) { return it.note; }).length;
      if (badTags) issues.push(badTags + " tag" + (badTags > 1 ? "s use" : " uses") + " characters Etsy won't accept. See the note under " + (badTags > 1 ? "each one" : "it") + ".");
    }
    var hashtags = 0;
    if (field.maxHashtags) {
      var tags = (items[0] ? items[0].text : "").match(/#[\p{L}\p{N}_]+/gu) || [];
      hashtags = tags.length;
      if (hashtags > field.maxHashtags) issues.push("Instagram allows " + field.maxHashtags + " hashtags per post. This caption has " + hashtags + ".");
    }
    if (field.preview && items[0] && items[0].count > field.preview) {
      var cutText = items[0].text.slice(0, field.preview);
      issues.push("Only about the first " + field.preview + " characters show before \"more\": \"" + cutText.replace(/\s+\S*$/, "") + "…\" Make sure that part works on its own.");
    }

    var over = items.filter(function (i) { return i.over; });
    var wrongClaims = items.filter(function (i) { return i.claimWrong; });
    return { field: field, unit: unit, items: items, over: over, wrongClaims: wrongClaims, issues: issues,
      hashtags: hashtags, fix: fixPrompt(field, unit, items, hashtags) };
  }

  function cutAt(wg, limit) {
    var total = 0, idx = 0;
    for (var i = 0; i < wg.g.length; i++) {
      if (total + wg.w[i] > limit) return idx;
      total += wg.w[i];
      idx += wg.g[i].length;
    }
    return -1;
  }

  /* ---------- a prompt that asks the AI to fix it ---------- */
  function fixPrompt(field, unit, items, hashtags) {
    var over = items.filter(function (i) { return i.over; });
    var lines = [];
    if (field.sms && over.length) {
      var it = over[0];
      lines.push("Rewrite this text message so it fits in one SMS: 160 characters or fewer, counting spaces.");
      if (it.sms.unicode) lines.push("Use only plain keyboard characters: straight quotes (' and \"), plain hyphens, three dots instead of an ellipsis, and no emoji. One special character makes the whole message count as Unicode, which cuts the limit to 70.");
      lines.push("Keep every fact and the call to action.", "", it.text);
      return lines.join("\n");
    }
    if (hashtags > (field.maxHashtags || Infinity) && !over.length) {
      return "Keep this Instagram caption as it is, but cut the hashtags to the " + field.maxHashtags +
        " most relevant. Instagram now allows 5 per post.\n\n" + items[0].text;
    }
    if (!over.length) return "";
    var what = field.custom ? "item" : field.noun;
    var limitText = field.limit + " " + unit + " or fewer" + (unit === "characters" ? ", counting spaces" : "");
    if (over.length === 1 && field.split === "whole") {
      lines.push("Shorten this " + what + " to " + limitText + ". Keep the meaning" +
        (field.group === "Etsy" || field.group === "SEO" ? " and the main keyword near the start" : "") + ". Don't add new claims.", "",
        over[0].text);
    } else {
      lines.push("Rewrite each of these " + what + "s so it is " + limitText + ". Keep the meaning" +
        (field.group === "Google Ads" || field.group === "SEO" || field.group === "Etsy" ? " and the main keyword" : "") +
        ". Don't add new claims." + (field.unique ? " Keep every one different from the others." : ""), "");
      over.forEach(function (it, i) { lines.push((i + 1) + ". " + it.text + " (now " + it.count + ")"); });
    }
    lines.push("", "Don't report your own counts. I'll check them with a counter, because AI counts are often wrong.");
    return lines.join("\n");
  }

  root.PoloLimits = { check: check, FIELDS: FIELDS, smsInfo: smsInfo };

  /* ---------- page wiring ---------- */
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c];
    });
  }

  function init() {
    if (typeof document === "undefined") return;
    var form = document.getElementById("limit-form");
    if (!form) return;
    var select = document.getElementById("limit-field");
    var input = document.getElementById("limit-input");
    var cleanBox = document.getElementById("limit-clean");
    var customOpts = document.getElementById("custom-options");
    var hint = document.getElementById("limit-hint");
    var wrap = document.getElementById("limit-output-wrap");
    var summary = document.getElementById("limit-summary");
    var list = document.getElementById("limit-items");
    var issuesEl = document.getElementById("limit-issues");
    var fixWrap = document.getElementById("limit-fix-wrap");
    var fixOut = document.getElementById("limit-fix");
    var tracked = "";

    // Build the platform list from FIELDS so the page and the rules can't drift.
    var groups = {};
    Object.keys(FIELDS).forEach(function (id) {
      var f = FIELDS[id];
      if (!groups[f.group]) { groups[f.group] = document.createElement("optgroup"); groups[f.group].label = f.group; select.appendChild(groups[f.group]); }
      var o = document.createElement("option");
      o.value = id;
      o.textContent = f.label + (f.custom ? "" : " (" + (f.sms ? "160 / 70" : f.limit.toLocaleString("en-US")) + ")");
      groups[f.group].appendChild(o);
    });
    var fromUrl = (location.hash || "").replace("#", "");
    if (FIELDS[fromUrl]) select.value = fromUrl;

    function hintFor(f) {
      var s = f.split === "lines" ? "One per line. " : f.split === "tags" ? "Separate tags with commas or new lines. " : "";
      if (f.custom) return "Set your own limit below.";
      if (f.sms) return "160 characters, or 70 if the message has any character outside the basic SMS set, such as a curly quote or an emoji.";
      if (f.xWeighted) return "280 characters. Links count as 23 and emoji as 2, as X counts them. X Premium accounts can post longer.";
      return s + (f.hard ? "Limit: " : "Guideline: ") + f.limit.toLocaleString("en-US") + " characters" +
        (f.maxItems ? ", up to " + f.maxItems + " " + f.noun + "s" : "") +
        (f.maxHashtags ? ", up to " + f.maxHashtags + " hashtags" : "") + "." +
        (f.softNote ? " " + f.softNote : "") + (f.wide ? " Chinese, Japanese and Korean characters count as 2." : "");
    }

    function render() {
      var f = FIELDS[select.value];
      customOpts.hidden = !f.custom;
      hint.textContent = hintFor(f);
      var text = input.value;
      if (!text.trim()) { wrap.hidden = true; return; }
      var res = check(select.value, text, {
        clean: cleanBox.checked,
        limit: document.getElementById("custom-limit").value,
        unit: document.getElementById("custom-unit").value,
        split: document.getElementById("custom-split").value
      });
      var unitShort = res.unit === "words" ? "words" : "chars";
      list.innerHTML = res.items.map(function (it, i) {
        var shown = it.cut >= 0
          ? escapeHtml(it.text.slice(0, it.cut)) + "<mark>" + escapeHtml(it.text.slice(it.cut)) + "</mark>"
          : escapeHtml(it.text);
        var status = it.over ? (res.field.hard ? "Too long" : "May be cut off") : "Fits";
        var extra = "";
        if (it.claimed != null) {
          extra += "<span class=\"limit-claim " + (it.claimWrong ? "is-wrong" : "is-right") + "\">AI said " + it.claimed +
            (it.claimWrong ? ", actually " + it.count : ", correct") + "</span>";
        }
        if (it.sms) {
          extra += "<span class=\"limit-claim\">" + (it.sms.unicode ? "Unicode SMS" : "Standard SMS") + " · " +
            it.sms.parts + " message" + (it.sms.parts > 1 ? "s" : "") + "</span>";
          if (it.sms.bad.length) extra += "<span class=\"limit-note\">Switched to Unicode by: " + it.sms.bad.slice(0, 8).map(describeChar).map(escapeHtml).join(", ") +
            ". Replace these with plain characters to get 160 instead of 70.</span>";
        }
        if (it.note) extra += "<span class=\"limit-note\">" + escapeHtml(it.note) + "</span>";
        var overMax = res.field.maxItems && i >= res.field.maxItems;
        return "<li class=\"" + (it.over ? (res.field.hard ? "is-over" : "is-soft") : "is-ok") + (overMax ? " is-extra" : "") + "\">" +
          "<div class=\"limit-row\"><span class=\"limit-count\">" + it.count + " / " + it.limit + " " + unitShort + "</span>" +
          "<span class=\"limit-status\">" + status + (overMax ? " · over the " + res.field.maxItems + "-" + res.field.noun + " limit" : "") + "</span></div>" +
          "<p class=\"limit-text\">" + (shown || "&nbsp;") + "</p>" + extra + "</li>";
      }).join("");

      var n = res.items.length;
      var parts = [];
      parts.push(n === 1 ? (res.over.length ? "This is over the limit." : "This fits.")
        : res.over.length ? res.over.length + " of " + n + (res.over.length === 1 ? " is" : " are") + " over " + res.field.limit + " " + res.unit + "."
        : "All " + n + " fit within " + res.field.limit + " " + res.unit + ".");
      if (res.wrongClaims.length) {
        parts.push("The AI's own count was wrong for " + res.wrongClaims.length + " of " +
          res.items.filter(function (i) { return i.claimed != null; }).length + " it labelled.");
      }
      summary.textContent = parts.join(" ");
      summary.className = "limit-summary " + (res.over.length || res.issues.length ? "has-problems" : "all-good");
      issuesEl.innerHTML = res.issues.map(function (s) { return "<li>" + escapeHtml(s) + "</li>"; }).join("");
      issuesEl.hidden = !res.issues.length;
      fixOut.textContent = res.fix;
      fixWrap.hidden = !res.fix;
      wrap.hidden = false;

      if (window.PoloTrack && tracked !== select.value) {
        tracked = select.value;
        window.PoloTrack("check_limits", { field: select.value, items: n, over: res.over.length });
      }
    }

    var timer;
    function later() { clearTimeout(timer); timer = setTimeout(render, 150); }
    input.addEventListener("input", later);
    form.addEventListener("change", render);
    form.addEventListener("submit", function (e) { e.preventDefault(); render(); });
    select.addEventListener("change", function () {
      if (history.replaceState) history.replaceState(null, "", "#" + select.value);
    });
    window.addEventListener("hashchange", function () {
      var id = (location.hash || "").replace("#", "");
      if (FIELDS[id] && select.value !== id) { select.value = id; render(); }
    });
    render();
  }

  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", init);
})(typeof window !== "undefined" ? window : globalThis);
