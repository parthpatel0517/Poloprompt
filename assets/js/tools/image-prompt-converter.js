/* PoloPrompt — Image Prompt Converter.
   Takes an image prompt written for one tool (Midjourney parameters, Stable
   Diffusion weights and negative prompts, or plain ChatGPT/Gemini sentences)
   and rewrites it in the form another tool expects. It only moves and
   rewords what is already there: aspect ratio, things to avoid, emphasis and
   tool-only settings. Everything it drops or can't carry over is listed, so
   nothing changes silently. Runs in the browser; the core is exposed as
   window.PoloConvert so it can be tested in Node. */
(function (root) {
  "use strict";

  var TARGETS = {
    midjourney: "Midjourney",
    chatgpt: "ChatGPT",
    gemini: "Gemini (Nano Banana)",
    flux: "Flux",
    sd: "Stable Diffusion"
  };

  // Midjourney settings with no equivalent in the other tools.
  var MJ_ONLY = {
    s: "--stylize", stylize: "--stylize", c: "--chaos", chaos: "--chaos", v: "--v", version: "--v", niji: "--niji",
    q: "--quality", quality: "--quality", style: "--style", seed: "--seed", w: "--weird", weird: "--weird",
    tile: "--tile", iw: "--iw", sref: "--sref", cref: "--cref", oref: "--oref", ow: "--ow", sw: "--sw", cw: "--cw",
    p: "--p", profile: "--p", r: "--repeat", repeat: "--repeat", stop: "--stop", raw: "--raw", draft: "--draft", exp: "--exp", hd: "--hd"
  };
  var REF_PARAMS = { sref: 1, cref: 1, oref: 1 };

  // Stable Diffusion boilerplate that does nothing useful in other tools.
  var SD_BOILERPLATE = /^(masterpiece|best quality|high quality|highest quality|top quality|ultra[- ]?detailed|extremely detailed|highly detailed|absurdres|highres|hi-?res|8k|4k|uhd|8k uhd|ultra hd|hdr|trending on artstation|artstation|award[- ]winning|intricate details?|sharp focus|professional|unreal engine|octane render|raw photo|ultra realistic)$/i;

  var RATIO_WORDS = [
    [/\b(?:aspect ratio|ratio|--ar|ar)\s*[:=]?\s*(\d{1,2})\s*[:x×]\s*(\d{1,2})\b/i, null],
    [/\b(\d{1,2})\s*:\s*(\d{1,2})\s*(?:aspect ratio|ratio|format)?\b/, null],
    [/\b(square)\b/i, "1:1"], [/\b(vertical|portrait orientation|phone wallpaper)\b/i, "9:16"],
    [/\b(widescreen|cinematic wide|landscape orientation)\b/i, "16:9"]
  ];

  function uniq(list) {
    var seen = {}, out = [];
    list.forEach(function (x) { var k = x.toLowerCase(); if (x && !seen[k]) { seen[k] = 1; out.push(x); } });
    return out;
  }
  function splitList(s) {
    return s.split(/\s*,\s*|\s+and\s+|\s*;\s*/).map(function (x) {
      return x.trim().replace(/^(?:no|any|avoid)\s+/i, "").replace(/[.\s]+$/, "");
    }).filter(Boolean);
  }
  function cleanSpaces(s) {
    return s.replace(/[ \t]+/g, " ").replace(/\s+([,.;:])/g, "$1").replace(/,\s*,+/g, ",").replace(/^[\s,.;]+|[\s,;]+$/g, "").trim();
  }

  /* ---------- reading the source prompt ---------- */
  function parse(input) {
    var text = input.replace(/\r/g, "").trim();
    var p = { avoid: [], ratio: "", dropped: [], refs: [], images: [], emphasis: [], removedBoilerplate: [], notes: [] };

    // A separate negative prompt (Stable Diffusion / Flux apps).
    var neg = text.match(/(?:^|\n)\s*(?:negative prompt|negative|neg)\s*[:：]\s*([\s\S]*)$/i);
    if (neg) { p.avoid = p.avoid.concat(splitList(neg[1].replace(/\n/g, ", "))); text = text.slice(0, neg.index); p.source = "sd"; }
    text = text.replace(/(?:^|\n)\s*(?:positive prompt|prompt)\s*[:：]\s*/i, "\n");

    // Midjourney parameters.
    var paramRe = /\s--([a-z]+)(?:\s+((?:(?!\s--)[^\n])*))?/gi;
    var firstParam = text.search(/\s--[a-z]+/i);
    if (firstParam >= 0) {
      var params = text.slice(firstParam);
      text = text.slice(0, firstParam);
      var m;
      while ((m = paramRe.exec(" " + params.trim()))) {
        var name = m[1].toLowerCase(), val = (m[2] || "").trim();
        if (name === "ar" || name === "aspect") { var r = val.match(/(\d{1,2})\s*:\s*(\d{1,2})/); if (r) p.ratio = r[1] + ":" + r[2]; }
        else if (name === "no") { p.avoid = p.avoid.concat(splitList(val)); }
        else if (REF_PARAMS[name]) { p.refs.push("--" + name + (val ? " " + val : "")); }
        else { p.dropped.push((MJ_ONLY[name] || "--" + name) + (val ? " " + val : "")); }
      }
      p.source = "midjourney";
    }

    // Image links at the start (Midjourney image prompts).
    text = text.replace(/https?:\/\/\S+\.(?:png|jpe?g|webp|gif)(?:\?\S*)?|https?:\/\/(?:s\.mj\.run|cdn\.midjourney\.com|cdn\.discordapp\.com)\/\S+/gi, function (u) { p.images.push(u); return " "; });

    // Midjourney multi-prompt weights: "neon::2 city::1".
    if (/::/.test(text)) {
      // A negative weight means "less of this": treat it as something to avoid.
      text = text.replace(/::\s*\d+(?:\.\d+)?(?=\s|,|$)/g, ", ");
      text = text.replace(/([^:,]+?)::\s*(-\d+(?:\.\d+)?)/g, function (all, term) { p.avoid.push(term.trim()); p.negWeights = true; return ", "; });
      text = text.replace(/::/g, ", ");
      p.source = p.source || "midjourney";
    }

    // Stable Diffusion weights: (word:1.3), ((word)), [word].
    if (/\([^()]+:\s*\d(?:\.\d+)?\)|\(\([^()]+\)\)|\[[^\]]+\]/.test(text)) {
      text = text.replace(/\(([^()]+?):\s*(\d(?:\.\d+)?)\)/g, function (all, w, n) { if (parseFloat(n) > 1) p.emphasis.push(w.trim()); return w; });
      text = text.replace(/\(\(+([^()]+?)\)+\)/g, function (all, w) { p.emphasis.push(w.trim()); return w; });
      text = text.replace(/\(([^()]+?)\)/g, "$1").replace(/\[([^\]]+?)\]/g, "$1");
      p.source = p.source || "sd";
      p.weighted = true;
    }

    // An "Avoid: …" sentence in plain-language prompts.
    text = text.replace(/(?:^|[\n.])\s*(?:avoid|do not include|don't include|exclude|without)\s*[:：]\s*([^\n]*)/gi, function (all, list) {
      p.avoid = p.avoid.concat(splitList(list)); return ". ";
    });

    // Aspect ratio written in words.
    if (!p.ratio) {
      for (var i = 0; i < RATIO_WORDS.length; i++) {
        var rm = text.match(RATIO_WORDS[i][0]);
        if (rm) {
          p.ratio = RATIO_WORDS[i][1] || (rm[1] + ":" + rm[2]);
          if (!RATIO_WORDS[i][1] || i < 2) text = text.replace(rm[0], " ");
          break;
        }
      }
    }
    text = text.replace(/\b(?:in\s+)?(?:an?\s+)?(?:aspect ratio|ratio)\s*(?:of)?\s*[.,]?/gi, " ");

    // Comma-tag prompts: strip quality boilerplate for tools that don't use it.
    var parts = text.split(/\s*,\s*/);
    var tagStyle = parts.length >= 4 && parts.filter(function (x) { return x.split(/\s+/).length <= 4; }).length >= parts.length * 0.6;
    p.tagStyle = tagStyle && (p.source === "sd" || parts.some(function (x) { return SD_BOILERPLATE.test(x.trim()); }));
    p.keptParts = parts.filter(function (x) {
      if (SD_BOILERPLATE.test(x.trim())) { p.removedBoilerplate.push(x.trim()); return false; }
      return true;
    });
    p.originalText = text;

    // Instructions aimed at a chat assistant.
    p.editsPhoto = /\b(this|my|the|uploaded|attached|original)\s+(photo|image|picture|selfie|portrait)\b|\bturn (?:this|my)\b|\brestyle (?:this|my)\b/i.test(input);
    p.source = p.source || "chat";
    p.avoid = uniq(p.avoid.map(function (x) { return x.replace(/^["'“]|["'”]$/g, ""); }));
    p.emphasis = uniq(p.emphasis);
    return p;
  }

  var LEAD_IN = /^\s*(?:please\s+)?(?:can you\s+)?(?:create|generate|make|draw|render|design|produce|give me)\s+(?:me\s+)?(?:an?\s+)?(?:image|picture|photo|photograph|illustration|artwork|render|drawing|painting|pic)?\s*(?:of|showing|that shows|depicting)?\s*:?\s*/i;

  function subjectText(p, keepBoilerplate) {
    var parts = keepBoilerplate ? p.originalText.split(/\s*,\s*/) : p.keptParts;
    var t = cleanSpaces(parts.join(", ").replace(/\n+/g, " "));
    return t.replace(/\.\s*\./g, ".").replace(/\s*\.\s*$/, "");
  }

  function ratioWords(r) {
    var map = { "1:1": "square", "16:9": "wide landscape", "9:16": "tall vertical", "4:5": "portrait", "5:4": "landscape",
      "3:2": "landscape", "2:3": "portrait", "4:3": "landscape", "3:4": "portrait", "21:9": "ultra-wide" };
    return map[r] || "";
  }
  var SD_SIZES = { "1:1": "1024×1024", "16:9": "1344×768", "9:16": "768×1344", "4:5": "896×1152", "5:4": "1152×896",
    "3:2": "1216×832", "2:3": "832×1216", "4:3": "1152×896", "3:4": "896×1152", "21:9": "1536×640" };

  /* ---------- writing it for the target tool ---------- */
  function convert(input, target) {
    var p = parse(input);
    target = TARGETS[target] ? target : "chatgpt";
    var changes = [], warnings = [];
    var sameKind = p.source === target || (p.source === "chat" && (target === "chatgpt" || target === "gemini"));
    var keepWeights = target === "sd" && p.weighted;
    var body = keepWeights ? cleanSpaces(input.replace(/(?:^|\n)\s*(?:negative prompt|negative|neg)\s*[:：][\s\S]*$/i, "").replace(/\s--[a-z][\s\S]*$/i, "")) : subjectText(p, target === "sd");
    var natural = target === "chatgpt" || target === "gemini";
    if (p.negWeights) changes.push("Moved the terms with negative Midjourney weights (::-) into the things to avoid.");

    if (natural || target === "midjourney" || target === "flux") body = body.replace(LEAD_IN, "");
    if (body && natural) body = body.charAt(0).toLowerCase() + body.slice(1);
    if (p.editsPhoto && natural) body = body.replace(LEAD_IN, "");

    // Emphasis: weights don't carry over, so put the stressed words first.
    if (p.emphasis.length && !keepWeights) {
      var lead = p.emphasis.filter(function (e) { return body.toLowerCase().indexOf(e.toLowerCase()) > 0; });
      if (lead.length) {
        lead.forEach(function (e) { body = body.replace(new RegExp("(,\\s*)?" + e.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), ""); });
        body = lead.join(", ") + ", " + cleanSpaces(body);
      }
      changes.push("Removed the weights from " + p.emphasis.map(q).join(", ") + ". " + TARGETS[target] + " doesn't read that syntax, so the emphasized words now come first, where most tools weigh them more.");
    } else if (p.weighted && !keepWeights) {
      changes.push("Removed the brackets and weights. " + TARGETS[target] + " doesn't read that syntax.");
    }
    if (p.removedBoilerplate.length && target !== "sd") {
      changes.push("Removed " + p.removedBoilerplate.map(q).join(", ") + ". These are Stable Diffusion quality tags. " + TARGETS[target] + " doesn't need them, so describe the look you want instead.");
    }

    var out;
    var avoidText = p.avoid.join(", ");
    if (target === "midjourney") {
      out = cleanSpaces(body);
      if (p.images.length) out = p.images.join(" ") + " " + out;
      if (p.ratio) out += " --ar " + p.ratio;
      if (p.avoid.length) out += " --no " + avoidText;
      if (p.source === "midjourney") out += (p.dropped.length ? " " + p.dropped.join(" ") : "") + (p.refs.length ? " " + p.refs.join(" ") : "");
      if (p.ratio && p.source !== "midjourney") changes.push("Turned the aspect ratio into --ar " + p.ratio + ".");
      if (p.avoid.length && p.source !== "midjourney") changes.push("Moved the things to avoid into --no.");
      if (p.editsPhoto) warnings.push("This prompt edits an existing photo. In Midjourney, upload your photo first and use it as an image reference, or it will invent a new person.");
    } else if (natural) {
      var verbWord = target === "gemini" ? "Generate" : "Create";
      var verb = "";
      if (!p.editsPhoto) {
        // "Create a candid photo of…" reads better than "Create an image of candid photo of…".
        var startsWithMedium = /^(?:[a-z0-9'-]+\s+){0,3}(?:photo|photograph|picture|portrait|selfie|illustration|painting|drawing|sketch|render|poster|shot|close-up|closeup|image|artwork|watercolou?r|logo|icon|sticker|wallpaper|scene|cartoon|comic)\b/i.test(body)
          && !/^(?:a|an|the)\b/i.test(body);
        if (startsWithMedium) verb = verbWord + (/^[aeiou]/i.test(body) ? " an " : " a ");
        else if (/^(?:a|an|the)\b/i.test(body) && /^(?:an?|the)\s+(?:[a-z0-9'-]+\s+){0,3}(?:photo|photograph|picture|portrait|illustration|painting|drawing|render|poster|shot|image|artwork)\b/i.test(body)) verb = verbWord + " ";
        else verb = verbWord + " an image of ";
      }
      out = (verb ? verb + body : body.charAt(0).toUpperCase() + body.slice(1));
      out = out.replace(/\s*\.?\s*$/, ".");
      if (p.ratio) out += " Aspect ratio " + p.ratio + (ratioWords(p.ratio) ? " (" + ratioWords(p.ratio) + ")" : "") + ".";
      if (p.avoid.length) out += " Don't include: " + avoidText + ".";
      if (p.ratio && p.source !== "chat") changes.push("Wrote the aspect ratio as a sentence. " + TARGETS[target] + " has no --ar setting.");
      if (target === "chatgpt" && p.ratio && ["1:1", "3:2", "2:3"].indexOf(p.ratio) === -1) {
        warnings.push("ChatGPT has usually offered square, landscape and portrait sizes rather than exact ratios, so it may not hit " + p.ratio + " exactly. Crop afterwards if you need it exact.");
      }
      if (p.avoid.length && p.source !== "chat") changes.push("Turned the negative prompt into a \"Don't include\" sentence. A list of things to avoid works better as a plain request in chat tools.");
      if (p.source !== "chat" && !p.editsPhoto) changes.push("Added \"" + verb.trim() + "\" so the chat assistant knows you want a picture, not a description.");
      if (p.tagStyle) warnings.push(TARGETS[target] + " follows full sentences better than lists of tags. The converted prompt will work, but one or two descriptive sentences usually work better.");
      if (p.images.length) warnings.push("The prompt starts with an image link. " + TARGETS[target] + " can't use links as references, so upload that image into the chat instead.");
      if (p.refs.length) warnings.push(p.refs.map(q).join(", ") + (p.refs.length > 1 ? " only work" : " only works") + " in Midjourney. To keep the same style or character, upload the reference image into the chat and say what to copy from it.");
    } else { // flux and sd
      out = cleanSpaces(body);
      if (p.avoid.length) out += "\n\nNegative prompt: " + avoidText;
      if (p.ratio) out += "\n\nSize: " + p.ratio + (SD_SIZES[p.ratio] ? " (for example " + SD_SIZES[p.ratio] + ")" : "") + ". Set this in your app's width and height, not in the prompt.";
      if (p.ratio) changes.push("Moved the aspect ratio out of the prompt. In " + TARGETS[target] + " you set it with the image size.");
      if (p.avoid.length && p.source !== "sd") changes.push("Moved the things to avoid into a separate negative prompt.");
      if (target === "flux" && p.avoid.length) warnings.push("Many Flux apps have no negative prompt box. If yours doesn't, leave that line out and describe what you do want instead, such as \"a clean background\" rather than \"no clutter\".");
      if (target === "flux" && p.tagStyle) warnings.push("Flux follows full sentences better than lists of tags. Consider rewriting the tags as one or two descriptive sentences.");
      if (p.editsPhoto) warnings.push("This prompt edits an existing photo. Use your app's image-to-image or editing mode and upload the photo, or it will create a new image from scratch.");
      if (p.images.length) warnings.push("Image links don't work as references here. Load the image in your app's image input instead.");
    }

    if (p.source === "midjourney" && target !== "midjourney" && p.dropped.length) {
      changes.push("Dropped " + p.dropped.map(q).join(", ") + ". " + (p.dropped.length > 1 ? "These are" : "This is") + " Midjourney-only and " + TARGETS[target] + " has no equivalent.");
    }
    if (p.refs.length && target !== "midjourney" && !natural) {
      warnings.push(p.refs.map(q).join(", ") + (p.refs.length > 1 ? " only work" : " only works") + " in Midjourney. Load the reference image in your app's image input instead.");
    }
    p.notes.forEach(function (n) { warnings.push(n); });
    if (!changes.length && !warnings.length) {
      changes.push(sameKind ? "This prompt is already in " + TARGETS[target] + "'s format, so only small cleanups were needed." : "Nothing needed moving. The wording works as it is in " + TARGETS[target] + ".");
    }
    return { prompt: out.trim(), changes: changes, warnings: warnings, source: p.source, parsed: p };
  }
  function q(s) { return "\"" + s + "\""; }

  root.PoloConvert = { convert: convert, parse: parse, TARGETS: TARGETS };

  /* ---------- page wiring ---------- */
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c];
    });
  }
  var SOURCE_NAMES = { midjourney: "Midjourney (it has -- settings)", sd: "Stable Diffusion (it has weights or a negative prompt)", chat: "a plain-language prompt, like ChatGPT or Gemini use" };

  function init() {
    if (typeof document === "undefined") return;
    var form = document.getElementById("convert-form");
    if (!form) return;
    var input = document.getElementById("convert-input");
    var wrap = document.getElementById("convert-output-wrap");
    var out = document.getElementById("convert-output");
    var detected = document.getElementById("convert-detected");
    var changes = document.getElementById("convert-changes");
    var warnings = document.getElementById("convert-warnings");
    var heading = document.getElementById("convert-heading");

    function target() { var t = form.querySelector('input[name="target"]:checked'); return t ? t.value : "chatgpt"; }
    function run(scroll) {
      var text = input.value.trim();
      if (!text) { wrap.hidden = true; return; }
      var res = convert(text, target());
      heading.textContent = "Your prompt for " + TARGETS[target()];
      out.textContent = res.prompt;
      detected.textContent = "We read this as " + SOURCE_NAMES[res.source] + ".";
      changes.innerHTML = res.changes.map(function (c) { return "<li>" + escapeHtml(c) + "</li>"; }).join("");
      warnings.innerHTML = res.warnings.map(function (c) { return "<li>" + escapeHtml(c) + "</li>"; }).join("");
      warnings.hidden = !res.warnings.length;
      document.getElementById("convert-warnings-head").hidden = !res.warnings.length;
      wrap.hidden = false;
      if (scroll) wrap.scrollIntoView({ behavior: "smooth", block: "start" });
      if (window.PoloTrack) window.PoloTrack("convert_image_prompt", { from: res.source, to: target() });
    }
    form.addEventListener("submit", function (e) { e.preventDefault(); run(true); });
    form.querySelectorAll('input[name="target"]').forEach(function (r) { r.addEventListener("change", function () { if (input.value.trim()) run(false); }); });
    input.addEventListener("keydown", function (e) { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") form.requestSubmit(); });

    // "Try an example" buttons.
    document.querySelectorAll("[data-example]").forEach(function (b) {
      b.addEventListener("click", function () {
        input.value = b.getAttribute("data-example");
        var t = form.querySelector('input[name="target"][value="' + b.getAttribute("data-target") + '"]');
        if (t) t.checked = true;
        run(true);
      });
    });
  }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", init);
})(typeof window !== "undefined" ? window : globalThis);
