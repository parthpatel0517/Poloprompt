/* PoloPrompt — AI Video Story Prompt Generator (Sheru Bhai lion-boss trend).
   Builds a multi-clip short-video plan: one character reference image prompt,
   then one prompt per clip that repeats the character description word for
   word (the main trick for keeping a character consistent across separately
   generated clips), plus a caption. All characters and stories are original
   templates; no real people or brands are named. Runs in the browser; the
   core is exposed as window.PoloVideoStory for testing in Node. */
(function (root) {
  "use strict";

  var CHARACTERS = {
    lion: { name: "Sheru Bhai", cub: "lion-cub", look: "a lion-headed man with a thick golden mane, amber eyes, a calm confident expression and a human body, tall and broad-shouldered" },
    tiger: { name: "Tiger Bhai", cub: "tiger-cub", look: "a tiger-headed man with bold orange-and-black stripes, green eyes, a sharp confident expression and a human body, tall and athletic" },
    gorilla: { name: "Gorilla Bhai", cub: "baby-gorilla", look: "a gorilla-headed man with silver-grey fur on the head, deep brown eyes, a serious expression and a powerful human body" },
    wolf: { name: "Wolf Bhai", cub: "wolf-pup", look: "a wolf-headed man with grey-and-white fur, ice-blue eyes, a cool expression and a lean human body" }
  };

  var OUTFITS = {
    white: "a tailored white three-piece suit, a thick gold chain and polished white shoes",
    sherwani: "a black sherwani with gold embroidery and a gold watch",
    gold: "a shiny gold suit with a black shirt and dark sunglasses",
    navy: "a navy pinstripe suit, a burgundy tie and dark sunglasses"
  };

  var STYLES = {
    realistic: "Cinematic, photorealistic, shallow depth of field, rich warm color grading, 4K film look.",
    pixar: "Stylized 3D animation like a family animated feature film: soft lighting, expressive faces, clean bright colors.",
    anime: "Anime style: clean line art, dramatic lighting, vivid colors, dynamic camera angles."
  };

  // Each story is a list of scenes. {N} is the character's name.
  // Dialogue: [speaker, hinglish, hindi, english]; speaker "char" means the main character.
  var STORIES = {
    auction: {
      title: "The auction", hook: "{N} went to an auction. The rival didn't see this coming.",
      scenes: [
        { action: "A long black luxury car pulls up outside a grand auction house at night. Two bodyguards open the door and {N} steps out, adjusting his cuffs. Photographers' flashes go off.",
          setting: "marble steps and a red carpet outside an auction house at night", camera: "low-angle shot, slow push-in", sound: "camera shutters, crowd murmur, deep bass hit as he steps out" },
        { action: "In a packed auction hall, the auctioneer presents a rare golden lion statue. A smug rival in a shiny suit raises his paddle and smirks at {N}.",
          setting: "an elegant auction hall with chandeliers and rows of seated bidders", camera: "wide shot, then a quick cut to the rival's smirk", sound: "auctioneer's voice, polite applause",
          line: ["other", "Ek crore!", "एक करोड़!", "Ten million!"], speakerName: "the rival" },
        { action: "{N} calmly raises one finger without looking up from his gold watch, and speaks.",
          setting: "the same auction hall, front row", camera: "slow close-up on his face", sound: "silence falls over the room",
          line: ["char", "Das guna.", "दस गुना।", "Ten times that."] },
        { action: "The whole room gasps. The rival drops his paddle. The auctioneer bangs the gavel and points at {N}.",
          setting: "the same auction hall", camera: "fast cuts between shocked faces, then the gavel in slow motion", sound: "gasp, gavel bang, dramatic music sting" },
        { action: "{N} walks out of the auction house carrying the golden statue under one arm, then stops and looks straight into the camera.",
          setting: "the auction house steps at night, flashes going off", camera: "slow-motion tracking shot ending on a close-up", sound: "slow, powerful background music" }
      ]
    },
    hotel: {
      title: "The fully booked hotel", hook: "The hotel was fully booked. {N} had a solution.",
      scenes: [
        { action: "{N} walks into the lobby of a five-star hotel with two bodyguards behind him. Guests turn to look.",
          setting: "a luxurious hotel lobby with a marble floor and a huge chandelier", camera: "wide shot, slow dolly forward", sound: "soft lobby music, footsteps on marble" },
        { action: "The front-desk manager looks up from his screen and shakes his head apologetically.",
          setting: "the hotel's reception desk", camera: "over-the-shoulder shot from behind {N}", sound: "quiet keyboard clicks",
          line: ["other", "Sorry sir, hotel full hai.", "माफ़ कीजिए सर, होटल फुल है।", "Sorry sir, we're fully booked."], speakerName: "the manager" },
        { action: "{N} slides a black card across the desk and gives a slow, calm smile.",
          setting: "the reception desk", camera: "close-up on the card, then on his face", sound: "dramatic pause",
          line: ["char", "Toh hotel hi khareed lete hain.", "तो होटल ही ख़रीद लेते हैं।", "Then I'll buy the hotel."] },
        { action: "The manager's jaw drops. Staff rush out and line up, bowing, as {N} heads to the lift.",
          setting: "the hotel lobby", camera: "wide shot, then a slow-motion walk", sound: "music swells" }
      ]
    },
    kindness: {
      title: "The tea stall", hook: "{N} stopped for chai. The tea seller's life changed.",
      scenes: [
        { action: "{N}'s convoy stops beside a small roadside tea stall on a busy street. He steps out and walks up to the stall.",
          setting: "a busy city street with a small, worn tea stall", camera: "wide establishing shot, then a tracking shot", sound: "traffic, tea boiling, street chatter" },
        { action: "The elderly tea seller nervously pours tea into small glasses. Workers on the bench look up at {N} in surprise.",
          setting: "the tea stall, steam rising", camera: "medium shot", sound: "tea pouring, quiet murmurs" },
        { action: "{N} takes a sip, smiles and turns to everyone at the stall.",
          setting: "the tea stall", camera: "close-up", sound: "warm music begins",
          line: ["char", "Sabki chai meri taraf se.", "सबकी चाय मेरी तरफ़ से।", "Tea for everyone is on me."] },
        { action: "Cut to the next day: the tea seller stands in front of a brand-new, bright tea stall with his name on the sign, tearing up with joy. {N} waves from his car as it drives away.",
          setting: "the same street, a new tea stall", camera: "slow push-in on the seller, then a wide shot of the car leaving", sound: "emotional music" }
      ]
    },
    showroom: {
      title: "The car showroom", hook: "The salesman said it wasn't in his budget.",
      scenes: [
        { action: "{N} walks into a luxury car showroom in a plain long coat. A salesman barely looks up.",
          setting: "a bright luxury car showroom with gleaming supercars", camera: "wide shot from inside the showroom", sound: "soft showroom music" },
        { action: "The salesman glances at {N} and smirks while polishing a red supercar.",
          setting: "beside a red supercar", camera: "medium shot on the salesman", sound: "cloth squeaking on paint",
          line: ["other", "Yeh gaadi aapke budget mein nahi hai.", "यह गाड़ी आपके बजट में नहीं है।", "This car isn't in your budget."], speakerName: "the salesman" },
        { action: "{N} takes off his long coat to reveal his full outfit, then looks around the showroom.",
          setting: "the middle of the showroom", camera: "slow 360-degree orbit around him", sound: "bass drop",
          line: ["char", "Saari gaadiyan pack kar do.", "सारी गाड़ियाँ पैक कर दो।", "Pack all of them."] },
        { action: "The salesman freezes. The showroom owner runs out and shakes {N}'s hand while staff tie giant bows on every car.",
          setting: "the showroom floor", camera: "quick cuts, ending on a wide shot", sound: "upbeat music" }
      ]
    },
    chhota: {
      title: "The toy shop", hook: "His son wanted one toy. {N} had a bigger idea.",
      scenes: [
        { action: "{N} walks into a big toy shop holding the hand of his son, a small boy with a {CUB} head and a tiny matching outfit.",
          setting: "a colorful toy shop with tall shelves", camera: "wide shot at child's eye level", sound: "cheerful shop music" },
        { action: "The little cub-headed boy points excitedly at a giant toy car in the window.",
          setting: "in front of the toy shop window", camera: "close-up on the boy's face", sound: "excited gasp",
          line: ["other", "Papa, woh wala chahiye!", "पापा, वो वाला चाहिए!", "Dad, I want that one!"], speakerName: "the boy" },
        { action: "{N} kneels down to his son's level, smiles and ruffles the boy's hair.",
          setting: "the toy shop", camera: "medium shot, both faces in frame", sound: "soft music",
          line: ["char", "Poori dukaan le lo, beta.", "पूरी दुकान ले लो, बेटा।", "Take the whole shop, son."] },
        { action: "The boy cheers and runs through the aisles as staff pile toys into a line of carts behind {N}.",
          setting: "the toy shop aisles", camera: "tracking shot following the boy", sound: "laughter, upbeat music" }
      ]
    },
    uttarayan: {
      title: "The Uttarayan kite battle", hook: "A rival cut every kite on Uttarayan. Then {N} came up to the terrace.",
      scenes: [
        { action: "Early morning on Uttarayan. Every rooftop in the old city is packed and the sky is full of colourful kites. {N} steps onto the tallest terrace holding a large firki spool, while a helper carries a stack of kites behind him.",
          setting: "old-city rooftops in Gujarat on a clear winter morning, the sky full of paper kites", camera: "wide establishing shot of the rooftops, then a low-angle shot as he arrives", sound: "festive music from speakers, people shouting, wind" },
        { action: "On the next rooftop, a cocky rival cuts another kite and laughs, pointing at {N}.",
          setting: "the neighbouring terrace", camera: "medium shot on the rival, then his kite cutting another in the sky", sound: "cheering from his rooftop",
          line: ["other", "Kai po che! Agla number tera!", "काई पो छे! अगला नंबर तेरा!", "Kai po che! You're next!"], speakerName: "the rival" },
        { action: "{N} calmly launches a single kite. It climbs high and steady above all the others. He glances at the rival.",
          setting: "his terrace, the kite rising into a bright blue sky", camera: "slow close-up on his face, then a tracking shot following the kite up", sound: "music drops to a low beat",
          line: ["char", "Patang meri, aasmaan bhi mera.", "पतंग मेरी, आसमान भी मेरा।", "The kite is mine, and so is the sky."] },
        { action: "With one smooth pull, {N}'s kite cuts the rival's kite, which drifts away. The whole neighbourhood cheers. {N} hands out kites and chikki to the children on his terrace.",
          setting: "the rooftops, children gathering around him", camera: "the cut in slow motion, then fast cuts of cheering rooftops, ending on a wide shot", sound: "a huge cheer, festival music kicks back in",
          line: ["other", "Kai po che!", "काई पो छे!", "Kai po che!"], speakerName: "the whole neighbourhood" }
      ]
    },
    newyear: {
      title: "The New Year party", hook: "The New Year party was full. Then {N} arrived.",
      scenes: [
        { action: "Minutes before midnight on New Year's Eve, a long queue of disappointed partygoers waits outside a glowing rooftop club. {N} steps out of his car and walks to the front of the line.",
          setting: "a city rooftop club entrance at night, string lights and a velvet rope", camera: "wide shot, then a tracking shot behind him", sound: "muffled party music, crowd chatter, distant firecrackers" },
        { action: "A big bouncer steps in front of the rope, arms crossed, and shakes his head.",
          setting: "the club entrance, velvet rope", camera: "low-angle shot on the bouncer", sound: "music thumping behind the door",
          line: ["other", "Sir, party full hai. Entry band.", "सर, पार्टी फुल है। एंट्री बंद।", "Sir, the party's full. No more entry."], speakerName: "the bouncer" },
        { action: "{N} lowers his sunglasses, looks back at the whole waiting crowd, then at the bouncer.",
          setting: "the club entrance", camera: "slow close-up on his face", sound: "music cuts out, dramatic pause",
          line: ["char", "Aaj raat sabki entry meri taraf se.", "आज रात सबकी एंट्री मेरी तरफ़ से।", "Tonight, everyone's entry is on me."] },
        { action: "The rope drops and the cheering crowd floods onto the rooftop. The clock strikes midnight and the sky fills with fireworks as {N} raises a glass, standing in the middle of the party.",
          setting: "the rooftop dance floor under a sky full of fireworks", camera: "crane shot rising up from the crowd to the fireworks, then back down to him", sound: "countdown cheers, fireworks, party music drops",
          line: ["char", "Naya saal, naya record.", "नया साल, नया रिकॉर्ड।", "New year, new record."] }
      ]
    }
  };

  var LANG_INDEX = { hinglish: 1, hindi: 2, english: 3 };
  var LANG_NAME = { hinglish: "Hindi (written in Roman letters)", hindi: "Hindi", english: "English" };
  var AVOID = "on-screen text, subtitles, logos, watermarks, real brand names, extra limbs, distorted faces";

  var CUB = "";
  function fill(s, name) { return s.replace(/\{N\}/g, name).replace(/\{CUB\}/g, CUB); }

  function build(opts) {
    opts = opts || {};
    var isCustom = opts.character === "custom";
    var ch = CHARACTERS[opts.character] || CHARACTERS.lion;
    var name = (opts.name || "").trim() || (isCustom ? "[NAME]" : ch.name);
    CUB = isCustom ? "smaller, younger version of the main character's" : ch.cub;
    var look = isCustom ? ((opts.customLook || "").trim() || "[DESCRIBE YOUR CHARACTER]") : ch.look;
    var outfit = opts.outfit === "custom" ? ((opts.customOutfit || "").trim() || "[DESCRIBE THE OUTFIT]") : (OUTFITS[opts.outfit] || OUTFITS.white);
    var style = STYLES[opts.style] || STYLES.realistic;
    var lang = opts.lang || "hinglish";
    var sound = opts.sound !== false;
    var story = STORIES[opts.story] || STORIES.auction;
    var custom = opts.story === "custom";
    var beats = custom
      ? (opts.customBeats || "").split(/\n+/).map(function (b) { return b.trim(); }).filter(Boolean).slice(0, 8)
      : null;

    // The exact same sentence goes into every clip: that's what keeps him looking the same.
    var charBlock = name + " is " + look + ", wearing " + outfit + ".";

    var reference = [
      "Character reference sheet of " + name + ": " + look + ", wearing " + outfit + ".",
      "Show the character full body from the front, from the side and from three-quarters, plus one close-up of the face, all on a plain light-grey background with even studio lighting.",
      style.replace(/\.$/, "") + ". Same face, mane or fur, outfit and colors in every view. No text, no logos, no watermark.",
      "Aspect ratio 16:9."
    ].join("\n");

    var sceneList = custom
      ? beats.map(function (b) { return { action: /[.!?]$/.test(b) ? b : b + ".", setting: "", camera: "", sound: "" }; })
      : story.scenes;

    var scenes = sceneList.map(function (sc, i) {
      var lines = [];
      lines.push("Clip " + (i + 1) + " of " + sceneList.length + ". Vertical 9:16, about 8 seconds.");
      lines.push("Character: " + charBlock);
      lines.push("Action: " + fill(sc.action, name));
      if (sc.setting) lines.push("Setting: " + fill(sc.setting, name) + ".");
      if (sc.camera) lines.push("Camera: " + fill(sc.camera, name) + ".");
      lines.push("Style: " + style);
      var line = sc.line && lang !== "none" ? sc.line : null;
      if (sound) {
        if (sc.sound) lines.push("Sound: " + sc.sound + ".");
        if (line) {
          var who = line[0] === "char" ? name + ", in a deep, calm voice" : (sc.speakerName || "another character");
          lines.push("Dialogue in " + LANG_NAME[lang] + ", spoken by " + who + ": \"" + line[LANG_INDEX[lang]] + "\"");
        }
      }
      lines.push("Avoid: " + AVOID + ".");
      return { text: lines.join("\n"), voiceover: !sound && line ? (line[0] === "char" ? name : cap(sc.speakerName || "another character")) + ": \"" + line[LANG_INDEX[lang]] + "\"" : "" };
    });

    var tags = ["#" + name.replace(/[^\p{L}\p{N}]+/gu, ""), "#AIVideo", "#AIReels", "#" + (opts.character === "lion" || !opts.character ? "LionBoss" : "AICharacter"), "#Shorts"];
    var hook = custom ? name + "'s new story. Wait for the ending." : fill(story.hook, name);
    var caption = hook + "\n\nMade with AI.\n\n" + tags.join(" ");

    return { name: name, reference: reference, scenes: scenes, caption: caption, count: scenes.length, charBlock: charBlock };
  }

  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  root.PoloVideoStory = { build: build, STORIES: STORIES, CHARACTERS: CHARACTERS, OUTFITS: OUTFITS };

  /* ---------- page wiring ---------- */
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c];
    });
  }
  function init() {
    if (typeof document === "undefined") return;
    var form = document.getElementById("story-form");
    if (!form) return;
    var $ = function (id) { return document.getElementById(id); };
    function sync() {
      $("custom-look-wrap").hidden = $("story-character").value !== "custom";
      $("custom-outfit-wrap").hidden = $("story-outfit").value !== "custom";
      $("custom-beats-wrap").hidden = $("story-plot").value !== "custom";
      var ch = CHARACTERS[$("story-character").value];
      $("story-name").placeholder = ch ? ch.name : "Your character's name";
    }
    form.addEventListener("change", sync);
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if ($("story-plot").value === "custom" && !$("custom-beats").value.trim()) { $("custom-beats").focus(); return; }
      var res = build({
        character: $("story-character").value, name: $("story-name").value, customLook: $("custom-look").value,
        outfit: $("story-outfit").value, customOutfit: $("custom-outfit").value, story: $("story-plot").value,
        customBeats: $("custom-beats").value, style: $("story-style").value, lang: $("story-lang").value,
        sound: $("story-sound").checked
      });
      $("story-reference").textContent = res.reference;
      $("story-scenes").innerHTML = res.scenes.map(function (s, i) {
        return "<div class=\"story-scene\"><div class=\"output-head\"><h4>Clip " + (i + 1) + "</h4>" +
          "<button class=\"btn btn-copy\" data-copy-target=\"#story-scene-" + i + "\">Copy</button></div>" +
          "<pre class=\"output-block\" id=\"story-scene-" + i + "\">" + escapeHtml(s.text) + "</pre>" +
          (s.voiceover ? "<p class=\"muted field-hint\">Voiceover to record yourself: " + escapeHtml(s.voiceover) + "</p>" : "") + "</div>";
      }).join("");
      $("story-caption").textContent = res.caption;
      $("story-count").textContent = res.count;
      $("story-output-wrap").hidden = false;
      $("story-output-wrap").scrollIntoView({ behavior: "smooth", block: "start" });
      if (window.PoloTrack) window.PoloTrack("video_story_prompt", { story: $("story-plot").value, character: $("story-character").value });
    });
    sync();
  }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", init);
})(typeof window !== "undefined" ? window : globalThis);
