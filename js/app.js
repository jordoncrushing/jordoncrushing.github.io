/* Rushing–McGowan family record. Static, no build. Edit data/family.json. */
(function () {
  var CONF = {
    confirmed: { label: "Confirmed" },
    likely: { label: "Likely" },
    possible: { label: "Possible" },
    lead: { label: "Lead only" }
  };

  var VIEWS = ["tree", "fan", "artifacts", "timeline", "places", "summary"];
  var sheetTab = "story";

  var DASH = {
    confirmed: null,
    "confirmed-as-named": null,
    "confirmed-published": null,
    "named-by-family": "5 4",
    "not-supported": "3 3",
    likely: "8 6",
    possible: "1.5 5.5",
    lead: "2 4 10 4",
    unproven: "2 4",
    "no-evidence": "2 4"
  };

  var data = null;
  var byId = {};
  var layout = null;
  var state = { view: "tree", person: null, q: "", collaterals: true };
  var treeView = null;
  var fanView = null;
  var suppress = false;

  function $(id) { return document.getElementById(id); }

  function el(tag, attrs, kids) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        var value = attrs[key];
        if (value == null || value === false) return;
        if (key === "class") node.className = value;
        else if (key === "text") node.textContent = value;
        else if (key === "style") {
          if (typeof value === "string") node.setAttribute("style", value);
          else Object.assign(node.style, value);
        }
        else node.setAttribute(key, value === true ? "" : value);
      });
    }
    (kids || []).forEach(function (kid) {
      if (kid == null || kid === false) return;
      node.appendChild(typeof kid === "string" ? document.createTextNode(kid) : kid);
    });
    return node;
  }

  function confLabel(key) {
    return (CONF[key] && CONF[key].label) || key || "";
  }

  function lineName(id) {
    var line = (data.lines || []).filter(function (l) { return l.id === id; })[0];
    return line ? line.name : "";
  }

  function lifeLine(person) {
    if (!person || person.living) return "";
    var birth = person.birth && person.birth.date;
    var death = person.death && person.death.date;
    if (birth && death) return birth + " – " + death;
    if (death) return "Died " + death;
    if (birth) return "Born " + birth;
    if (person.death && person.death.note) return person.death.note;
    return "";
  }

  function placeBits(person) {
    if (!person || person.living) return [];
    var birth = person.birth && person.birth.place;
    var death = person.death && person.death.place;
    var bits = [];
    if (birth) bits.push("Born " + birth);
    if (death && death !== birth) bits.push("Died " + death);
    else if (death && !birth) bits.push(death);
    return bits;
  }

  function placeLine(person) {
    return placeBits(person).join(" · ");
  }

  function sourceById(id) {
    return (data.sources || []).filter(function (s) { return s.id === id; })[0];
  }

  function load() {
    $("status").hidden = false;
    fetch(new URL("data/family.json", document.baseURI).href)
      .then(function (res) {
        if (!res.ok) throw new Error("Could not read data/family.json");
        return res.json();
      })
      .then(function (json) {
        data = json;
        byId = {};
        data.people.forEach(function (p) { byId[p.id] = p; });
        layout = FamilyLayout.layout(data, { collaterals: true });
        $("status").hidden = true;
        buildChrome();
        renderTree();
        renderFan();
        renderArtifacts();
        renderTimeline();
        renderSummary();
        bindGlobal();
        applyHash(true);
        requestAnimationFrame(function () { openTreeHome(true); });
      })
      .catch(function (err) {
        console.error(err);
        $("status").hidden = false;
        $("status").textContent = "The record did not open. " + ((err && err.message) || "");
      });
  }

  function buildChrome() {
    var colors = $("legend-colors");
    colors.textContent = "";
    data.lines.forEach(function (line) {
      colors.appendChild(el("span", null, [
        el("i", { class: "dot", style: "background:" + cssVar(line.id) }),
        line.name
      ]));
    });

    var jump = $("gen-jump");
    jump.textContent = "";
    layout.bands.forEach(function (band) {
      var btn = el("button", { type: "button", class: "chip", text: shortGen(band.label) });
      btn.addEventListener("click", function () { focusGeneration(band.gen); });
      jump.appendChild(btn);
    });

    var lines = $("line-jump");
    lines.textContent = "";
    ["rushing", "branscomb", "mcgowan", "solis"].forEach(function (id) {
      var btn = el("button", { type: "button", class: "chip", text: lineName(id) });
      btn.addEventListener("click", function () { focusLine(id); });
      lines.appendChild(btn);
    });

    mountZoom($("tree-zoom"), function () { return treeView; }, function () { focusTree(data.meta.subjectId); }, function () { fitTree(); });
    mountZoom($("fan-zoom"), function () { return fanView; }, function () { focusFan(); }, function () { fitFan(); });

    document.querySelectorAll("[data-view]").forEach(function (btn) {
      if (btn.closest(".viewport, .panel")) return;
      btn.addEventListener("click", function () { show(btn.getAttribute("data-view"), state.person, false); });
    });
  }

  function cssVar(line) {
    return "var(--line-" + line + ")";
  }

  function shortGen(label) {
    if (label.indexOf("Jordon") === 0) return "Jordon";
    return label.replace("-grandparents", "").replace("grandparents", "grandparents");
  }

  function mountZoom(host, getView, onReset, onFit) {
    function control(label, word, path, fn) {
      var b = el("button", { type: "button", "aria-label": label });
      b.innerHTML = path;
      b.appendChild(el("span", { class: "zoom-word", text: word }));
      b.addEventListener("click", fn);
      return b;
    }
    host.appendChild(control("Zoom in", "+", plusIcon(), function () { zoomBy(getView(), 1.18); }));
    host.appendChild(control("Zoom out", "−", minusIcon(), function () { zoomBy(getView(), 1 / 1.18); }));
    host.appendChild(control("Fit the whole tree", "Fit", fitIcon(), onFit));
    host.appendChild(control("Center the near family", "Family", focusIcon(), function () { openTreeHome(false); }));
    if (host.id === "tree-zoom") {
      var key = el("button", { type: "button", class: "key-btn", "aria-label": "Show the key", text: "Key" });
      key.addEventListener("click", function () {
        $("legend").classList.toggle("show");
        $("legend").hidden = !$("legend").classList.contains("show");
      });
      host.appendChild(key);
      var extra = el("button", {
        type: "button",
        class: "extend-btn",
        "aria-pressed": "true",
        "aria-label": "Show siblings and extended relatives"
      });
      extra.appendChild(el("span", { class: "zoom-word", text: "Siblings" }));
      extra.addEventListener("click", function () {
        state.collaterals = !state.collaterals;
        extra.setAttribute("aria-pressed", state.collaterals ? "true" : "false");
        layout = FamilyLayout.layout(data, { collaterals: state.collaterals });
        paintTree();
        if (treeView) fitTree();
      });
      host.appendChild(extra);
      var fanBtn = el("button", { type: "button", class: "key-btn", "aria-label": "Open the fan chart", text: "Fan" });
      fanBtn.addEventListener("click", function () { show("fan", state.person, false); });
      host.appendChild(fanBtn);
    }
  }

  function plusIcon() { return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 5v14M5 12h14" stroke-linecap="round"/></svg>'; }
  function minusIcon() { return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 12h14" stroke-linecap="round"/></svg>'; }
  function fitIcon() { return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" stroke-linecap="round"/></svg>'; }
  function focusIcon() { return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3" stroke-linecap="round"/></svg>'; }

  function renderTree() {
    paintTree();
    if (!treeView) treeView = makeView($("tree-canvas"), $("tree-stage"), 0.22, 2.1);
  }

  function paintTree() {
    var stage = $("tree-stage");
    stage.textContent = "";
    stage.style.width = layout.bounds.w + "px";
    stage.style.height = layout.bounds.h + "px";

    var head = el("div", { class: "poster-head" }, [
      el("p", { text: "A family record · 8 December 2026" }),
      el("h2", null, ["The family of ", el("em", { text: "Jordon Rushing" })]),
    ]);
    var threads = el("div", { class: "threads" });
    ["rushing", "branscomb", "mcgowan", "solis"].forEach(function (id) {
      threads.appendChild(el("span", null, [
        el("i", { style: "background:" + cssVar(id) }),
        lineName(id)
      ]));
    });
    head.appendChild(threads);
    stage.appendChild(head);

    layout.bands.forEach(function (band, i) {
      stage.appendChild(el("div", {
        class: "band",
        style: "top:" + band.y + "px;height:" + band.h + "px;opacity:" + (i % 2 ? "1" : "0.35")
      }));
    });

    var svg = svgEl("svg", { class: "edges", width: layout.bounds.w, height: layout.bounds.h });
    layout.edges.forEach(function (edge) {
      if (edge.d || edge.kind === "child") svg.appendChild(edgePath(edge));
      else if (edge.kind === "spouse" || edge.kind === "sibling") svg.appendChild(linkPath(edge));
    });
    stage.appendChild(svg);

    Object.keys(layout.positions).forEach(function (id) {
      stage.appendChild(personCard(byId[id], layout.positions[id]));
    });

    if (!stage.dataset.bound) {
      stage.dataset.bound = "1";
      stage.addEventListener("click", function (event) {
      if (treeView.dragged) { treeView.dragged = false; return; }
      var card = event.target.closest && event.target.closest(".card");
      if (card) openPerson(card.getAttribute("data-id"));
      });
    }
  }

  function personCard(person, pos) {
    if (person.id === data.meta.subjectId) {
      var rootKids = [
        el("span", { class: "card-role", text: "Living" }),
        el("span", { class: "card-name", text: person.shortName || person.name })
      ];
      var root = el("button", {
        type: "button",
        class: "card is-root",
        "data-id": person.id,
        "data-line": person.line,
        "aria-label": person.name + ", Living"
      }, rootKids);
      root.style.left = pos.x + "px";
      root.style.top = pos.y + "px";
      root.style.width = pos.w + "px";
      root.style.height = pos.h + "px";
      return root;
    }
    var kids = [
      el("span", { class: "card-role", text: person.role || person.relation || "" })
    ];
    if (person.notable && pos.direct) kids.push(el("span", { class: "card-notable", text: person.notable }));
    kids.push(el("span", { class: "card-name", text: person.shortName || person.name }));
    var life = lifeLine(person);
    if (life) kids.push(el("span", { class: "card-meta", text: life }));
    placeBits(person).forEach(function (bit) {
      kids.push(el("span", { class: "card-place", text: bit }));
    });
    if (person.confidence && !person.living) {
      kids.push(el("span", { class: "badge " + person.confidence, text: confLabel(person.confidence) }));
    }
    var btn = el("button", {
      type: "button",
      class: "card" + (pos.direct ? "" : " is-side") + (person.id === data.meta.subjectId ? " is-root" : ""),
      "data-id": person.id,
      "data-line": person.line,
      "data-confidence": person.living ? "" : person.confidence,
      "aria-label": person.living ? person.name + ", " + (person.relation || person.role || "") : person.name + ", " + (person.relation || "") + ", " + confLabel(person.confidence)
    }, kids);
    btn.style.left = pos.x + "px";
    btn.style.top = pos.y + "px";
    btn.style.width = pos.w + "px";
    btn.style.height = pos.h + "px";
    return btn;
  }

  function edgePath(edge) {
    var person = byId[edge.from];
    var d = edge.d || ortho(edge.x1, edge.y1, edge.x2, edge.y2, edge.channel);
    var path = svgEl("path", {
      class: "edge",
      d: d,
      stroke: "var(--line-" + (person ? person.line : "rushing") + ")",
      "stroke-width": edge.confidence === "lead" ? "1.25" : "1.7",
      "stroke-opacity": edge.confidence === "lead" ? "0.75" : "0.9"
    });
    var dash = DASH[edge.confidence];
    if (dash) path.setAttribute("stroke-dasharray", dash);
    return path;
  }

  function linkPath(edge) {
    var a = layout.positions[edge.from];
    var b = layout.positions[edge.to];
    if (!a || !b) return svgEl("g");
    var x1 = edge.x1 != null ? edge.x1 : a.x + a.w / 2;
    var y1 = edge.y1 != null ? edge.y1 : a.y + a.h / 2;
    var x2 = edge.x2 != null ? edge.x2 : b.x + b.w / 2;
    var y2 = edge.y2 != null ? edge.y2 : b.y + b.h / 2;
    var path = svgEl("path", {
      class: "edge kind-" + edge.kind,
      d: "M " + x1 + " " + y1 + " C " + x1 + " " + ((y1 + y2) / 2) + ", " + x2 + " " + ((y1 + y2) / 2) + ", " + x2 + " " + y2,
      "stroke-width": "1.3"
    });
    var dash = DASH[edge.confidence];
    if (dash) path.setAttribute("stroke-dasharray", dash);
    return path;
  }

  function ortho(x1, y1, x2, y2, channel) {
    if (channel == null || Math.abs(x1 - x2) < 8) {
      var mid = (y1 + y2) / 2;
      return "M " + x1 + " " + y1 + " C " + x1 + " " + mid + ", " + x2 + " " + mid + ", " + x2 + " " + y2;
    }
    var dir = x2 >= x1 ? 1 : -1;
    var room = Math.min(Math.abs(x2 - x1) / 2, Math.abs(channel - y1) / 2, Math.abs(y2 - channel) / 2);
    var r = Math.max(0, Math.min(14, room));
    if (r < 4) return "M " + x1 + " " + y1 + " L " + x1 + " " + channel + " L " + x2 + " " + channel + " L " + x2 + " " + y2;
    return [
      "M " + x1 + " " + y1,
      "L " + x1 + " " + (channel - r),
      "Q " + x1 + " " + channel + " " + (x1 + dir * r) + " " + channel,
      "L " + (x2 - dir * r) + " " + channel,
      "Q " + x2 + " " + channel + " " + x2 + " " + (channel + r),
      "L " + x2 + " " + y2
    ].join(" ");
  }

  function svgEl(name, attrs) {
    var node = document.createElementNS("http://www.w3.org/2000/svg", name);
    if (attrs) Object.keys(attrs).forEach(function (key) {
      if (attrs[key] != null) node.setAttribute(key, attrs[key]);
    });
    return node;
  }

  function renderFan() {
    var wedges = FamilyLayout.fan(layout.graph);
    var cx = 520;
    var cy = 520;
    var inner = 78;
    var maxDepth = 1;
    wedges.forEach(function (w) { if (w.depth > maxDepth) maxDepth = w.depth; });
    var ring = maxDepth > 8 ? 40 : maxDepth > 6 ? 48 : 58;
    var maxR = inner + maxDepth * ring + 10;
    var size = maxR * 2 + 40;
    var stage = $("fan-stage");
    stage.textContent = "";
    stage.style.width = size + "px";
    stage.style.height = size + "px";
    var svg = svgEl("svg", { width: size, height: size, viewBox: "0 0 " + size + " " + size, role: "img", "aria-label": "Fan chart of Jordon Rushing’s ancestors" });
    var defs = svgEl("defs");
    svg.appendChild(defs);
    var shift = size / 2 - cx;
    wedges.forEach(function (w) {
      var person = byId[w.id];
      if (!person) return;
      var r0 = inner + (w.depth - 1) * ring;
      var r1 = r0 + ring - 4;
      var pad = Math.min(0.8, (w.a1 - w.a0) * 0.06);
      var d = wedgePath(cx + shift, cy + shift, r0, r1, w.a0 + pad, w.a1 - pad);
      var clipId = "clip-" + person.id;
      var clip = svgEl("clipPath", { id: clipId });
      clip.appendChild(svgEl("path", { d: d }));
      defs.appendChild(clip);
      var g = svgEl("g", {
        class: "wedge-group line-" + person.line + " tone-" + tone(person.confidence),
        "data-id": person.id,
        "clip-path": "url(#" + clipId + ")"
      });
      g.appendChild(svgEl("path", { class: "wedge", d: d }));
      var title = svgEl("title");
      title.textContent = person.name + " — " + confLabel(person.confidence);
      g.appendChild(title);
      g.setAttribute("aria-label", person.name + ", " + confLabel(person.confidence));
      var span = w.a1 - w.a0;
      if (span > 3.2) {
        var mid = (((w.a0 + w.a1) / 2) % 360 + 360) % 360;
        var radius = r0 + (r1 - r0) * 0.56;
        var pt = polar(cx + shift, cy + shift, radius, mid);
        var rot = mid;
        if (mid > 90 && mid < 270) rot += 180;
        var fitted = fitFanLabel(person, span, radius);
        var text = svgEl("text", {
          x: pt[0],
          y: pt[1],
          "text-anchor": "middle",
          "dominant-baseline": "middle",
          transform: "rotate(" + rot + " " + pt[0] + " " + pt[1] + ")",
          "font-size": fitted.size
        });
        text.textContent = fitted.label;
        g.appendChild(text);
        var life = lifeLine(person);
        if (life && span > 24 && !person.living && fitted.label.length < 22) {
          var innerPt = polar(cx + shift, cy + shift, radius - 13, mid);
          var sub = svgEl("text", {
            x: innerPt[0],
            y: innerPt[1],
            "text-anchor": "middle",
            "dominant-baseline": "middle",
            transform: "rotate(" + rot + " " + innerPt[0] + " " + innerPt[1] + ")",
            "font-size": 9,
            "font-family": "Outfit, sans-serif"
          });
          sub.textContent = life;
          g.appendChild(sub);
        }
      }
      svg.appendChild(g);
    });

    svg.appendChild(svgEl("circle", {
      cx: cx + shift, cy: cy + shift, r: inner - 8,
      fill: "var(--card)", stroke: "var(--gold)", "stroke-width": "1.25"
    }));
    var name = svgEl("text", { class: "fan-center-name", x: cx + shift, y: cy + shift - 4, "text-anchor": "middle" });
    name.textContent = "Jordon";
    var sub = svgEl("text", { class: "fan-center-sub", x: cx + shift, y: cy + shift + 16, "text-anchor": "middle" });
    sub.textContent = "RUSHING";
    svg.appendChild(name);
    svg.appendChild(sub);
    stage.appendChild(svg);

    fanView = makeView($("fan-canvas"), stage, 0.22, 3.2);
    stage.addEventListener("click", function (event) {
      if (fanView.dragged) { fanView.dragged = false; return; }
      var group = event.target.closest && event.target.closest(".wedge-group");
      if (group) openPerson(group.getAttribute("data-id"));
    });
    svg.addEventListener("click", function (event) {
      if (event.target.closest && event.target.closest(".wedge-group")) return;
      if (fanView.dragged) { fanView.dragged = false; return; }
      openPerson(data.meta.subjectId);
    });
    fanView.center = { x: size / 2, y: size / 2, r: maxR };
  }

  function tone(confidence) {
    if (confidence === "lead") return "lead";
    if (confidence === "possible") return "possible";
    return "solid";
  }

  function fitFanLabel(person, span, radius) {
  var arc = radius * span * Math.PI / 180;
  var options = [];
  if (span < 18 && person.fanName) options.push(person.fanName);
  if (person.shortName) options.push(person.shortName);
  if (person.fanName) options.push(person.fanName);
  options.push(person.name);
  options.push(lastName(person));
  var size = span > 36 ? 14 : span > 20 ? 12 : span > 12 ? 10 : span > 7 ? 8 : 7;
  var i;
  for (i = 0; i < options.length; i++) {
    var label = options[i];
    if (!label) continue;
    if (label.length * size * 0.5 <= arc * 0.88) return { label: label, size: size };
  }
  var surname = lastName(person);
  var fitted = size;
  while (surname.length * fitted * 0.5 > arc * 0.9 && fitted > 8) fitted -= 1;
  return { label: surname, size: fitted };
}

function lastName(person) {
    var name = person.shortName || person.name;
    var parts = name.replace(/[“”"]/g, "").split(" ");
    return parts[parts.length - 1];
  }

  function polar(cx, cy, r, deg) {
    var a = (deg - 90) * Math.PI / 180;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  }

  function wedgePath(cx, cy, r0, r1, a0, a1) {
    var large = a1 - a0 > 180 ? 1 : 0;
    var p0 = polar(cx, cy, r1, a0);
    var p1 = polar(cx, cy, r1, a1);
    var p2 = polar(cx, cy, r0, a1);
    var p3 = polar(cx, cy, r0, a0);
    return "M " + p0[0] + " " + p0[1] +
      " A " + r1 + " " + r1 + " 0 " + large + " 1 " + p1[0] + " " + p1[1] +
      " L " + p2[0] + " " + p2[1] +
      " A " + r0 + " " + r0 + " 0 " + large + " 0 " + p3[0] + " " + p3[1] + " Z";
  }

  function makeView(viewport, stage, min, max) {
    var view = { el: viewport, stage: stage, scale: 1, tx: 0, ty: 0, min: min, max: max, pointers: new Map() };
    var paintQueued = false;
    var coastId = 0;
    var velX = 0;
    var velY = 0;
    var DRAG_THRESHOLD = 5;

    function paint() {
      if (!isFinite(view.tx) || !isFinite(view.ty) || !isFinite(view.scale) || view.scale <= 0) {
        view.tx = 0;
        view.ty = 0;
        view.scale = 1;
      }
      view.scale = clamp(view.scale, view.min, view.max);
      stage.style.transform = "translate3d(" + view.tx + "px," + view.ty + "px,0) scale(" + view.scale + ")";
    }
    function requestPaint() {
      if (paintQueued) return;
      paintQueued = true;
      requestAnimationFrame(function () {
        paintQueued = false;
        paint();
        if (view === treeView) markClippedCards();
      });
    }
    function stopCoast() {
      if (coastId) cancelAnimationFrame(coastId);
      coastId = 0;
      velX = 0;
      velY = 0;
    }
    function apply(animate) {
      stopCoast();
      stage.style.transition = animate ? "transform .42s cubic-bezier(.22,.7,.2,1)" : "none";
      paint();
      if (view === treeView) {
        placeGenLabels();
        markClippedCards();
      }
    }
    view.apply = apply;
    view.requestPaint = requestPaint;

    function localPoint(clientX, clientY, rect) {
      return { x: clientX - rect.left, y: clientY - rect.top };
    }
    function zoomByFactor(clientX, clientY, factor, animate) {
      var rect = viewport.getBoundingClientRect();
      var p = localPoint(clientX, clientY, rect);
      var next = clamp(view.scale * factor, view.min, view.max);
      if (next === view.scale) return;
      var k = next / view.scale;
      view.tx = p.x - (p.x - view.tx) * k;
      view.ty = p.y - (p.y - view.ty) * k;
      view.scale = next;
      if (animate) apply(true);
      else {
        stage.style.transition = "none";
        requestPaint();
      }
    }
    view.zoomByFactor = zoomByFactor;

    var wheelDY = 0;
    var wheelX = 0;
    var wheelY = 0;
    var wheelQueued = false;
    viewport.addEventListener("wheel", function (event) {
      event.preventDefault();
      stopCoast();
      var dy = event.deltaY;
      if (event.deltaMode === 1) dy *= 16;
      else if (event.deltaMode === 2) dy *= viewport.clientHeight;
      wheelDY += dy;
      wheelX = event.clientX;
      wheelY = event.clientY;
      if (wheelQueued) return;
      wheelQueued = true;
      requestAnimationFrame(function () {
        wheelQueued = false;
        var dyNow = wheelDY;
        wheelDY = 0;
        if (!dyNow) return;
        zoomByFactor(wheelX, wheelY, Math.exp(-dyNow * 0.0015), false);
      });
    }, { passive: false });

    viewport.addEventListener("dblclick", function (event) {
      if (event.target.closest && event.target.closest(".zoom, .gen-jump, .line-jump, .legend, .fan-note, .chip")) return;
      event.preventDefault();
      stopCoast();
      zoomByFactor(event.clientX, event.clientY, event.shiftKey ? 1 / 1.65 : 1.65, true);
    });

    var drag = null;
    var pinch = null;
    var lastTap = 0;
    var lastTapX = 0;
    var lastTapY = 0;

    function pointerPositions() {
      return Array.from(view.pointers.values());
    }
    function beginPinch(rect) {
      var pts = pointerPositions();
      if (pts.length < 2) return;
      var mid = localPoint((pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2, rect);
      pinch = {
        dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1,
        midX: mid.x,
        midY: mid.y,
        scale: view.scale,
        tx: view.tx,
        ty: view.ty,
        rect: rect
      };
      drag = null;
    }

    function forgetPointer(pointerId) {
      view.pointers.delete(pointerId);
      if (drag && drag.id === pointerId) drag = null;
      if (view.pointers.size < 2) pinch = null;
      if (view.pointers.size === 0) viewport.classList.remove("is-panning");
    }
    function resetPointers() {
      stopCoast();
      view.pointers.clear();
      drag = null;
      pinch = null;
      viewport.classList.remove("is-panning");
      stage.style.transition = "none";
    }
    viewport.addEventListener("dragstart", function (event) { event.preventDefault(); });
    viewport.addEventListener("touchmove", function (event) {
      if (event.cancelable) event.preventDefault();
    }, { passive: false });
    ["gesturestart", "gesturechange", "gestureend"].forEach(function (name) {
      viewport.addEventListener(name, function (event) { event.preventDefault(); }, { passive: false });
    });
    viewport.addEventListener("pointerdown", function (event) {
      if (event.target.closest && event.target.closest(".zoom, .gen-jump, .line-jump, .legend, .fan-note, .chip")) return;
      event.preventDefault();
      stopCoast();
      stage.style.transition = "none";
      if (event.pointerType === "mouse") {
        view.pointers.clear();
        pinch = null;
        drag = null;
      }
      try { viewport.setPointerCapture(event.pointerId); } catch (err) { /* pointer already gone */ }
      view.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, type: event.pointerType });
      var rect = viewport.getBoundingClientRect();
      if (view.pointers.size >= 2) {
        beginPinch(rect);
        viewport.classList.add("is-panning");
        return;
      }
      drag = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        tx: view.tx,
        ty: view.ty,
        moved: false,
        rect: rect,
        type: event.pointerType,
        target: event.target,
        trail: [{ t: event.timeStamp, x: event.clientX, y: event.clientY }]
      };
    });

    viewport.addEventListener("pointermove", function (event) {
      if (!view.pointers.has(event.pointerId)) return;
      view.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (view.pointers.size >= 2 && pinch) {
        var pts = pointerPositions();
        var dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
        var rect = pinch.rect;
        var mid = localPoint((pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2, rect);
        var next = clamp(pinch.scale * (dist / pinch.dist), view.min, view.max);
        var worldX = (pinch.midX - pinch.tx) / pinch.scale;
        var worldY = (pinch.midY - pinch.ty) / pinch.scale;
        view.scale = next;
        view.tx = mid.x - worldX * next;
        view.ty = mid.y - worldY * next;
        view.dragged = true;
        requestPaint();
        return;
      }
      if (!drag || event.pointerId !== drag.id) return;
      var dx = event.clientX - drag.x;
      var dy = event.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) >= DRAG_THRESHOLD) {
        drag.moved = true;
        viewport.classList.add("is-panning");
      }
      if (!drag.moved) return;
      view.tx = drag.tx + dx;
      view.ty = drag.ty + dy;
      drag.trail.push({ t: event.timeStamp, x: event.clientX, y: event.clientY });
      if (drag.trail.length > 8) drag.trail.shift();
      requestPaint();
    });

    var closedPointer = null;
    function endGesture(event) {
      if (!event || !view.pointers.has(event.pointerId)) {
        if (view.pointers.size === 0) {
          drag = null;
          pinch = null;
          viewport.classList.remove("is-panning");
        }
        return;
      }
      if (closedPointer === event.pointerId) return;
      closedPointer = event.pointerId;
      var wasDrag = drag && drag.id === event.pointerId ? drag : null;
      forgetPointer(event.pointerId);
      if (view.pointers.size >= 2) {
        closedPointer = null;
        return;
      }
      if (view.pointers.size === 1) {
        pinch = null;
        var remaining = pointerPositions()[0];
        drag = {
          id: Array.from(view.pointers.keys())[0],
          x: remaining.x,
          y: remaining.y,
          tx: view.tx,
          ty: view.ty,
          moved: true,
          rect: viewport.getBoundingClientRect(),
          trail: [{ t: event.timeStamp, x: remaining.x, y: remaining.y }]
        };
        closedPointer = null;
        return;
      }
      pinch = null;
      viewport.classList.remove("is-panning");
      var coasting = false;
      if (wasDrag) {
        view.dragged = wasDrag.moved;
        if (!wasDrag.moved && wasDrag.target && wasDrag.target.closest) {
          var tapped = wasDrag.target.closest(".card, .wedge-group");
          if (tapped) tapped.click();
          else if (wasDrag.type && wasDrag.type !== "mouse") {
            var now = event.timeStamp || Date.now();
            if (now - lastTap < 320 && Math.hypot((event.clientX || 0) - lastTapX, (event.clientY || 0) - lastTapY) < 36) {
              zoomByFactor(event.clientX, event.clientY, 1.65, true);
              lastTap = 0;
            } else {
              lastTap = now;
              lastTapX = event.clientX;
              lastTapY = event.clientY;
            }
          }
        }
        if (wasDrag.moved) {
          var trail = wasDrag.trail;
          var last = trail[trail.length - 1];
          var i = trail.length - 1;
          while (i > 0 && last.t - trail[i - 1].t < 80) i--;
          var prev = trail[i];
          var dt = last.t - prev.t;
          if (dt >= 8 && dt < 160) {
            velX = (last.x - prev.x) / dt * 16.7;
            velY = (last.y - prev.y) / dt * 16.7;
            var speed = Math.hypot(velX, velY);
            if (speed > 42) {
              velX = velX / speed * 42;
              velY = velY / speed * 42;
            }
            if (speed > 1.4) {
              coasting = true;
              var step = function () {
                velX *= 0.90;
                velY *= 0.90;
                if (Math.hypot(velX, velY) < 0.3) {
                  coastId = 0;
                  if (view === treeView) placeGenLabels();
                  return;
                }
                view.tx += velX;
                view.ty += velY;
                paint();
                coastId = requestAnimationFrame(step);
              };
              coastId = requestAnimationFrame(step);
            }
          }
        }
        drag = null;
      }
      if (!coasting && view === treeView) placeGenLabels();
      closedPointer = null;
    }
    viewport.addEventListener("pointerup", endGesture);
    viewport.addEventListener("pointercancel", endGesture);
    viewport.addEventListener("lostpointercapture", endGesture);
    viewport.addEventListener("pointerleave", function (event) {
      if (event.buttons === 0) endGesture(event);
    });
    viewport.addEventListener("pointermove", function (event) {
      if (event.pointerType === "mouse" && event.buttons === 0 && view.pointers.has(event.pointerId)) {
        endGesture(event);
      }
    });
    window.addEventListener("blur", resetPointers);
    document.addEventListener("pointerup", endGesture);
    document.addEventListener("pointercancel", endGesture);
    return view;
  }

  function zoomAt(view, clientX, clientY, factor) {
    if (!view) return;
    if (view.zoomByFactor) view.zoomByFactor(clientX, clientY, factor, false);
  }

  function zoomBy(view, factor) {
    if (!view) return;
    var rect = view.el.getBoundingClientRect();
    zoomAt(view, rect.left + rect.width / 2, rect.top + rect.height / 2, factor);
  }

  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

  function focusTree(id, instant) {
    var pos = layout.positions[id];
    if (!pos || !treeView) return;
    var rect = treeView.el.getBoundingClientRect();
    if (!rect.width) return;
    var scale = rect.width < 720 ? 0.9 : 0.62;
    treeView.scale = scale;
    treeView.tx = rect.width / 2 - (pos.x + pos.w / 2) * scale;
    treeView.ty = rect.height * (rect.width < 720 ? 0.62 : 0.55) - (pos.y + pos.h / 2) * scale;
    treeView.apply(!instant);
    markCard(id);
  }

  function openTreeHome(instant) {
    if (!treeView || !layout) return;
    var rect = treeView.el.getBoundingClientRect();
    if (!rect.width) return;
    var narrow = rect.width < 720;
    var subjectId = data.meta.subjectId;
    var parentLink = layout.graph.parentsOf[subjectId];
    var parentIds = parentLink ? parentLink.union.partners.filter(function (id) { return layout.positions[id]; }) : [];
    var sharon = layout.positions["sharon-branscomb"];
    var nextRow = Object.keys(layout.positions).filter(function (id) {
      return layout.positions[id].gen === 3;
    }).map(function (id) { return layout.positions[id]; });
    var near = Object.keys(layout.positions).filter(function (id) {
      var pos = layout.positions[id];
      return pos.gen === 0 || pos.gen === 1 || parentIds.indexOf(id) !== -1;
    }).map(function (id) { return layout.positions[id]; });
    var coreIds = {};
    Object.keys(layout.positions).forEach(function (id) {
      var pos = layout.positions[id];
      if (pos.gen === 0 || parentIds.indexOf(id) !== -1 || id === "sharon-branscomb") coreIds[id] = true;
    });
    if (sharon) {
      var sharonParents = layout.graph.parentsOf["sharon-branscomb"];
      if (sharonParents) sharonParents.union.partners.forEach(function (id) { coreIds[id] = true; });
    }
    var core = Object.keys(coreIds).filter(function (id) { return layout.positions[id]; }).map(function (id) { return layout.positions[id]; });
    if (!near.length) return;
    var phoneFrame = Object.keys(layout.positions).filter(function (id) {
      var pos = layout.positions[id];
      return pos.gen === 0 || parentIds.indexOf(id) !== -1 || id === "sharon-branscomb";
    }).map(function (id) { return layout.positions[id]; });
    if (narrow) {
      openPhoneHome(instant, rect, subjectId, phoneFrame);
      return;
    }
    var frame = near;
    var tall = frame.concat(nextRow);
    var padX = narrow ? 18 : 28;
    var padRight = narrow ? 18 : 108;
    var controls = narrow ? 112 : 28;
    var topPad = 16;
    var room = rect.height - controls;
    function bounds(cards) {
      return {
        minX: Math.min.apply(null, cards.map(function (pos) { return pos.x; })),
        maxX: Math.max.apply(null, cards.map(function (pos) { return pos.x + pos.w; })),
        minY: Math.min.apply(null, cards.map(function (pos) { return pos.y; })),
        maxY: Math.max.apply(null, cards.map(function (pos) { return pos.y + pos.h; }))
      };
    }
    var box = bounds(frame);
    var tallBox = bounds(tall);
    var scale = Math.min((rect.width - padX - padRight) / (box.maxX - box.minX), (room - topPad) / (tallBox.maxY - tallBox.minY));
    scale = clamp(scale, narrow ? 0.42 : 0.56, narrow ? 0.62 : 0.64);
    if ((box.maxX - box.minX) * scale > rect.width - padX - padRight) {
      scale = (rect.width - padX - padRight) / (box.maxX - box.minX);
    }
    treeView.scale = scale;
    treeView.tx = padX + (rect.width - padX - padRight - (box.maxX - box.minX) * scale) / 2 - box.minX * scale;
    var drawn = (tallBox.maxY - tallBox.minY) * scale;
    if (drawn > room - topPad) {
      tallBox = bounds(frame);
      drawn = (tallBox.maxY - tallBox.minY) * scale;
    }
    treeView.ty = topPad - tallBox.minY * scale;
    clearTreeEdges(rect.width, rect.height, frame, topPad, room, narrow ? 0.38 : 0.54, tallBox.minY);
    var subject = layout.positions[subjectId];
    var zoom = $("tree-zoom");
    if (subject && zoom) {
      var zoomBox = zoom.getBoundingClientRect();
      var subjectLeft = treeView.tx + subject.x * treeView.scale;
      var subjectRight = subjectLeft + subject.w * treeView.scale;
      var coversSubject = subjectRight > zoomBox.left && subjectLeft < zoomBox.right;
      if (coversSubject) {
        var limit = zoomBox.top - rect.top - 8;
        var subjectBottom = treeView.ty + (subject.y + subject.h) * treeView.scale;
        if (subjectBottom > limit) treeView.ty -= subjectBottom - limit;
      }
    }
    clearTreeEdges(rect.width, rect.height, frame, topPad, room, narrow ? 0.38 : 0.54, tallBox.minY);
    revealNextRow(rect.height, topPad, room, tallBox.minY, frame);
    treeView.apply(false);
    settleNameEdges(rect.width, frame);
    fitWholeCards(rect.width, frame, topPad, tallBox.minY);
    treeView.apply(!instant);
    markClippedCards();
    markCard(subjectId);
  }

  function openPhoneHome(instant, rect, subjectId, required) {
    var topPad = 16;
    var scale = 0.455;
    var grandRow = Object.keys(layout.positions).filter(function (id) {
      return layout.positions[id].gen === 2;
    }).map(function (id) { return layout.positions[id]; });
    var topY = Math.min.apply(null, (grandRow.length ? grandRow : required).map(function (pos) { return pos.y; }));
    var minX = Math.min.apply(null, required.map(function (pos) { return pos.x; }));
    var maxX = Math.max.apply(null, required.map(function (pos) { return pos.x + pos.w; }));
    treeView.scale = scale;
    treeView.tx = (rect.width - (maxX - minX) * scale) / 2 - minX * scale;
    treeView.ty = topPad - topY * scale;
    treeView.apply(false);
    keepPhoneNamesClear(rect.width, required);
    treeView.apply(!instant);
    markClippedCards();
    markCard(subjectId);
  }

  function keepPhoneNamesClear(viewWidth, required) {
    var canvas = treeView.el.getBoundingClientRect();
    function snapshot() {
      treeView.apply(false);
      return Array.prototype.map.call(document.querySelectorAll("#tree-stage .card"), function (node) {
        var box = node.getBoundingClientRect();
        var name = node.querySelector(".card-name").getBoundingClientRect();
        return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, nameLeft: name.left, nameRight: name.right };
      });
    }
    function requiredSafe(dx) {
      return required.every(function (pos) {
        var left = canvas.left + treeView.tx + dx + pos.x * treeView.scale;
        var right = left + pos.w * treeView.scale;
        return left >= 8 && right <= viewWidth - 8;
      });
    }
    function nameCuts(cards, dx) {
      var n = 0;
      cards.forEach(function (card) {
        if (card.bottom < canvas.top || card.top > canvas.bottom) return;
        var nameLeft = card.nameLeft + dx;
        var nameRight = card.nameRight + dx;
        if (nameRight <= 0 || nameLeft >= viewWidth) return;
        if (nameLeft < 2 || nameRight > viewWidth - 2) n += 1;
      });
      return n;
    }
    var cards = snapshot();
    var bestDx = 0;
    var bestCuts = nameCuts(cards, 0);
    for (var dx = -220; dx <= 220; dx += 1) {
      if (!requiredSafe(dx)) continue;
      var n = nameCuts(cards, dx);
      if (n < bestCuts || (n === bestCuts && Math.abs(dx) < Math.abs(bestDx))) {
        bestDx = dx;
        bestCuts = n;
      }
    }
    treeView.tx += bestDx;
  }

  function clearTreeEdges(viewWidth, viewHeight, required, topPad, room, minScale, topY) {
    var cards = Object.keys(layout.positions).map(function (id) { return layout.positions[id]; });
    var inset = 12;
    function box(pos) {
      var left = treeView.tx + pos.x * treeView.scale;
      var top = treeView.ty + pos.y * treeView.scale;
      return { left: left, right: left + pos.w * treeView.scale, top: top, bottom: top + pos.h * treeView.scale };
    }
    function requiredSafe() {
      return required.every(function (pos) {
        var b = box(pos);
        return b.left >= inset && b.right <= viewWidth - inset && b.top >= topPad && b.bottom <= room;
      });
    }
    function partials() {
      return cards.filter(function (pos) {
        var b = box(pos);
        var seen = b.right > 0 && b.left < viewWidth && b.bottom > 0 && b.top < viewHeight;
        return seen && (b.left < 8 || b.right > viewWidth - 8 || b.top < 8 || b.bottom > viewHeight - 4);
      });
    }
    function place(scale) {
      treeView.scale = scale;
      var minX = Math.min.apply(null, required.map(function (pos) { return pos.x; }));
      var maxX = Math.max.apply(null, required.map(function (pos) { return pos.x + pos.w; }));
      var minY = Math.min.apply(null, required.map(function (pos) { return pos.y; }));
      var maxY = Math.max.apply(null, required.map(function (pos) { return pos.y + pos.h; }));
      treeView.tx = (viewWidth - (maxX - minX) * scale) / 2 - minX * scale;
      var drawn = (maxY - minY) * scale;
      treeView.ty = topPad - topY * scale;
    }
    function search() {
      var startTx = treeView.tx;
      var startTy = treeView.ty;
      var best = null;
      for (var dx = -220; dx <= 220; dx += 2) {
        treeView.tx = startTx + dx;
        if (!requiredSafe()) continue;
        for (var dy = -80; dy <= 40; dy += 2) {
          treeView.ty = startTy + dy;
          if (!requiredSafe()) continue;
          var n = partials().length;
          var dist = Math.abs(dx) + Math.abs(dy);
          if (!best || n < best.n || (n === best.n && dist < best.dist)) best = { tx: treeView.tx, ty: treeView.ty, n: n, dist: dist };
          if (n === 0) break;
        }
        if (best && best.n === 0) break;
      }
      treeView.tx = best ? best.tx : startTx;
      treeView.ty = best ? best.ty : startTy;
      return best ? best.n : partials().length;
    }
    var scale = treeView.scale;
    var cuts = search();
    while (cuts && scale > minScale) {
      scale = Math.max(minScale, scale - 0.02);
      place(scale);
      treeView.ty = topPad - topY * scale;
      cuts = search();
    }
    partials().forEach(function (pos) {
      var b = box(pos);
      var saved = treeView.tx;
      if (b.left < 8) treeView.tx += 12 - b.left;
      else if (b.right > viewWidth - 8) treeView.tx -= b.right - (viewWidth - 12);
      if (!requiredSafe()) {
        treeView.tx = saved;
        if (b.left < 8) treeView.tx -= b.right + 12;
        else treeView.tx += viewWidth + 12 - b.left;
        if (!requiredSafe()) treeView.tx = saved;
      }
    });
    var guard = 0;
    while (partials().length && guard < 16) {
      guard += 1;
      var before = partials().length;
      var card = partials()[0];
      var b = box(card);
      var saved = treeView.tx;
      var options = [];
      if (b.left < 8) {
        options.push(saved + (12 - b.left));
        options.push(saved - (b.right + 12));
      }
      if (b.right > viewWidth - 8) {
        options.push(saved - (b.right - (viewWidth - 12)));
        options.push(saved + (viewWidth + 12 - b.left));
      }
      var chosen = null;
      options.forEach(function (tx) {
        treeView.tx = tx;
        if (!requiredSafe()) return;
        var n = partials().length;
        if (chosen == null || n < chosen.n) chosen = { tx: tx, n: n };
      });
      treeView.tx = chosen ? chosen.tx : saved;
      if (!chosen || chosen.n >= before) break;
    }
  }

  function settleNameEdges(viewWidth, required) {
    var canvas = treeView.el.getBoundingClientRect();
    var cards = Array.prototype.map.call(document.querySelectorAll("#tree-stage .card"), function (node) {
      var box = node.getBoundingClientRect();
      var name = node.querySelector(".card-name").getBoundingClientRect();
      return {
        left: box.left,
        right: box.right,
        top: box.top,
        bottom: box.bottom,
        nameLeft: name.left,
        nameRight: name.right
      };
    });
    var requiredBoxes = required.map(function (pos) {
      var left = canvas.left + treeView.tx + pos.x * treeView.scale;
      return { left: left, right: left + pos.w * treeView.scale };
    });
    function safe(dx) {
      return requiredBoxes.every(function (box) {
        return box.left + dx >= 10 && box.right + dx <= viewWidth - 10;
      });
    }
    function textCuts(dx) {
      var n = 0;
      cards.forEach(function (card) {
        if (card.bottom < canvas.top || card.top > canvas.bottom) return;
        var nameLeft = card.nameLeft + dx;
        var nameRight = card.nameRight + dx;
        if (nameRight <= 0 || nameLeft >= viewWidth) return;
        if (nameLeft < 2 || nameRight > viewWidth - 2) n += 1;
      });
      return n;
    }
    function partials(dx) {
      var n = 0;
      cards.forEach(function (card) {
        if (card.bottom < canvas.top || card.top > canvas.bottom) return;
        var left = card.left + dx;
        var right = card.right + dx;
        if (right <= 0 || left >= viewWidth) return;
        if (left < 2 || right > viewWidth - 2) n += 1;
      });
      return n;
    }
    var bestDx = 0;
    var bestCuts = textCuts(0);
    var bestPartials = partials(0);
    for (var dx = -180; dx <= 180; dx += 1) {
      if (!safe(dx)) continue;
      var n = textCuts(dx);
      var p = partials(dx);
      if (n < bestCuts || (n === bestCuts && p < bestPartials) || (n === bestCuts && p === bestPartials && Math.abs(dx) < Math.abs(bestDx))) {
        bestDx = dx;
        bestCuts = n;
        bestPartials = p;
      }
    }
    treeView.tx += bestDx;
  }

  function fitWholeCards(viewWidth, required, topPad, topY) {
    function snapshot() {
      treeView.apply(false);
      var canvas = treeView.el.getBoundingClientRect();
      var cards = Array.prototype.map.call(document.querySelectorAll("#tree-stage .card"), function (node) {
        var box = node.getBoundingClientRect();
        var name = node.querySelector(".card-name").getBoundingClientRect();
        return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, nameLeft: name.left, nameRight: name.right };
      });
      var requiredBoxes = required.map(function (pos) {
        var left = canvas.left + treeView.tx + pos.x * treeView.scale;
        return { left: left, right: left + pos.w * treeView.scale };
      });
      return { canvas: canvas, cards: cards, requiredBoxes: requiredBoxes, tx: treeView.tx };
    }
    function score(state, dx) {
      var safe = state.requiredBoxes.every(function (box) {
        return box.left + dx >= 8 && box.right + dx <= viewWidth - 8;
      });
      if (!safe) return null;
      var cuts = 0;
      var partial = 0;
      state.cards.forEach(function (card) {
        if (card.bottom < state.canvas.top || card.top > state.canvas.bottom) return;
        var left = card.left + dx;
        var right = card.right + dx;
        var nameLeft = card.nameLeft + dx;
        var nameRight = card.nameRight + dx;
        if (right <= 0 || left >= viewWidth) return;
        if (left < 4 || right > viewWidth - 4) partial += 1;
        if (nameRight > 0 && nameLeft < viewWidth && (nameLeft < 2 || nameRight > viewWidth - 2)) cuts += 1;
      });
      return { cuts: cuts, partial: partial, dx: dx };
    }
    function bestShift(state) {
      var best = score(state, 0);
      for (var dx = -160; dx <= 160; dx += 1) {
        var next = score(state, dx);
        if (!next) continue;
        if (!best || next.cuts < best.cuts || (next.cuts === best.cuts && next.partial < best.partial) || (next.cuts === best.cuts && next.partial === best.partial && Math.abs(dx) < Math.abs(best.dx))) best = next;
      }
      return best;
    }
    var guard = 0;
    while (guard < 5) {
      var state = snapshot();
      var best = bestShift(state);
      if (best) treeView.tx = state.tx + best.dx;
      treeView.apply(false);
      if (best && best.cuts === 0 && best.partial === 0) return;
      if (treeView.scale <= 0.35) return;
      treeView.scale = Math.max(0.35, +(treeView.scale - 0.01).toFixed(2));
      treeView.ty = topPad - topY * treeView.scale;
      guard += 1;
    }
  }

  function markClippedCards() {
    var canvas = treeView.el.getBoundingClientRect();
    var width = canvas.width;
    document.querySelectorAll("#tree-stage .card").forEach(function (node) {
      var box = node.getBoundingClientRect();
      var name = node.querySelector(".card-name");
      var nameBox = name ? name.getBoundingClientRect() : box;
      var clipped = box.bottom > canvas.top && box.top < canvas.bottom && box.right > 0 && box.left < width && (box.left < 1 || box.right > width - 1);
      node.classList.toggle("is-clipped", clipped);
      if (!clipped) {
        node.style.removeProperty("--clip-fade-left");
        node.style.removeProperty("--clip-fade-right");
        return;
      }
      var nameOnScreen = nameBox.left >= 0 && nameBox.right <= width;
      var fadeLeft = 0;
      var fadeRight = 0;
      if (box.left < 1) fadeLeft = nameOnScreen ? Math.max(0, nameBox.left - box.left - 1) : 14;
      if (box.right > width - 1) fadeRight = nameOnScreen ? Math.max(0, box.right - nameBox.right - 1) : 14;
      node.style.setProperty("--clip-fade-left", fadeLeft + "px");
      node.style.setProperty("--clip-fade-right", fadeRight + "px");
    });
  }

  function revealNextRow(viewHeight, topPad, room, topY, required) {
    var scale = treeView.scale;
    var nextTop = treeView.ty + topY * scale;
    if (nextTop >= topPad) return;
    var shift = topPad - nextTop;
    var lowest = Math.max.apply(null, required.map(function (pos) {
      return treeView.ty + (pos.y + pos.h) * scale;
    }));
    if (lowest + shift > room) shift = Math.max(0, room - lowest);
    if (shift > 0) treeView.ty += shift;
  }

  function focusGeneration(gen) {
    show("tree", state.person, true);
    var band = layout.bands.filter(function (b) { return b.gen === gen; })[0];
    if (!band || !treeView) return;
    var rect = treeView.el.getBoundingClientRect();
    var scale = rect.width < 720 ? 0.72 : 0.62;
    treeView.scale = scale;
    var focusId = gen === 0 ? data.meta.subjectId : directAt(gen);
    var pos = focusId && layout.positions[focusId];
    var x = pos ? pos.x + pos.w / 2 : layout.bounds.w / 2;
    treeView.tx = rect.width / 2 - x * scale;
    treeView.ty = rect.height * 0.45 - band.cy * scale;
    treeView.apply(true);
  }

  function directAt(gen) {
    var ids = Object.keys(layout.graph.direct).filter(function (id) { return layout.graph.gen[id] === gen; });
    return ids[0];
  }

  function fitTree() {
    fitView(treeView, layout.bounds);
  }

  function fitView(view, bounds) {
    if (!view) return;
    var rect = view.el.getBoundingClientRect();
    var pad = 28;
    var sx = (rect.width - pad) / bounds.w;
    var sy = (rect.height - pad) / bounds.h;
    view.scale = clamp(Math.min(sx, sy), view.min, 1.15);
    view.tx = (rect.width - bounds.w * view.scale) / 2 - (bounds.x || 0) * view.scale;
    view.ty = (rect.height - bounds.h * view.scale) / 2 - (bounds.y || 0) * view.scale;
    view.apply(true);
  }

  function focusFan() {
    if (!fanView) return;
    var rect = fanView.el.getBoundingClientRect();
    var c = fanView.center;
    var scale = rect.width < 720 ? 0.92 : Math.min(1, (Math.min(rect.width, rect.height) - 48) / (c.r * 2));
    if (rect.width < 720) scale = Math.max(scale, 0.9);
    fanView.scale = scale;
    fanView.tx = rect.width / 2 - c.x * scale;
    fanView.ty = rect.height / 2 - c.y * scale;
    fanView.apply(true);
  }

  function fitFan() { focusFan(); }

  function focusLine(line) {
    show("fan", state.person, true);
    var wedges = FamilyLayout.fan(layout.graph);
    var matches = wedges.filter(function (w) {
      var person = byId[w.id];
      return person && (person.line === line || (line === "branscomb" && person.line === "rathjens") || (line === "mcgowan" && (person.line === "leahy" || person.line === "tynan")) || (line === "solis" && person.line === "barrios"));
    });
    if (!matches.length || !fanView) { focusFan(); return; }
    var mid = matches.reduce(function (s, w) { return s + (w.a0 + w.a1) / 2; }, 0) / matches.length;
    var rect = fanView.el.getBoundingClientRect();
    var c = fanView.center;
    fanView.scale = rect.width < 720 ? 1.15 : 1.05;
    var pt = polar(c.x, c.y, c.r * 0.45, ((mid % 360) + 360) % 360);
    fanView.tx = rect.width / 2 - pt[0] * fanView.scale;
    fanView.ty = rect.height * 0.58 - pt[1] * fanView.scale;
    fanView.apply(true);
  }

  function placeGenLabels() {
    var host = $("gen-float");
    if (!host || !treeView || !layout) return;
    if (host.childElementCount !== layout.bands.length) {
      host.textContent = "";
      layout.bands.forEach(function (band) {
        host.appendChild(el("span", { text: shortGen(band.label) }));
      });
    }
    var height = treeView.el.clientHeight || 0;
    var last = -999;
    Array.prototype.forEach.call(host.children, function (span, index) {
      var band = layout.bands[index];
      var y = band.cy * treeView.scale + treeView.ty;
      var visible = y >= 8 && y <= height - 8 && (y - last) >= 18;
      span.style.display = visible ? "" : "none";
      if (!visible) return;
      span.style.top = y + "px";
      last = y;
    });
  }

  function markCard(id) {
    document.querySelectorAll(".card.is-on, .wedge-group.is-on").forEach(function (n) { n.classList.remove("is-on"); });
    if (!id) return;
    document.querySelectorAll('[data-id="' + cssEscape(id) + '"]').forEach(function (n) {
      if (n.classList.contains("card") || n.classList.contains("wedge-group")) n.classList.add("is-on");
    });
  }

  function cssEscape(value) {
    if (window.CSS && CSS.escape) return CSS.escape(value);
    return String(value).replace(/"/g, "");
  }

  function renderStory() {
    var root = $("story-view");
    root.textContent = "";
    var article = el("article", { class: "article" });
    article.appendChild(el("p", { class: "kicker", text: "The family story, so far" }));
    article.appendChild(el("h2", null, ["Four lines, ", el("em", { text: "one record" })]));
    article.appendChild(el("p", { class: "deck", text: data.meta.summary }));
    data.story.forEach(function (para, i) {
      article.appendChild(el("p", { class: i === 0 ? "lead" : "", text: para }));
    });

    article.appendChild(el("h3", { text: "The four lines" }));
    var grid = el("div", { class: "lines-grid" });
    [
      { line: "rushing", id: "charlie-thomas-rushing", title: "Rushing" },
      { line: "branscomb", id: "sharon-branscomb", title: "Branscomb" },
      { line: "mcgowan", id: "jerry-mcgowan", title: "McGowan" },
      { line: "solis", id: "socorro-solis", title: "Solis" }
    ].forEach(function (item) {
      var card = el("article", { class: "line-card", style: "--line:" + cssVar(item.line) });
      var blurb = (data.lines.filter(function (l) { return l.id === item.line; })[0] || {}).blurb || "";
      card.appendChild(el("h3", { text: item.title }));
      card.appendChild(el("p", { text: blurb }));
      var list = el("ol");
      ancestorChain(item.id).forEach(function (person) {
        var btn = el("button", { type: "button", class: "linkish" });
        btn.appendChild(document.createTextNode(person.shortName || person.name));
        btn.appendChild(document.createTextNode(" · " + confLabel(linkConfidence(person.id) || person.confidence)));
        btn.addEventListener("click", function () { openPerson(person.id); });
        list.appendChild(el("li", null, [btn]));
      });
      card.appendChild(list);
      grid.appendChild(card);
    });
    article.appendChild(grid);
    article.appendChild(el("p", { class: "fine", text: "Hernandez is the probable maiden name behind Elena’s initial H. No separate Hernandez ancestor is named. Rathjens is drawn on Elsie’s side as possible, not proven. Tynan and Leahy are Annie and Nora." }));

    article.appendChild(el("h3", { text: "Open questions" }));
    var qs = el("ol", { class: "questions" });
    data.questions.forEach(function (q) { qs.appendChild(el("li", { text: q })); });
    article.appendChild(qs);

    article.appendChild(el("h3", { text: "What could not be checked" }));
    var gaps = el("div", { class: "gaps" });
    data.gaps.forEach(function (gap) {
      gaps.appendChild(el("article", null, [
        el("h4", { text: gap.title }),
        el("p", { text: gap.text })
      ]));
    });
    article.appendChild(gaps);
    article.appendChild(el("p", { class: "fine", text: "Research draft confirmed with Jordon on 8 December 2026. Nothing in this record was added beyond that research. People with no death date are shown by name and relationship only." }));
    root.appendChild(article);
  }

  function ancestorChain(id) {
    var chain = [];
    var guard = 0;
    var current = id;
    while (current && guard < 12) {
      var person = byId[current];
      if (!person) break;
      chain.push(person);
      var link = layout.graph.parentsOf[current];
      if (!link || !link.union.partners.length) break;
      current = link.union.partners[0];
      guard++;
    }
    return chain;
  }

  function linkConfidence(id) {
    var link = layout.graph.parentsOf[id];
    return link ? link.confidence : null;
  }

  function renderNotables() {
    var root = $("notables-view");
    root.textContent = "";
    var article = el("article", { class: "article" });
    article.appendChild(el("p", { class: "kicker", text: "From the research, not from family lore alone" }));
    article.appendChild(el("h2", null, ["Notables ", el("em", { text: "& legends" })]));
    article.appendChild(el("p", { class: "deck", text: "Offices, businesses, and pioneers that the sources actually name. The legends underneath were tested and are marked unproven. None of them is drawn as a fact." }));
    article.appendChild(el("h3", { text: "Notables" }));
    var grid = el("div", { class: "notable-grid" });
    (data.notables || []).forEach(function (item) {
      var person = byId[item.personId];
      var card = el("article", { class: "notable-card", style: "--line:" + cssVar(person ? person.line : "branscomb") });
      card.appendChild(el("p", { class: "kicker", text: item.title }));
      var btn = el("button", { type: "button", class: "notable-name", text: person ? person.name : item.title });
      if (person) btn.addEventListener("click", function () { openPerson(person.id); });
      card.appendChild(btn);
      card.appendChild(el("p", { text: item.text }));
      card.appendChild(el("span", { class: "badge " + item.confidence, text: confLabel(item.confidence) }));
      grid.appendChild(card);
    });
    article.appendChild(grid);
    article.appendChild(el("h3", { text: "Legends" }));
    article.appendChild(el("p", { class: "fine", text: "These were checked against the ancestor names in this record. They stay here so the family can see the test. They are not part of the pedigree." }));
    var legends = el("div", { class: "legend-list" });
    (data.legends || []).forEach(function (item) {
      var card = el("article", { class: "legend-card" });
      card.appendChild(el("p", { class: "stamp", text: confLabel(item.confidence) }));
      card.appendChild(el("h3", { text: item.title }));
      card.appendChild(el("p", { text: item.text }));
      legends.appendChild(card);
    });
    article.appendChild(legends);
    root.appendChild(article);
  }

  function renderSources() {
    var root = $("sources-view");
    root.textContent = "";
    var wrap = el("div", { class: "source-wrap" });
    wrap.appendChild(el("p", { class: "kicker", text: "Bibliography" }));
    wrap.appendChild(el("h2", { text: "Sources" }));
    wrap.appendChild(el("p", { class: "deck", text: "Every citation from the research draft. Record links are attached to deceased people. A living person’s page does not link out to a record about them." }));

    var groups = [
      { title: "Rushing", ids: ["rushing"] },
      { title: "Branscomb and Rathjens", ids: ["branscomb", "rathjens"] },
      { title: "McGowan, Leahy, and Tynan", ids: ["mcgowan", "leahy", "tynan"] },
      { title: "Solis and Barrios", ids: ["solis", "barrios"] }
    ];
    var used = {};
    groups.forEach(function (group) {
      var items = data.sources.filter(function (s) {
        return (s.lines || []).some(function (id) { return group.ids.indexOf(id) !== -1; });
      });
      items.forEach(function (s) { used[s.id] = true; });
      wrap.appendChild(sourceGroup(group.title, items));
    });
    var rest = data.sources.filter(function (s) { return !used[s.id]; });
    if (rest.length) wrap.appendChild(sourceGroup("Other", rest));

    wrap.appendChild(el("h3", { text: "Names checked, and not matched" }));
    wrap.appendChild(el("p", { class: "fine", text: "These people appear in indexes that were searched. None of them is Charlie Thomas Rushing, and none is drawn on the tree." }));
    var ul = el("ul", { class: "checked" });
    data.checked.forEach(function (item) {
      ul.appendChild(el("li", null, [
        el("b", { text: item.name }),
        document.createTextNode(" — " + item.text + " ")
      ]));
      ul.lastChild.appendChild(el("span", { class: "badge not-a-match", text: confLabel(item.confidence) }));
    });
    wrap.appendChild(ul);
    root.appendChild(wrap);
  }

  function sourceGroup(title, items) {
    var section = el("section", { class: "source-group" });
    section.appendChild(el("h3", { text: title }));
    items.forEach(function (item) {
      if (item.aboutLiving) return;
      var a = item.url
        ? el("a", { class: "src", href: item.url, target: "_blank", rel: "noopener noreferrer" })
        : el("div", { class: "src" });
      a.appendChild(el("span", { class: "src-site", text: item.site }));
      a.appendChild(el("span", { class: "src-title", text: item.title }));
      if (item.note) a.appendChild(el("span", { class: "src-note", text: item.note }));
      section.appendChild(a);
    });
    return section;
  }

  function openPerson(id, fromHash) {
    var person = byId[id];
    if (!person) return;
    state.person = id;
    if (!fromHash) sheetTab = "story";
    if (!fromHash) writeHash(false);
    renderSheet(person);
    $("sheet").hidden = false;
    $("backdrop").hidden = false;
    requestAnimationFrame(function () {
      $("sheet").classList.add("open");
      $("backdrop").classList.add("show");
    });
    markCard(id);
    if (layout.positions[id] && state.view === "tree") focusTree(id);
    document.title = person.name + " · Rushing–McGowan Family Tree";
    $("sheet-close").focus();
  }

  function closePerson(fromHash) {
    state.person = null;
    $("sheet").classList.remove("open");
    $("backdrop").classList.remove("show");
    markCard(null);
    setTimeout(function () {
      if (!state.person) {
        $("sheet").hidden = true;
        $("backdrop").hidden = true;
      }
    }, 280);
    if (!fromHash) writeHash(true);
    document.title = "Rushing–McGowan Family Tree";
  }

  function renderSheet(person) {
    var body = $("sheet-body");
    body.textContent = "";
    if (person.id === data.meta.subjectId && person.living) {
      body.appendChild(el("div", { class: "sheet-top", style: "background:" + cssVar(person.line) }));
      body.appendChild(el("h2", { id: "sheet-title", text: person.name }));
      body.appendChild(el("p", { class: "life", text: "Living" }));
      return;
    }
    if (person.living) {
      body.appendChild(el("div", { class: "sheet-top", style: "background:" + cssVar(person.line) }));
      body.appendChild(el("h2", { id: "sheet-title", text: person.name }));
      body.appendChild(el("p", { class: "life", text: person.relation || person.role || "" }));
      return;
    }
    body.appendChild(el("div", { class: "sheet-top", style: "background:" + cssVar(person.line) }));
    body.appendChild(el("p", { class: "eyebrow", text: (person.relation || person.role || "") + (lineName(person.line) ? " · " + lineName(person.line) : "") }));
    var h = el("h2", { id: "sheet-title", text: person.name });
    body.appendChild(h);
    if (person.aka && person.aka.length) body.appendChild(el("p", { class: "aka", text: person.aka.join(" · ") }));
    body.appendChild(el("span", { class: "badge " + person.confidence, text: confLabel(person.confidence) }));
    if (person.notable) body.appendChild(el("p", { class: "notable-flag", text: person.notable }));

    if (person.living) {
      body.appendChild(el("p", { class: "privacy-note", text: "No death date is in this record, so only a name and a relationship are shown." }));
    } else {
      var life = lifeLine(person);
      if (life) body.appendChild(el("p", { class: "life", text: life }));
      placeBits(person).forEach(function (bit) {
        body.appendChild(el("p", { class: "place", text: bit }));
      });
      if (person.birth && person.birth.note) body.appendChild(el("p", { class: "place", text: person.birth.note }));
      if (person.death && person.death.note && person.death.note !== life) body.appendChild(el("p", { class: "place", text: person.death.note }));
    }
    var tabs = el("div", { class: "sheet-tabs", role: "tablist" });
    ["story", "family", "sources"].forEach(function (name) {
      var label = name === "story" ? "Story" : name === "family" ? "Family" : "Sources";
      var btn = el("button", { type: "button", role: "tab", text: label, "aria-selected": sheetTab === name ? "true" : "false" });
      btn.addEventListener("click", function () { sheetTab = name; renderSheet(person); });
      tabs.appendChild(btn);
    });
    body.appendChild(tabs);

    if (sheetTab === "story") {
      if (person.story) body.appendChild(el("p", { class: "story", text: person.story }));
      var events = lifeEvents(person);
      if (events.length) {
        body.appendChild(el("h3", { text: "Life events" }));
        var lifeList = el("ul", { class: "life-events" });
        events.forEach(function (item) { lifeList.appendChild(el("li", { text: item })); });
        body.appendChild(lifeList);
      }
      var linked = artifactsFor(person.id);
      if (linked.length) {
        body.appendChild(el("h3", { text: "Artifacts" }));
        linked.forEach(function (art) {
          var open = el("button", { type: "button", class: "linkish", text: art.title });
          open.addEventListener("click", function () { openArtifact(art.id); });
          body.appendChild(open);
        });
      }
    }

    var link = layout.graph.parentsOf[person.id];
    if (link && link.confidence && link.confidence !== person.confidence) {
      body.appendChild(el("p", { class: "fine", text: "The link to the parents is marked " + confLabel(link.confidence).toLowerCase() + ", which is separate from the badge on the name." }));
    }

    var rel = relatives(person.id);
    if (sheetTab === "family" && (rel.parents.length || rel.spouses.length || rel.children.length || rel.siblings.length)) {
      body.appendChild(el("h3", { text: "Family" }));
      var row = el("div", { class: "rel" });
      rel.parents.forEach(function (id) { row.appendChild(personChip(id, "parent")); });
      rel.spouses.forEach(function (id) { row.appendChild(personChip(id, "spouse")); });
      rel.siblings.forEach(function (id) { row.appendChild(personChip(id, "sibling")); });
      rel.children.forEach(function (entry) { row.appendChild(personChip(entry.id, "child")); });
      body.appendChild(row);
    }

    if (!person.living && sheetTab === "story") {
      var union = unionsFor(person.id);
      var events = [];
      union.forEach(function (u) { (u.events || []).forEach(function (event) { events.push(event); }); });
      if (uNote(union)) {
        body.appendChild(el("h3", { text: "This link" }));
        uNote(union).forEach(function (note) { body.appendChild(el("p", { class: "story", text: note })); });
      }
      if (events.length || (person.facts || []).length) {
        body.appendChild(el("h3", { text: "Recorded facts" }));
        var list = el("ul", { class: "facts" });
        events.forEach(function (event) {
          list.appendChild(el("li", null, [
            el("strong", { text: event.label + ". " }),
            document.createTextNode(event.text + " "),
            el("span", { class: "badge " + event.confidence, text: confLabel(event.confidence) })
          ]));
        });
        (person.facts || []).forEach(function (fact) { list.appendChild(el("li", { text: fact })); });
        body.appendChild(list);
      }
      if (person.associations && person.associations.length) {
        body.appendChild(el("h3", { text: "Other names in the research" }));
        person.associations.forEach(function (item) {
          var other = byId[item.personId];
          var box = el("div", { class: "assoc" });
          box.appendChild(el("span", { class: "badge " + item.confidence, text: confLabel(item.confidence) }));
          box.appendChild(el("p", { text: item.text, style: "margin:6px 0" }));
          if (other) {
            var jump = el("button", { type: "button", class: "linkish", text: other.name });
            jump.addEventListener("click", function () { openPerson(other.id); });
            box.appendChild(jump);
          }
          body.appendChild(box);
        });
      }
    }

    if (sheetTab === "sources") {
      var cites = person.sources || [];
      var texts = person.textCitations || [];
      if (cites.length || texts.length || person.namedBy) {
        body.appendChild(el("h3", { text: "Sources" }));
        var sl = el("div", { class: "sources-list" });
        cites.forEach(function (sid) {
          var src = sourceById(sid);
          if (!src || src.aboutLiving) return;
          var a = el("a", { href: src.url, target: "_blank", rel: "noopener noreferrer", text: src.title });
          sl.appendChild(el("div", null, [a, el("div", { class: "fine", text: src.site })]));
        });
        texts.forEach(function (text) { sl.appendChild(el("div", { class: "fine", text: text })); });
        if (person.namedBy) sl.appendChild(el("div", { class: "fine", text: person.namedBy }));
        body.appendChild(sl);
      } else {
        body.appendChild(el("p", { class: "fine", text: "No source link is stored for this person." }));
      }
    }
  }

  function uNote(list) {
    return list.map(function (u) { return u.note; }).filter(Boolean);
  }

  function unionsFor(id) {
    return data.unions.filter(function (u) {
      return (u.partners || []).indexOf(id) !== -1 || (u.children || []).some(function (c) { return c.id === id; });
    });
  }

  function relatives(id) {
    var parents = [];
    var link = layout.graph.parentsOf[id];
    if (link) parents = link.union.partners.slice();
    var spouses = (layout.graph.spousesOf[id] || []).map(function (s) { return s.id; });
    var children = [];
    var siblings = [];
    data.unions.forEach(function (u) {
      if ((u.partners || []).indexOf(id) !== -1) (u.children || []).forEach(function (c) { children.push(c); });
      var ids = (u.children || []).map(function (c) { return c.id; });
      if (ids.indexOf(id) !== -1) ids.forEach(function (sid) { if (sid !== id) siblings.push(sid); });
    });
    var person = byId[id];
    (person.siblingOf || []).forEach(function (sid) { if (siblings.indexOf(sid) === -1) siblings.push(sid); });
    data.people.forEach(function (p) {
      if ((p.siblingOf || []).indexOf(id) !== -1 && siblings.indexOf(p.id) === -1) siblings.push(p.id);
    });
    return {
      parents: unique(parents),
      spouses: unique(spouses),
      siblings: unique(siblings),
      children: children
    };
  }

  function unique(list) {
    var seen = {};
    return list.filter(function (id) {
      if (!byId[id] || seen[id]) return false;
      seen[id] = true;
      return true;
    });
  }

  function personChip(id, kind) {
    var person = byId[id];
    var btn = el("button", { type: "button", text: (person.shortName || person.name) + " · " + kind });
    btn.addEventListener("click", function () { openPerson(id); });
    return btn;
  }

  var familyMap = null;
  function renderMap() {
    var host = $("family-map");
    var key = $("map-key");
    if (!host || !data.journeys) return;
    key.textContent = "";
    data.journeys.forEach(function (journey) {
      var button = el("button", { type: "button", class: "map-route" });
      button.appendChild(el("i", { class: "map-swatch", style: "background:" + journey.color }));
      if ((journey.paths || []).some(function (path) { return path.dash; })) {
        button.appendChild(el("i", { class: "map-swatch is-dashed", style: "border-top-color:" + journey.color }));
      }
      var text = el("span");
      text.appendChild(el("strong", { text: journey.name }));
      text.appendChild(document.createTextNode(" · " + datedJourneySummary(journey)));
      button.appendChild(text);
      button.addEventListener("click", function () { focusJourney(journey); });
      key.appendChild(button);
    });
    if (typeof L === "undefined") {
      host.textContent = "The map could not load. The routes are listed below.";
      return;
    }
    if (!familyMap) {
      familyMap = L.map(host, { zoomControl: true, tap: true });
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap",
        maxZoom: 12
      }).addTo(familyMap);
      var bounds = [];
      data.journeys.forEach(function (journey) {
        var paths = journey.paths && journey.paths.length
          ? journey.paths
          : [{ places: journey.stops.map(function (stop) { return stop.place; }) }];
        paths.forEach(function (path) {
          var latlngs = path.places.map(function (place) {
            var stop = journey.stops.filter(function (item) { return item.place === place; })[0];
            return [stop.lat, stop.lng];
          });
          L.polyline(latlngs, {
            color: journey.color,
            weight: 4,
            opacity: 0.9,
            dashArray: path.dash ? "10 8" : null
          }).addTo(familyMap);
        });
        journey.stops.forEach(function (stop) {
          var marker = L.marker([stop.lat, stop.lng], {
            icon: L.divIcon({
              className: "",
              html: "<div class='map-pin'><span style='background:" + journey.color + "'></span>" + (stop.when ? "<em class='map-when' style='--pin:" + journey.color + "'>" + escapeHtml(stop.when) + "</em>" : "") + "</div>",
              iconSize: [44, 44],
              iconAnchor: [22, 22]
            }),
            keyboard: true,
            title: stop.place
          });
          marker.on("click", function () { openPlace(stop, journey); });
          marker.addTo(familyMap);
          bounds.push([stop.lat, stop.lng]);
        });
      });
      familyMap._familyBounds = bounds;
      familyMap.on("zoomend moveend", placeMapLabels);
    }
    familyMap.invalidateSize();
    if (familyMap._familyBounds && familyMap._familyBounds.length) {
      var home = familyMap._familyBounds.filter(function (point) { return point[1] < -70; });
      familyMap.fitBounds(home.length ? home : familyMap._familyBounds, { padding: [24, 24], maxZoom: 5 });
    }
    placeMapLabels();
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch];
    });
  }

  function stopWhen(journey, place) {
    var stop = journey.stops.filter(function (item) { return item.place === place; })[0];
    return stop && stop.when ? stop.when : "";
  }

  function datedJourneySummary(journey) {
    var when = function (place) {
      var value = stopWhen(journey, place);
      return value ? " (" + value + ")" : "";
    };
    if (journey.id === "rushing") {
      return "North Carolina" + when("Anson County, North Carolina") + ", then Tennessee" + when("Bedford County, Tennessee") + ", then Perry County, Illinois" + when("Perry County, Illinois") + ", and later California" + when("Northern California") + ".";
    }
    if (journey.id === "branscomb") {
      return "Virginia" + when("Henry County, Virginia") + ", then Maysville, Missouri" + when("Maysville, DeKalb County, Missouri") + ", then Long Valley in Mendocino" + when("Long Valley, Mendocino County") + ".";
    }
    if (journey.id === "mcgowan") {
      var ireland = [stopWhen(journey, "County Roscommon, Ireland"), stopWhen(journey, "Ireland")].filter(Boolean);
      return "Ireland" + (ireland.length ? " (" + ireland.join(", ") + ")" : "") + ", then New York" + when("Manhattan, New York") + ", then San Francisco" + when("San Francisco, California") + ".";
    }
    if (journey.id === "solis") {
      return "Chihuahua" + when("Chihuahua, Mexico") + " to El Paso" + when("El Paso, Texas") + ", then San Francisco" + when("San Francisco, California") + ".";
    }
    if (journey.id === "rathjens") {
      return "Elmshorn" + when("Elmshorn, Germany") + " to Laytonville" + when("Laytonville, California") + ". The dashed line is Augusta’s possible route from Metz" + when("Metz, France") + ".";
    }
    if (journey.id === "leahy") {
      return "County Tipperary" + when("County Tipperary, Ireland") + " to New York" + when("Manhattan, New York") + ", then San Francisco" + when("San Francisco, California") + ". The dashed line is Margaret’s possible Cashel origin" + when("Cashel, County Tipperary") + ", from a tree profile only.";
    }
    return journey.summary;
  }

  function placeMapLabels() {
    var host = $("family-map");
    if (!host) return;
    var mapBox = host.getBoundingClientRect();
    var zoom = host.querySelector(".leaflet-control-zoom");
    var zoomBox = zoom ? zoom.getBoundingClientRect() : null;
    var pins = Array.prototype.map.call(host.querySelectorAll(".leaflet-marker-icon .map-pin"), function (pin) {
      var dot = pin.querySelector("span");
      var label = pin.querySelector(".map-when");
      if (!dot || !label) return null;
      var box = dot.getBoundingClientRect();
      label.hidden = false;
      label.style.left = "auto";
      label.style.right = "auto";
      label.style.top = "auto";
      label.style.transform = "none";
      return {
        pin: pin,
        label: label,
        x: box.left + box.width / 2,
        y: box.top + box.height / 2,
        pinBox: box
      };
    }).filter(Boolean);
    var visible = pins.filter(function (item) {
      var onMap = item.x >= mapBox.left + 4 && item.x <= mapBox.right - 4 && item.y >= mapBox.top + 4 && item.y <= mapBox.bottom - 4;
      if (!onMap) item.label.hidden = true;
      return onMap;
    });
    var clusters = [];
    visible.forEach(function (item) {
      var home = null;
      clusters.forEach(function (cluster) {
        if (home) return;
        if (cluster.some(function (other) { return Math.hypot(other.x - item.x, other.y - item.y) < 30; })) home = cluster;
      });
      if (home) home.push(item);
      else clusters.push([item]);
    });
    var occupied = visible.map(function (item) { return item.pinBox; });
    if (zoomBox) occupied.push(zoomBox);
    clusters.forEach(function (cluster) {
      cluster.sort(function (a, b) { return a.y - b.y || a.x - b.x; });
      if (cluster.length === 1) placeOneLabel(cluster[0], occupied, mapBox);
      else placeClusterLabels(cluster, occupied, mapBox);
    });
    visible.forEach(function (item) {
      if (item.label.hidden) placeOneLabel(item, occupied, mapBox);
    });
  }

  function boxesOverlap(a, b, pad) {
    return a.left < b.right + pad && a.right > b.left - pad && a.top < b.bottom + pad && a.bottom > b.top - pad;
  }

  function labelFits(box, occupied, mapBox) {
    if (box.left < mapBox.left + 2 || box.right > mapBox.right - 2 || box.top < mapBox.top + 2 || box.bottom > mapBox.bottom - 2) return false;
    return occupied.every(function (other) { return !boxesOverlap(box, other, 2); });
  }

  function setLabelPoint(item, left, top) {
    var pinBox = item.pin.getBoundingClientRect();
    item.label.style.left = (left - pinBox.left) + "px";
    item.label.style.top = (top - pinBox.top) + "px";
    item.label.style.transform = "none";
  }

  function placeOneLabel(item, occupied, mapBox) {
    item.label.hidden = false;
    var labelBox = item.label.getBoundingClientRect();
    var w = labelBox.width;
    var h = labelBox.height;
    var gaps = [8, 16, 26, 38];
    for (var g = 0; g < gaps.length; g++) {
      var gap = gaps[g];
      var spots = [
        [item.x + gap, item.y - h / 2],
        [item.x - gap - w, item.y - h / 2],
        [item.x - w / 2, item.y - gap - h],
        [item.x - w / 2, item.y + gap],
        [item.x + gap, item.y - gap - h],
        [item.x - gap - w, item.y - gap - h],
        [item.x + gap, item.y + gap],
        [item.x - gap - w, item.y + gap]
      ];
      for (var i = 0; i < spots.length; i++) {
        setLabelPoint(item, spots[i][0], spots[i][1]);
        var box = item.label.getBoundingClientRect();
        if (labelFits(box, occupied, mapBox)) {
          occupied.push(box);
          return;
        }
      }
    }
    item.label.hidden = true;
  }

  function placeClusterLabels(cluster, occupied, mapBox) {
    var left = Math.min.apply(null, cluster.map(function (item) { return item.pinBox.left; }));
    var right = Math.max.apply(null, cluster.map(function (item) { return item.pinBox.right; }));
    var top = Math.min.apply(null, cluster.map(function (item) { return item.y; }));
    var gap = 3;
    var heights = cluster.map(function (item) { return item.label.getBoundingClientRect().height; });
    var stackH = heights.reduce(function (sum, h) { return sum + h; }, 0) + gap * (cluster.length - 1);
    var width = Math.max.apply(null, cluster.map(function (item) { return item.label.getBoundingClientRect().width; }));
    var sides = [
      { x: right + 8, y: top - stackH / 2 },
      { x: left - 8 - width, y: top - stackH / 2 },
      { x: (left + right) / 2 - width / 2, y: top - 10 - stackH },
      { x: (left + right) / 2 - width / 2, y: Math.max.apply(null, cluster.map(function (item) { return item.pinBox.bottom; })) + 8 }
    ];
    for (var s = 0; s < sides.length; s++) {
      var y = sides[s].y;
      var trial = [];
      var ok = true;
      for (var i = 0; i < cluster.length; i++) {
        setLabelPoint(cluster[i], sides[s].x, y);
        var box = cluster[i].label.getBoundingClientRect();
        if (!labelFits(box, occupied.concat(trial), mapBox)) { ok = false; break; }
        trial.push(box);
        y += heights[i] + gap;
      }
      if (ok) {
        trial.forEach(function (box) { occupied.push(box); });
        return;
      }
    }
    cluster.forEach(function (item) { placeOneLabel(item, occupied, mapBox); });
  }

  function focusJourney(journey) {
    if (!familyMap || !journey.stops.length) return;
    familyMap.fitBounds(journey.stops.map(function (stop) { return [stop.lat, stop.lng]; }), { padding: [36, 36] });
  }

  function show(view, person, replace) {
    state.view = view;
    VIEWS.forEach(function (name) {
      var node = $(name + "-view");
      node.hidden = name !== view;
    });
    document.querySelectorAll(".views button, .tabbar button").forEach(function (btn) {
      if (btn.getAttribute("data-view") === view) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });
    if (view === "tree" && treeView) requestAnimationFrame(function () { treeView.apply(false); placeGenLabels(); });
    if (view === "fan" && fanView && fanView.scale === 1 && fanView.tx === 0) requestAnimationFrame(focusFan);
    if (view === "places") requestAnimationFrame(renderMap);
    writeHash(replace);
    if (!person && state.person) { /* keep sheet */ }
  }

  function writeHash(replace) {
    var hash = state.view + (state.person ? "/" + state.person : "");
    var next = "#" + hash;
    if (location.hash === next) return;
    suppress = true;
    if (replace) history.replaceState({ view: state.view, person: state.person }, "", next);
    else history.pushState({ view: state.view, person: state.person }, "", next);
    suppress = false;
  }

  function applyHash(replace) {
    var raw = (location.hash || "#tree").replace(/^#/, "");
    var bits = raw.split("/").filter(Boolean);
    var alias = { map: "places", story: "summary", notables: "summary", sources: "artifacts" };
    var viewName = alias[bits[0]] || bits[0];
    var view = VIEWS.indexOf(viewName) !== -1 ? viewName : "tree";
    var person = bits[1] && byId[bits[1]] ? bits[1] : (byId[bits[0]] ? bits[0] : null);
    if (byId[bits[0]] && VIEWS.indexOf(bits[0]) === -1) view = state.view || "tree";
    state.view = view;
    show(view, person, replace !== false);
    if (person) openPerson(person, true);
    else if (state.person) closePerson(true);
  }

  function bindGlobal() {
    $("sheet-close").addEventListener("click", function () { closePerson(false); });
    $("backdrop").addEventListener("click", function () { closePerson(false); });
    $("search-open").addEventListener("click", openSearch);
    $("theme-toggle").addEventListener("click", toggleTheme);
    $("theme-toggle").setAttribute("aria-pressed", document.documentElement.dataset.theme === "dark" ? "true" : "false");
    $("viewer-close").addEventListener("click", closeViewer);
    $("search-input").addEventListener("input", function () { renderSearch($("search-input").value); });
    document.addEventListener("keydown", function (event) {
      if (event.key === "/" && !event.metaKey && !event.ctrlKey && event.target.tagName !== "INPUT") {
        event.preventDefault();
        openSearch();
      } else if (event.key === "Escape") {
        if (!$("search").hidden) closeSearch();
        else if (!$("viewer").hidden) closeViewer();
        else if (state.person) closePerson(false);
      } else if (event.key === "0" && event.target.tagName !== "INPUT") {
        if (state.view === "fan") focusFan();
        else focusTree(data.meta.subjectId);
      }
    });
    window.addEventListener("hashchange", function () { if (!suppress) applyHash(true); });
    window.addEventListener("resize", function () {
      if (state.view === "tree" && !state.person) openTreeHome(true);
    });
  }

  function openSearch() {
    $("search").hidden = false;
    $("search-input").value = "";
    renderSearch("");
    $("search-input").focus();
  }
  function closeSearch() { $("search").hidden = true; }

  function renderSearch(query) {
    var list = $("search-results");
    list.textContent = "";
    var q = query.trim().toLowerCase();
    var people = data.people.filter(function (p) {
      if (!q) return p.inTree !== false;
      var hay = [p.name, p.shortName, (p.aka || []).join(" "), p.relation, p.role, lineName(p.line), lifeLine(p), placeLine(p)].join(" ").toLowerCase();
      return hay.indexOf(q) !== -1;
    }).slice(0, 40);
    if (!people.length) {
      list.appendChild(el("li", { class: "empty", text: q ? "No one in this record matches." : "Type a name." }));
      return;
    }
    people.forEach(function (p) {
      var btn = el("button", { type: "button" });
      btn.appendChild(el("span", { class: "who", text: p.name }));
      btn.appendChild(el("span", { class: "meta", text: [p.relation, confLabel(p.confidence), p.inTree === false ? "Not on the chart" : ""].filter(Boolean).join(" · ") }));
      btn.addEventListener("click", function () {
        closeSearch();
        if (layout.positions[p.id]) show("tree", p.id, false);
        openPerson(p.id);
      });
      list.appendChild(el("li", null, [btn]));
    });
    if (q) {
      data.checked.filter(function (item) { return item.name.toLowerCase().indexOf(q) !== -1; }).forEach(function (item) {
        list.appendChild(el("li", null, [
          el("button", { type: "button" }, [
            el("span", { class: "who", text: item.name }),
            el("span", { class: "meta", text: "Not a match · " + item.text })
          ])
        ]));
      });
    }
  }

  function toggleTheme() {
    var next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    if (next === "light") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = "dark";
    localStorage.setItem("rushing-theme", next === "dark" ? "dark" : "light");
    $("theme-toggle").setAttribute("aria-pressed", next === "dark" ? "true" : "false");
  }

  function lifeEvents(person) {
    var items = [];
    if (person.birth && person.birth.date) items.push("Born " + person.birth.date + (person.birth.place ? ", " + person.birth.place : ""));
    unionsFor(person.id).forEach(function (u) {
      if ((u.partners || []).indexOf(person.id) === -1) return;
      (u.events || []).forEach(function (event) {
        items.push((event.label || "Event") + ": " + event.text);
      });
    });
    if (person.death && person.death.date) items.push("Died " + person.death.date + (person.death.place ? ", " + person.death.place : ""));
    return items;
  }

  function artifactsFor(id) {
    var names = {
      "joseph-peter-mcgowan": ["Joseph P. McGowan", "Joseph Peter McGowan"],
      "nora-leahy": ["Nora L. McGowan", "Nora Bridget (Leahy) McGowan"],
      "timothy-leahy": ["Timothy Leahy"],
      "margaret-hanley": ["Margaret (Hanley) Leahy"],
      "peter-j-mcgowan": ["Peter J. McGowan"],
      "annie-tynan": ["Annie T. (Tynan) McGowan", "Annie McGowan"],
      "mary-conlon": ["Mary T. (McGowan) Conlon"]
    };
    return (data.gallery || []).filter(function (art) {
      return (names[id] || []).some(function (name) { return (art.peopleNames || []).indexOf(name) !== -1; });
    });
  }

  function artifactById(id) {
    var image = (data.gallery || []).filter(function (art) { return art.id === id; })[0];
    if (image) return image;
    return (data.galleryDocs || []).filter(function (art) { return art.id === id; })[0];
  }

  function renderArtifacts() {
    var root = $("artifacts-view");
    root.textContent = "";
    root.appendChild(el("div", { class: "record-head" }, [
      el("p", { class: "kicker", text: "Documents and stones" }),
      el("h2", { text: "Artifacts" }),
      el("p", { text: "The stones, the death notice, and the ship lists come first. The source cards below are grouped by family side." })
    ]));
    var grid = el("div", { class: "artifact-grid" });
    (data.gallery || []).forEach(function (art) {
      grid.appendChild(artifactCard(art, true));
    });
    root.appendChild(grid);
    [
      ["rushing", "Rushing side"],
      ["branscomb", "Branscomb and Rathjens"],
      ["mcgowan", "McGowan and Leahy"],
      ["solis", "Solis and Hernandez"]
    ].forEach(function (side) {
      var section = el("section", { class: "doc-group" });
      section.appendChild(el("h3", { text: side[1] }));
      (data.galleryDocs || []).filter(function (doc) { return doc.side === side[0]; }).forEach(function (doc) {
        section.appendChild(artifactCard(doc, false));
      });
      root.appendChild(section);
    });
  }

  function artifactCard(art, image) {
    var card = el("button", { type: "button", class: "artifact-card" + (image ? " image-card" : " doc-card") });
    if (image) card.appendChild(el("img", { src: art.image, alt: art.alt || art.title }));
    var copy = el("div", { class: "artifact-copy" });
    copy.appendChild(el("p", { class: "kicker", text: image ? "Image" : (art.when || "Document") }));
    copy.appendChild(el("h3", { text: art.title }));
    copy.appendChild(el("p", { text: art.caption }));
    if (art.confidence) copy.appendChild(el("span", { class: "badge " + art.confidence, text: confLabel(art.confidence) }));
    card.appendChild(copy);
    card.addEventListener("click", function () { openArtifact(art.id); });
    return card;
  }

  function openArtifact(id) {
    var art = artifactById(id);
    if (!art) return;
    var body = $("viewer-body");
    body.textContent = "";
    body.appendChild(el("h2", { id: "viewer-title", text: art.title }));
    if (art.image) body.appendChild(el("img", { src: art.image, alt: art.alt || art.title }));
    body.appendChild(el("p", { text: art.caption }));
    if (art.peopleText) body.appendChild(el("p", { class: "fine", text: art.peopleText }));
    if (art.confidence) body.appendChild(el("span", { class: "badge " + art.confidence, text: confLabel(art.confidence) }));
    if (art.peopleNames && art.peopleNames.length) {
      body.appendChild(el("h3", { text: "People named" }));
      body.appendChild(el("p", { text: art.peopleNames.join(", ") }));
    }
    if (art.url) {
      body.appendChild(el("p", null, [
        el("a", { href: art.url, target: "_blank", rel: "noopener noreferrer", text: "Open the source" })
      ]));
    }
    $("viewer").hidden = false;
    $("viewer-close").focus();
  }

  function closeViewer() {
    $("viewer").hidden = true;
  }

  function renderTimeline() {
    var root = $("timeline-view");
    root.textContent = "";
    root.appendChild(el("div", { class: "record-head" }, [
      el("p", { class: "kicker", text: "Dated events" }),
      el("h2", { text: "Timeline" }),
      el("p", { text: "Dated events for deceased people, beginning with Robert Rushing’s birth before 1755. Living people are not listed." })
    ]));
    var feed = el("div", { class: "timeline-feed" });
    (data.timeline || []).forEach(function (event) {
      var card = el("article", { class: "time-card" });
      card.appendChild(el("p", { class: "kicker", text: event.when }));
      card.appendChild(el("h3", { text: event.title }));
      card.appendChild(el("p", { text: event.text }));
      if (event.confidence) card.appendChild(el("span", { class: "badge " + event.confidence, text: confLabel(event.confidence) }));
      if (event.peopleNames && event.peopleNames.length) {
        card.appendChild(el("p", { class: "fine", text: event.peopleNames.join(", ") }));
      }
      var who = el("div", { class: "who" });
      (event.sources || []).forEach(function (src) {
        if (!src.url) return;
        who.appendChild(el("a", { href: src.url, target: "_blank", rel: "noopener noreferrer", text: src.title }));
      });
      if (who.childNodes.length) card.appendChild(who);
      feed.appendChild(card);
    });
    root.appendChild(feed);
  }

  function renderSummary() {
    var root = $("summary-view");
    root.textContent = "";
    root.appendChild(el("div", { class: "record-head" }, [
      el("p", { class: "kicker", text: "Four sides" }),
      el("h2", { text: "Summary" }),
      el("p", { text: "One chapter for each side of the family. The small numbers open the sources." })
    ]));
    var nav = el("nav", { class: "chapter-nav", "aria-label": "Chapters" });
    (data.chapters || []).forEach(function (chapter) {
      var btn = el("button", { type: "button", class: "chip", text: chapter.title.replace(/^The /, "").replace(/ Side$/, "") });
      btn.addEventListener("click", function () {
        var target = document.getElementById("chapter-" + chapter.id);
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      nav.appendChild(btn);
    });
    root.appendChild(nav);
    var list = el("div", { class: "chapter-list" });
    (data.chapters || []).forEach(function (chapter) {
      var article = el("article", { class: "chapter", id: "chapter-" + chapter.id, style: "--line:" + cssVar(chapter.line) });
      article.appendChild(el("h3", { text: chapter.title }));
      (chapter.sections || []).forEach(function (section) {
        if (section.heading) article.appendChild(el("h4", { text: section.heading }));
        (section.paragraphs || []).forEach(function (para) {
          var p = el("p");
          p.appendChild(document.createTextNode(para.text + " "));
          (para.notes || []).forEach(function (num) {
            var note = (data.footnotes || {})[num];
            if (!note || !note.url) return;
            var sup = el("sup");
            var a = el("a", { href: note.url, target: "_blank", rel: "noopener noreferrer", text: num, title: note.site || "Source" });
            sup.appendChild(a);
            p.appendChild(sup);
          });
          article.appendChild(p);
        });
      });
      list.appendChild(article);
    });
    root.appendChild(list);
  }

  function placeMatches(place, personPlace) {
    if (!place || !personPlace) return false;
    var a = place.toLowerCase();
    var b = personPlace.toLowerCase();
    if (b.indexOf(a) !== -1 || a.indexOf(b) !== -1) return true;
    var token = a.split(",")[0].trim();
    return token.length > 4 && b.indexOf(token) !== -1;
  }

  function openPlace(stop, journey) {
    var panel = $("place-panel");
    panel.hidden = false;
    panel.textContent = "";
    panel.appendChild(el("h3", { text: stop.place }));
    panel.appendChild(el("p", { text: (stop.when ? stop.when + ". " : "") + (stop.who || "") }));
    panel.appendChild(el("p", { class: "fine", text: journey.name }));
    var peopleHere = data.people.filter(function (person) {
      if (person.living) return false;
      var birth = person.birth && person.birth.place;
      var death = person.death && person.death.place;
      return placeMatches(stop.place, birth) || placeMatches(stop.place, death);
    });
    if (!peopleHere.length) panel.appendChild(el("p", { text: "No deceased person in this record has this place written as a birthplace or a death place." }));
    peopleHere.forEach(function (person) {
      var btn = el("button", { type: "button", text: person.name });
      btn.addEventListener("click", function () { openPerson(person.id); });
      panel.appendChild(btn);
    });
    var events = (data.timeline || []).filter(function (event) {
      return event.place && placeMatches(stop.place, event.place);
    }).slice(0, 8);
    events.forEach(function (event) {
      panel.appendChild(el("p", { class: "fine", text: event.year + " · " + event.title }));
    });
    var close = el("button", { type: "button", text: "Close" });
    close.addEventListener("click", function () { panel.hidden = true; });
    panel.appendChild(close);
    panel.scrollTop = 0;
  }

  window.addEventListener("beforeprint", function () {
    if (state.view === "tree") fitTree();
    if (state.view === "fan") fitFan();
  });

  load();
})();
