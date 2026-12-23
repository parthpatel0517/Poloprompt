/* PoloPrompt — AI Prompt Optimizer.
   Checks a rough prompt for the parts a model needs (role, context, output
   format, constraints and so on), shows what's missing, and rebuilds it as a
   structured prompt. Runs entirely in the browser: rules, not an AI call, so
   anything it can't know is left as a [BRACKET] for the user to fill in.
   The core is exposed as window.PoloOptimizer so it can be tested in Node. */
(function (root) {
  "use strict";

  var MAX = 5000;

  /* ---------- text checks ---------- */
  var TEXT_CHECKS = [
    { id: "role", label: "Role", tip: "Say who the AI should act as.",
      test: /\b(you are|act as|acting as|as an? [a-z]+ (expert|writer|specialist|consultant|editor|marketer|coach|developer|analyst|teacher))\b/i },
    { id: "task", label: "Clear task", tip: "Start with what you want done: write, list, rewrite, explain, compare.",
      test: /\b(write|draft|create|make|list|rewrite|summari[sz]e|explain|compare|analy[sz]e|generate|give|plan|outline|translate|review|edit|suggest|design|build|turn)\b/i },
    { id: "context", label: "Context", tip: "Add who it's for and the situation.",
      test: /\b(audience|aimed at|target(ing)?|customers?|readers?|clients?|users|beginners|because|context|background|i run|i am a|i'm a|we (are|sell|make|run)|our (business|company|team|brand|shop|store)|my (business|company|team|brand|shop|store|clients?|customers?))\b/i },
    { id: "format", label: "Output format", tip: "Say what shape the answer should take.",
      test: /\b(bullet|list|table|paragraphs?|json|markdown|headings?|steps|numbered|email|outline|csv|format)\b/i },
    { id: "length", label: "Length", tip: "Give a size: words, sentences, characters or items.",
      test: /\b(\d+|one|two|three|four|five|ten)\s*(-\s*\d+\s*)?(words?|sentences?|characters?|chars|paragraphs?|bullets?|items?|lines?|options?|ideas?|variations?|slides?|names?|tips|ways|examples?|questions?|points?|titles?|headlines?|steps)\b|\b(under|max(imum)?|at most|no more than|short|brief)\b/i },
    { id: "tone", label: "Tone", tip: "Describe the voice: friendly, formal, direct, playful.",
      test: /\b(tone|voice|style|friendly|formal|casual|professional|playful|direct|warm|witty|confident|simple language|plain english)\b/i },
    { id: "constraints", label: "Rules to follow", tip: "Add what to avoid or must include.",
      test: /\b(don'?t|do not|avoid|never|without|must|only|no (emojis?|hashtags?|jargon))\b/i },
    { id: "example", label: "Example", tip: "Paste a sample of what good looks like.",
      test: /\b(e\.g\.|for example|example|such as|like this|sample)\b|["“][^"”]{12,}["”]/i }
  ];

  /* ---------- image checks ---------- */
  var IMAGE_CHECKS = [
    { id: "subject", label: "Subject", tip: "Name the main subject and what it is doing.", test: /\w{3,}/ },
    { id: "style", label: "Style or medium", tip: "Photo, watercolor, 3D render, pixel art…",
      test: /\b(photo|photograph|photorealistic|realistic|illustration|painting|watercolou?r|oil|3d|render|anime|cartoon|sketch|pixel|vector|flat|cinematic|claymation|digital art|style)\b/i },
    { id: "lighting", label: "Lighting", tip: "Golden hour, soft window light, neon, studio.",
      test: /\b(light|lighting|lit|sunlight|golden hour|sunset|sunrise|neon|shadow|backlit|studio|glow|night|overcast)\b/i },
    { id: "composition", label: "Framing", tip: "Close-up, wide shot, from above, centered.",
      test: /\b(close[- ]?up|wide|portrait|full[- ]body|overhead|top[- ]down|aerial|angle|shot|centered|framing|composition|background|foreground|lens|mm\b|macro)\b/i },
    { id: "color", label: "Colors or mood", tip: "Palette or feeling: muted pastels, moody, warm.",
      test: /\b(colou?rs?|palette|pastel|muted|vibrant|warm|cool|moody|monochrome|black and white|tones?|mood|cozy|dreamy|dark|bright)\b/i },
    { id: "ratio", label: "Aspect ratio", tip: "Square, 16:9, 4:5 for Instagram, 9:16 for Stories.",
      test: /\b(\d{1,2}\s*:\s*\d{1,2}|--ar|square|landscape|vertical|portrait orientation|widescreen)\b/i },
    { id: "avoid", label: "What to avoid", tip: "Text, watermarks, extra fingers, clutter.",
      test: /\b(no |avoid|without|--no|don'?t|do not|negative)\b/i }
  ];

  /* ---------- role guesses ---------- */
  var ROLES = [
    [/\b(ad|ads|campaign|landing page|copy|headline|slogan|marketing)\b/i, "an experienced direct-response copywriter"],
    [/\b(seo|keyword|blog|article|outline|meta description)\b/i, "an SEO content strategist"],
    [/\b(instagram|tiktok|linkedin|caption|reel|tweet|post|social)\b/i, "a social media copywriter"],
    [/\b(email|newsletter|subject line)\b/i, "an email marketer"],
    [/\b(product|listing|amazon|shopify|etsy|e-?commerce)\b/i, "an e-commerce copywriter"],
    [/\b(customer|support|complaint|refund|ticket)\b/i, "a senior customer support lead"],
    [/\b(code|function|bug|python|javascript|sql|api|script)\b/i, "a senior software engineer"],
    [/\b(resume|cv|cover letter|interview|job)\b/i, "a career coach and resume writer"],
    [/\b(business|strategy|swot|pricing|plan|startup)\b/i, "a practical business strategist"],
    [/\b(explain|teach|learn|lesson|student|study)\b/i, "a patient teacher who explains things simply"]
  ];

  var FORMATS = [
    [/\b(list|ideas|tips|ways|options|names)\b/i, "A numbered list. One line per item, with a short reason for each."],
    [/\b(compare|comparison|vs\.?|versus)\b/i, "A comparison table, followed by a one-paragraph recommendation."],
    [/\b(email|letter)\b/i, "A subject line, then the email body."],
    [/\b(description|listing)\b/i, "One short opening paragraph, then 3-5 bullet points of key details."],
    [/\b(plan|steps|how to|guide|process)\b/i, "Numbered steps, each starting with an action."],
    [/\b(code|function|script)\b/i, "The code in one block, then a short explanation of how to use it."]
  ];

  function firstMatch(pairs, text, fallback) {
    for (var i = 0; i < pairs.length; i++) if (pairs[i][0].test(text)) return pairs[i][1];
    return fallback;
  }

  function cleanTask(text) {
    var t = text.trim().replace(/\s+\n/g, "\n").replace(/\n{3,}/g, "\n\n");
    if (t && !/[.!?:]$/.test(t)) t += ".";
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  function analyze(text, mode) {
    var checks = mode === "image" ? IMAGE_CHECKS : TEXT_CHECKS;
    var results = checks.map(function (c) {
      return { id: c.id, label: c.label, tip: c.tip, ok: c.test.test(text) };
    });
    var have = results.filter(function (r) { return r.ok; }).length;
    return { results: results, score: Math.round((have / checks.length) * 100) };
  }

  function has(analysis, id) {
    return analysis.results.some(function (r) { return r.id === id && r.ok; });
  }

  function buildTextPrompt(text, a, opts) {
    var lines = [];
    var role = has(a, "role") ? null : firstMatch(ROLES, text, "an expert in this subject who gives specific, practical answers");
    if (role) lines.push("You are " + role + ".", "");
    lines.push("TASK:", cleanTask(text), "");
    if (!has(a, "context")) {
      lines.push("CONTEXT:",
        "- Who this is for: [AUDIENCE]",
        "- Background the answer depends on: [KEY FACTS, e.g. product, situation, what you've tried]", "");
    }
    lines.push("OUTPUT:");
    if (!has(a, "format")) lines.push("- Format: " + firstMatch(FORMATS, text, "Short paragraphs with clear headings where useful."));
    if (!has(a, "length")) lines.push("- Length: [LENGTH, e.g. under 200 words]");
    if (!has(a, "tone")) lines.push("- Tone: " + (opts.tone || "[TONE, e.g. friendly and direct]"));
    if (has(a, "format") && has(a, "length") && has(a, "tone")) lines.push("- Follow the format, length and tone given in the task exactly.");
    lines.push("");
    lines.push("RULES:");
    lines.push("- Use only the facts I give you. If something you need is missing, write [ASK: what you need] instead of guessing.");
    lines.push("- Be specific. Avoid filler phrases such as \"in today's fast-paced world\", \"unlock\" and \"game-changer\".");
    if (!has(a, "example")) lines.push("- Match this example of the quality I want, without copying its wording: [OPTIONAL: PASTE A SHORT EXAMPLE]");
    if (opts.questions) {
      lines.push("", "Before you answer, ask me up to 3 short questions about anything that would change your answer. Wait for my reply, then write it.");
    } else {
      lines.push("", "Before finishing, check your answer against every rule above and fix anything that breaks one.");
    }
    return lines.join("\n");
  }

  var IMAGE_TARGETS = {
    midjourney: { name: "Midjourney" },
    chatgpt: { name: "ChatGPT / DALL·E" },
    gemini: { name: "Gemini" },
    flux: { name: "Flux / Stable Diffusion" }
  };

  function ratioFromText(text) {
    var m = text.match(/\b(\d{1,2})\s*:\s*(\d{1,2})\b/);
    return m ? m[1] + ":" + m[2] : null;
  }

  function buildImagePrompt(text, a, opts) {
    var subject = text.trim().replace(/\s+/g, " ").replace(/[.\s]+$/, "");
    var parts = [subject];
    if (!has(a, "style")) parts.push("[STYLE, e.g. natural photograph, watercolor illustration, 3D render]");
    if (!has(a, "lighting")) parts.push("[LIGHTING, e.g. soft morning window light]");
    if (!has(a, "composition")) parts.push("[FRAMING, e.g. close-up at eye level, plain background]");
    if (!has(a, "color")) parts.push("[COLORS OR MOOD, e.g. warm muted tones]");
    var ratio = ratioFromText(text) || opts.ratio || "1:1";
    var avoid = has(a, "avoid") ? "" : "text, watermarks, logos, extra fingers, distorted faces";

    if (opts.target === "midjourney") {
      return parts.join(", ") + " --ar " + ratio + (avoid ? " --no text, watermark, logo" : "");
    }
    if (opts.target === "flux") {
      return parts.join(", ") + ", highly detailed, sharp focus" +
        "\n\nAspect ratio: " + ratio + (avoid ? "\nNegative prompt: text, watermark, logo, extra fingers, distorted face, blurry" : "");
    }
    return "Create an image of " + parts.join(". ").replace(/^(\w)/, function (c) { return c.toLowerCase(); }) + "." +
      "\nAspect ratio " + ratio + "." +
      (avoid ? "\nAvoid: " + avoid + "." : "") +
      "\nIf any words appear in the image, spell them exactly as written in quotes here: [EXACT TEXT, or delete this line].";
  }

  function optimize(text, opts) {
    opts = opts || {};
    var mode = opts.mode === "image" ? "image" : "text";
    var a = analyze(text, mode);
    var out = mode === "image" ? buildImagePrompt(text, a, opts) : buildTextPrompt(text, a, opts);
    var after = analyze(out.replace(/\[[^\]]*\]/g, ""), mode);
    return { mode: mode, analysis: a, prompt: out, placeholders: (out.match(/\[[A-Z][^\]]*\]/g) || []).length, scoreAfter: after.score };
  }

  root.PoloOptimizer = { optimize: optimize, analyze: analyze, MAX: MAX, IMAGE_TARGETS: IMAGE_TARGETS };

  /* ---------- page wiring ---------- */
  if (typeof document === "undefined") return;

  function escapeHtml(s) {
    var d = document.createElement("div");
    d.textContent = s;
    return d.innerHTML;
  }

  function init() {
    var form = document.getElementById("optimizer-form");
    if (!form) return;
    var input = document.getElementById("rough-prompt");
    var counter = document.getElementById("char-count");
    var modeInputs = form.querySelectorAll('input[name="mode"]');
    var textOpts = document.getElementById("text-options");
    var imageOpts = document.getElementById("image-options");
    var wrap = document.getElementById("optimizer-output-wrap");
    var output = document.getElementById("optimizer-output");
    var checklist = document.getElementById("optimizer-checklist");
    var summary = document.getElementById("optimizer-summary");

    function mode() {
      var m = form.querySelector('input[name="mode"]:checked');
      return m ? m.value : "text";
    }
    function syncMode() {
      var img = mode() === "image";
      textOpts.hidden = img;
      imageOpts.hidden = !img;
      input.placeholder = img
        ? "e.g. a cat sleeping on a windowsill"
        : "e.g. write a product description for my candle";
    }
    function syncCount() {
      counter.textContent = input.value.length + " / " + MAX;
    }

    modeInputs.forEach(function (r) { r.addEventListener("change", syncMode); });
    input.addEventListener("input", syncCount);
    input.addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") form.requestSubmit();
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var text = input.value.trim();
      if (!text) { input.focus(); return; }
      var res = optimize(text, {
        mode: mode(),
        tone: document.getElementById("tone-select").value,
        questions: document.getElementById("ask-questions").checked,
        target: document.getElementById("image-target").value,
        ratio: document.getElementById("image-ratio").value
      });
      output.textContent = res.prompt;
      checklist.innerHTML = res.analysis.results.map(function (r) {
        return "<li class=\"" + (r.ok ? "is-ok" : "is-missing") + "\"><strong>" + (r.ok ? "✓ " : "✗ ") +
          escapeHtml(r.label) + "</strong>" + (r.ok ? "" : " — " + escapeHtml(r.tip)) + "</li>";
      }).join("");
      var missing = res.analysis.results.filter(function (r) { return !r.ok; }).length;
      summary.textContent = missing
        ? "Your prompt covered " + (res.analysis.results.length - missing) + " of " + res.analysis.results.length +
          " parts. The rewrite adds the rest" + (res.placeholders ? ", with " + res.placeholders +
          " [BRACKETS] for details only you know. Fill them in before you paste it." : ".")
        : "Your prompt already covers every part. The rewrite only adds structure and a final self-check.";
      wrap.hidden = false;
      wrap.scrollIntoView({ behavior: "smooth", block: "start" });
      if (window.PoloTrack) window.PoloTrack("optimize_prompt", { mode: res.mode, score: res.analysis.score });
    });

    syncMode();
    syncCount();
  }

  document.addEventListener("DOMContentLoaded", init);
})(typeof window !== "undefined" ? window : globalThis);
