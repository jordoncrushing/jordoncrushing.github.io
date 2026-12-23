/* Column pedigree for the Rushing–McGowan tree.
   Ancestors sit in lanes. Parents and Jordon form a tight group
   on the seam between the father's side and the mother's side.
   Pure data in, positions out. No DOM. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.FamilyLayout = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  var SIDE_W = 164;
  var SIDE_H = 98;
  var SIDE_GAP = 8;
  var COUPLE_GAP = 18;
  var LANE_GAP = 36;
  var EDGE_GAP = 78;
  var HEADER = 136;
  var FOOTER = 64;
  var LABEL_W = 118;

  var GEN_LABELS = [
    "Jordon & brothers",
    "Parents",
    "Grandparents",
    "Great-grandparents",
    "2nd great-grandparents",
    "3rd great-grandparents",
    "4th great-grandparents",
    "5th great-grandparents",
    "6th great-grandparents",
    "7th great-grandparents",
  ];

  var LANE_ORDER = ["rushing", "wood", "branscomb", "rathjens", "mcgowan", "solis"];

  function index(data) {
    var byId = {};
    data.people.forEach(function (p) { byId[p.id] = p; });
    var parentsOf = {};
    var spousesOf = {};
    data.unions.forEach(function (u) {
      (u.children || []).forEach(function (c) {
        parentsOf[c.id] = { union: u, confidence: c.confidence };
      });
      (u.partners || []).forEach(function (pid, i) {
        spousesOf[pid] = spousesOf[pid] || [];
        u.partners.forEach(function (oid, j) {
          if (i === j) return;
          spousesOf[pid].push({ id: oid, unionId: u.id, confidence: u.confidence });
        });
      });
    });

    var subject = data.meta.subjectId;
    var direct = {};
    function walk(id) {
      if (!id || direct[id]) return;
      var person = byId[id];
      if (!person || person.inTree === false) return;
      direct[id] = true;
      var link = parentsOf[id];
      if (!link) return;
      link.union.partners.forEach(walk);
    }
    walk(subject);

    var gen = {};
    function walkGen(id) {
      var link = parentsOf[id];
      if (!link) return;
      link.union.partners.forEach(function (pid) {
        if (!direct[pid]) return;
        gen[pid] = gen[id] + 1;
        walkGen(pid);
      });
    }
    gen[subject] = 0;
    walkGen(subject);

    data.unions.forEach(function (u) {
      var directChild = (u.children || []).filter(function (c) { return direct[c.id]; })[0];
      if (!directChild || gen[directChild.id] == null) return;
      var g = gen[directChild.id];
      (u.children || []).forEach(function (c) {
        var person = byId[c.id];
        if (!person || person.inTree === false || direct[c.id]) return;
        gen[c.id] = g;
      });
    });
    data.people.forEach(function (p) {
      if (p.inTree === false || gen[p.id] != null) return;
      (p.siblingOf || []).some(function (sid) {
        if (gen[sid] != null) { gen[p.id] = gen[sid]; return true; }
        return false;
      });
    });
    data.people.forEach(function (p) {
      if (p.inTree === false || gen[p.id] != null) return;
      if (p.beside && gen[p.beside] != null) gen[p.id] = gen[p.beside];
    });

    var maxGen = 0;
    Object.keys(gen).forEach(function (id) {
      if (direct[id] && gen[id] > maxGen) maxGen = gen[id];
    });

    return {
      byId: byId,
      parentsOf: parentsOf,
      spousesOf: spousesOf,
      direct: direct,
      gen: gen,
      maxGen: maxGen,
      subject: subject,
    };
  }

  function laneFor(person) {
    if (!person) return "branscomb";
    if (person.line === "rathjens" || person.line === "biesalski" || person.line === "lentens") return "rathjens";
    if (person.line === "leahy" || person.line === "tynan" || person.line === "hanley" || person.line === "oreilly" || person.line === "luby" || person.line === "power") return "mcgowan";
    if (person.line === "barrios" || person.line === "hernandez" || person.line === "montemayor") return "solis";
    if (person.line === "poe" || person.line === "middleton" || person.line === "lockhart" || person.line === "taylor" || person.line === "lambert" || person.line === "earnest") return "branscomb";
    if (person.line === "wood" || person.line === "berry" || person.line === "jones" || person.line === "vaughn" || person.line === "mckenzie" || person.line === "mcneeley") return "wood";
    if (person.line === "craig" || person.line === "brooks" || person.line === "mccrary" || person.line === "murphy" || person.line === "haile" || person.line === "deason" || person.line === "jackson" || person.line === "couch") return "rushing";
    if (LANE_ORDER.indexOf(person.line) !== -1) return person.line;
    return "branscomb";
  }

  function placeCount(person) {
    if (!person || person.living) return 0;
    var birth = person.birth && person.birth.place;
    var death = person.death && person.death.place;
    if (birth && death && birth !== death) return 2;
    if (birth || death) return 1;
    return 0;
  }

  function cardSize(person, kind) {
    var w = kind === "side" ? SIDE_W : kind === "root" ? 216 : 188;
    var name = person.shortName || person.name;
    var per = kind === "side" ? 16 : 17;
    var lines = Math.min(kind === "side" ? 2 : 3, Math.max(1, Math.ceil(String(name).length / per)));
    var h = 18 + lines * (kind === "side" ? 17 : 21);
    h += 16;
    if (kind !== "side" && !person.living && (person.birth || person.death)) h += 16;
    h += placeCount(person) * (kind === "side" ? 14 : 15);
    if (kind !== "side" && person.notable) h += 16;
    h += 20;
    if (kind === "root") h += 6;
    return { w: w, h: Math.max(h, kind === "side" ? SIDE_H : 88) };
  }

  function stackIds(graph, directId) {
    var link = graph.parentsOf[directId];
    var ids = [];
    if (link) {
      (link.union.children || []).forEach(function (c) {
        var person = graph.byId[c.id];
        if (!person || person.inTree === false || c.id === directId || graph.direct[c.id]) return;
        ids.push(c.id);
      });
    }
    Object.keys(graph.byId).forEach(function (pid) {
      var person = graph.byId[pid];
      if (!person || person.inTree === false) return;
      if ((person.siblingOf || []).indexOf(directId) !== -1 && ids.indexOf(pid) === -1) ids.push(pid);
    });
    var seen = {};
    var ordered = [];
    function addBeside(id) {
      Object.keys(graph.byId).forEach(function (pid) {
        var person = graph.byId[pid];
        if (!person || person.inTree === false || person.beside !== id || seen[pid]) return;
        seen[pid] = true;
        ordered.push(pid);
      });
    }
    ids.forEach(function (id) {
      if (seen[id]) return;
      seen[id] = true;
      ordered.push(id);
      addBeside(id);
    });
    return ordered;
  }

  function layout(data, options) {
    var showSide = !!(options && options.collaterals);
    var graph = index(data);
    var byId = graph.byId;
    var pos = {};
    var H_GAP = 36;
    var V_GAP = 88;
    var SIB_GAP = 18;

    function sizeOf(id, kind) {
      return cardSize(byId[id], kind || (graph.direct[id] ? "direct" : "side"));
    }

    function directParents(id) {
      var link = graph.parentsOf[id];
      if (!link) return [];
      return (link.union.partners || []).filter(function (pid) { return graph.direct[pid]; });
    }

    function sidePeople(id) {
      if (!showSide || !graph.direct[id]) return [];
      var out = [];
      stackIds(graph, id).forEach(function (sid) {
        if (!byId[sid] || byId[sid].inTree === false) return;
        out.push(sid);
        (graph.spousesOf[sid] || []).forEach(function (sp) {
          var person = byId[sp.id];
          if (!person || person.inTree === false || graph.direct[sp.id]) return;
          if (out.indexOf(sp.id) === -1) out.push(sp.id);
        });
      });
      return out;
    }

    var widthMemo = {};
    var computing = {};
    function subtreeWidth(id) {
      if (widthMemo[id] != null) return widthMemo[id];
      if (computing[id]) return sizeOf(id, "direct").w;
      computing[id] = true;
      var own = sizeOf(id, "direct").w;
      sidePeople(id).forEach(function (sid) { own += SIB_GAP + sizeOf(sid, "side").w; });
      var pars = directParents(id);
      var up = 0;
      pars.forEach(function (pid, i) { up += subtreeWidth(pid) + (i ? H_GAP : 0); });
      widthMemo[id] = Math.max(own, up || own);
      computing[id] = false;
      return widthMemo[id];
    }

    var maxH = {};
    function noteHeight(id, g, kind) {
      var h = sizeOf(id, kind).h;
      if (!maxH[g] || h > maxH[g]) maxH[g] = h;
    }
    function walkHeights(id) {
      var g = graph.gen[id];
      noteHeight(id, g, "direct");
      sidePeople(id).forEach(function (sid) { noteHeight(sid, g, "side"); });
      directParents(id).forEach(walkHeights);
    }
    walkHeights(graph.subject);

    var rowY = {};
    rowY[graph.maxGen] = HEADER;
    for (var g = graph.maxGen - 1; g >= 0; g--) {
      rowY[g] = rowY[g + 1] + (maxH[g + 1] || 96) + V_GAP;
    }

    function place(id, xLeft) {
      var span = subtreeWidth(id);
      var sz = sizeOf(id, "direct");
      var g = graph.gen[id];
      var sides = sidePeople(id);
      var pars = directParents(id);
      if (pars.length) {
        var widths = pars.map(function (pid) { return subtreeWidth(pid); });
        var total = 0;
        widths.forEach(function (w, i) { total += w + (i ? H_GAP : 0); });
        var start = xLeft + (span - total) / 2;
        pars.forEach(function (pid, i) {
          place(pid, start);
          start += widths[i] + H_GAP;
        });
      }
      var anchor = xLeft + span / 2;
      if (pars.length) {
        anchor = pars.reduce(function (sum, pid) { return sum + pos[pid].x + pos[pid].w / 2; }, 0) / pars.length;
      }
      var own = sz.w;
      sides.forEach(function (sid) { own += SIB_GAP + sizeOf(sid, "side").w; });
      var x = anchor - sz.w / 2;
      var rightEdge = x + own;
      if (rightEdge > xLeft + span) x -= rightEdge - (xLeft + span);
      if (x < xLeft) x = xLeft;
      pos[id] = {
        id: id, x: x, y: rowY[g], w: sz.w, h: sz.h,
        gen: g, direct: true, lane: laneFor(byId[id])
      };
      var sx = x + sz.w + SIB_GAP;
      sides.forEach(function (sid) {
        var side = sizeOf(sid, "side");
        pos[sid] = {
          id: sid, x: sx, y: rowY[g], w: side.w, h: side.h,
          gen: g, direct: false, lane: laneFor(byId[sid])
        };
        sx += side.w + SIB_GAP;
      });
    }
    place(graph.subject, 24);

    // Parents otherwise sit at the center of two wide ancestor fans, which
    // leaves a phone looking at empty space between them. Draw the parents
    // and their siblings in toward Jordon so the near family can be read.
    (function pullNearFamily() {
      var subject = graph.subject;
      if (!pos[subject]) return;
      var parents = directParents(subject).filter(function (id) { return pos[id]; });
      if (parents.length !== 2) return;
      parents.sort(function (a, b) { return pos[a].x - pos[b].x; });
      var seam = pos[subject].x + pos[subject].w / 2;
      var gap = 36;
      function groupOf(id) {
        var ids = [id].concat(sidePeople(id)).filter(function (sid) { return pos[sid]; });
        ids.sort(function (a, b) { return pos[a].x - pos[b].x; });
        return ids;
      }
      var left = groupOf(parents[0]).filter(function (id) { return id !== parents[0]; });
      var right = groupOf(parents[1]).filter(function (id) { return id !== parents[1]; });
      var x = seam - gap / 2;
      x -= pos[parents[0]].w;
      pos[parents[0]].x = x;
      for (var i = left.length - 1; i >= 0; i--) {
        x -= SIB_GAP + pos[left[i]].w;
        pos[left[i]].x = x;
      }
      x = seam + gap / 2;
      pos[parents[1]].x = x;
      x += pos[parents[1]].w;
      right.forEach(function (id) {
        x += SIB_GAP;
        pos[id].x = x;
        x += pos[id].w;
      });
      var kids = [subject].concat(sidePeople(subject)).filter(function (id) { return pos[id]; });
      kids.sort(function (a, b) { return pos[a].x - pos[b].x; });
      var mid = (pos[parents[0]].x + pos[parents[0]].w / 2 + pos[parents[1]].x + pos[parents[1]].w / 2) / 2;
      var total = 0;
      kids.forEach(function (id, index) { total += pos[id].w + (index ? SIB_GAP : 0); });
      var kx = mid - total / 2;
      kids.forEach(function (id) {
        pos[id].x = kx;
        kx += pos[id].w + SIB_GAP;
      });
    })();

    function path(points) {
      return points.map(function (pt, i) {
        return (i ? "L " : "M ") + Math.round(pt[0]) + " " + Math.round(pt[1]);
      }).join(" ");
    }

    var edges = [];
    Object.keys(graph.direct).forEach(function (id) {
      if (!pos[id]) return;
      var link = graph.parentsOf[id];
      var pars = directParents(id);
      if (!link || !pars.length) return;
      var g = graph.gen[id];
      var channel = rowY[g] - V_GAP / 2;
      var children = [id].concat(sidePeople(id)).filter(function (cid) { return pos[cid]; });
      var xs = pars.map(function (pid) { return pos[pid].x + pos[pid].w / 2; })
        .concat(children.map(function (cid) { return pos[cid].x + pos[cid].w / 2; }));
      var left = Math.min.apply(null, xs);
      var right = Math.max.apply(null, xs);
      pars.forEach(function (pid) {
        var px = pos[pid].x + pos[pid].w / 2;
        edges.push({
          kind: "child",
          from: pid,
          to: id,
          confidence: link.union.confidence,
          unionId: link.union.id,
          d: path([[px, pos[pid].y + pos[pid].h], [px, channel]])
        });
      });
      if (right - left > 1) {
        edges.push({
          kind: "child",
          from: pars[0],
          to: id,
          confidence: link.union.confidence,
          unionId: link.union.id,
          d: path([[left, channel], [right, channel]])
        });
      }
      children.forEach(function (cid) {
        var cx = pos[cid].x + pos[cid].w / 2;
        var childConf = cid === id ? link.confidence : (byId[cid] && byId[cid].confidence) || link.confidence;
        edges.push({
          kind: "child",
          from: cid,
          to: id,
          confidence: childConf,
          unionId: link.union.id,
          d: path([[cx, channel], [cx, pos[cid].y]])
        });
      });
      if (pars.length === 2) {
        var a = pos[pars[0]];
        var b = pos[pars[1]];
        var leftCard = a.x < b.x ? a : b;
        var rightCard = a.x < b.x ? b : a;
        var space = rightCard.x - (leftCard.x + leftCard.w);
        if (space > 0 && space < 48) {
          var y = Math.round((leftCard.y + rightCard.y) / 2 + Math.min(leftCard.h, rightCard.h) / 2);
          edges.push({
            kind: "spouse",
            from: pars[0],
            to: pars[1],
            confidence: link.union.confidence,
            unionId: link.union.id,
            d: path([[leftCard.x + leftCard.w, y], [rightCard.x, y]])
          });
        }
      }
    });

    var minX = Infinity;
    var maxX = 0;
    var maxY = HEADER;
    Object.keys(pos).forEach(function (id) {
      var item = pos[id];
      if (item.x < minX) minX = item.x;
      if (item.x + item.w > maxX) maxX = item.x + item.w;
      if (item.y + item.h > maxY) maxY = item.y + item.h;
    });
    if (minX < 16) {
      var slide = 16 - minX;
      Object.keys(pos).forEach(function (id) { pos[id].x += slide; });
      maxX += slide;
    }
    maxX += 32;
    maxY += FOOTER;

    var bands = [];
    for (g = 0; g <= graph.maxGen; g++) {
      if (rowY[g] == null || !maxH[g]) continue;
      bands.push({
        gen: g,
        label: GEN_LABELS[g] || ("Generation " + g),
        y: rowY[g] - 16,
        h: maxH[g] + 32,
        cy: rowY[g] + maxH[g] / 2
      });
    }

    var missing = Object.keys(graph.direct).filter(function (id) { return !pos[id]; });

    return {
      positions: pos,
      edges: edges,
      bands: bands,
      bounds: { x: 0, y: 0, w: Math.max(maxX, 640), h: maxY },
      graph: {
        byId: graph.byId,
        parentsOf: graph.parentsOf,
        spousesOf: graph.spousesOf,
        direct: graph.direct,
        gen: graph.gen,
        maxGen: graph.maxGen,
        subject: graph.subject
      },
      missing: missing
    };
  }

  function fan(graph) {
    function units(id) {
      var link = graph.parentsOf[id];
      if (!link) return 1;
      var parents = link.union.partners.filter(function (pid) { return graph.direct[pid]; });
      if (!parents.length) return 1;
      return parents.reduce(function (sum, pid) { return sum + units(pid); }, 0);
    }
    var subject = graph.subject;
    var link = graph.parentsOf[subject];
    var parents = link ? link.union.partners.filter(function (pid) { return graph.direct[pid]; }) : [];
    var total = parents.reduce(function (sum, pid) { return sum + units(pid); }, 0) || 1;
    var firstSpan = parents.length ? 360 * (units(parents[0]) / total) : 180;
    var start = -firstSpan / 2;
    var wedges = [];
    function walk(id, a0, a1, depth) {
      if (id !== subject) wedges.push({ id: id, a0: a0, a1: a1, depth: depth, gen: graph.gen[id] });
      var plink = graph.parentsOf[id];
      if (!plink) return;
      var ps = plink.union.partners.filter(function (pid) { return graph.direct[pid]; });
      if (!ps.length) return;
      var t = ps.reduce(function (sum, pid) { return sum + units(pid); }, 0);
      var a = a0;
      ps.forEach(function (pid) {
        var span = (a1 - a0) * (units(pid) / t);
        walk(pid, a, a + span, depth + 1);
        a += span;
      });
    }
    walk(subject, start, start + 360, 0);
    return wedges;
  }

  return { layout: layout, index: index, fan: fan, GEN_LABELS: GEN_LABELS };
});
