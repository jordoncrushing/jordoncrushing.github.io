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
    if (person.line === "poe" || person.line === "middleton" || person.line === "lockhart" || person.line === "taylor" || person.line === "lambert") return "branscomb";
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

  function layout(data) {
    var graph = index(data);
    var byId = graph.byId;
    var pos = {};

    function sizeOf(id, kind) {
      return cardSize(byId[id], kind || (graph.direct[id] ? "direct" : "side"));
    }

    /* Rows inside each ancestor lane, generations 2+. */
    var rows = {};
    LANE_ORDER.forEach(function (lane) { rows[lane] = {}; });

    for (var g = 2; g <= graph.maxGen; g++) {
      LANE_ORDER.forEach(function (lane) {
        var directs = Object.keys(graph.direct).filter(function (id) {
          return graph.gen[id] === g && laneFor(byId[id]) === lane;
        });
        if (!directs.length) return;
        function coupleScore(id) {
          var best = 1000;
          data.unions.forEach(function (u) {
            var partnerIndex = (u.partners || []).indexOf(id);
            if (partnerIndex === -1) return;
            (u.children || []).forEach(function (child) {
              if (!graph.direct[child.id] || graph.gen[child.id] !== g - 1) return;
              var lower = rows[lane][g - 1];
              var childIndex = lower ? lower.directs.indexOf(child.id) : 0;
              if (childIndex < 0) childIndex = 40;
              var score = childIndex * 10 + partnerIndex;
              if (score < best) best = score;
            });
          });
          return best;
        }
        directs.sort(function (a, b) { return coupleScore(a) - coupleScore(b); });
        var stack = [];
        directs.forEach(function (id) {
          stackIds(graph, id).forEach(function (sid) {
            if (stack.indexOf(sid) === -1) stack.push(sid);
          });
        });
        var sizes = directs.map(function (id) { return sizeOf(id, "direct"); });
        var coupleW = sizes.reduce(function (s, sz, i) { return s + sz.w + (i ? COUPLE_GAP : 0); }, 0);
        var cols = stack.length ? Math.min(2, stack.length) : 0;
        var stackRows = cols ? Math.ceil(stack.length / cols) : 0;
        var stackW = cols ? cols * SIDE_W + (cols - 1) * SIDE_GAP : 0;
        var sideSizes = stack.map(function (id) { return sizeOf(id, "side"); });
        var rowHeights = [];
        var stackH = 0;
        for (var rr = 0; rr < stackRows; rr++) {
          var rh = SIDE_H;
          for (var cc = 0; cc < cols; cc++) {
            var item = sideSizes[rr * cols + cc];
            if (item && item.h > rh) rh = item.h;
          }
          rowHeights.push(rh);
          stackH += rh;
        }
        if (stackRows > 1) stackH += (stackRows - 1) * SIDE_GAP;
        var rowW = coupleW + (stack.length ? 14 + stackW : 0);
        var cardH = Math.max.apply(null, sizes.map(function (sz) { return sz.h; }));
        rows[lane][g] = {
          directs: directs,
          sizes: sizes,
          stack: stack,
          cols: cols,
          coupleW: coupleW,
          stackW: stackW,
          sideSizes: sideSizes,
          rowHeights: rowHeights,
          stackH: stackH,
          rowW: rowW,
          cardH: cardH,
        };
      });
    }

    var laneW = {};
    LANE_ORDER.forEach(function (lane) {
      var w = 0;
      Object.keys(rows[lane]).forEach(function (g) {
        if (rows[lane][g].rowW > w) w = rows[lane][g].rowW;
      });
      laneW[lane] = w ? w + 20 : 0;
    });

    var above = [];
    var below = [];
    for (g = 0; g <= graph.maxGen; g++) { above[g] = 48; below[g] = 48; }

    LANE_ORDER.forEach(function (lane) {
      Object.keys(rows[lane]).forEach(function (gs) {
        var row = rows[lane][gs];
        var gg = +gs;
        above[gg] = Math.max(above[gg], row.cardH / 2, row.stackH / 2);
        below[gg] = Math.max(below[gg], row.cardH / 2, row.stackH / 2);
      });
    });

    /* Focal generations 0 and 1, sized before they are placed. */
    var rootSize = sizeOf(graph.subject, "root");
    var rootStack = stackIds(graph, graph.subject);
    above[0] = Math.max(above[0], rootSize.h / 2, SIDE_H / 2);
    below[0] = Math.max(below[0], rootSize.h / 2, SIDE_H / 2);

    var gen1 = Object.keys(graph.direct).filter(function (id) { return graph.gen[id] === 1; });
    gen1.forEach(function (id) {
      var sz = sizeOf(id, "direct");
      var st = stackIds(graph, id);
      var cols = st.length ? Math.min(2, st.length) : 0;
      var sH = cols ? Math.ceil(st.length / cols) * SIDE_H + (Math.ceil(st.length / cols) - 1) * SIDE_GAP : 0;
      above[1] = Math.max(above[1], sz.h / 2, sH / 2);
      below[1] = Math.max(below[1], sz.h / 2, sH / 2);
    });

    var cy = [];
    cy[graph.maxGen] = HEADER + above[graph.maxGen];
    for (g = graph.maxGen - 1; g >= 0; g--) {
      cy[g] = cy[g + 1] + below[g + 1] + EDGE_GAP + above[g];
    }

    /* Place lanes left to right. */
    var cursor = LABEL_W;
    var laneLeft = {};
    LANE_ORDER.forEach(function (lane) {
      if (!laneW[lane]) return;
      laneLeft[lane] = cursor;
      cursor += laneW[lane] + LANE_GAP;
    });
    var lanesRight = cursor - LANE_GAP;

    function placeRow(lane, g) {
      var row = rows[lane][g];
      if (!row) return;
      var left = laneLeft[lane] + (laneW[lane] - row.rowW) / 2;
      var x = left;
      row.directs.forEach(function (id, i) {
        var sz = row.sizes[i];
        pos[id] = {
          id: id, x: x, y: cy[g] - sz.h / 2, w: sz.w, h: sz.h,
          gen: g, direct: true, lane: lane,
        };
        x += sz.w + COUPLE_GAP;
      });
      if (!row.stack.length) return;
      var anchor = pos[row.directs[row.directs.length - 1]];
      var stackLeft = anchor.x + anchor.w + 14;
      var stackTop = cy[g] - row.stackH / 2;
      var rowY = [];
      var yCursor = stackTop;
      (row.rowHeights || []).forEach(function (rh) {
        rowY.push(yCursor);
        yCursor += rh + SIDE_GAP;
      });
      row.stack.forEach(function (id, i) {
        var col = i % row.cols;
        var r = Math.floor(i / row.cols);
        var sz = row.sideSizes[i];
        pos[id] = {
          id: id,
          x: stackLeft + col * (SIDE_W + SIDE_GAP),
          y: rowY[r],
          w: SIDE_W,
          h: sz.h,
          gen: g,
          direct: false,
          lane: lane,
        };
      });
    }

    /* Side stacks that drop below the card need the next generation pushed down.
       Do a second Y pass if any stack was placed below. */
    var guard = 0;
    var dirty = true;
    while (dirty && guard < 4) {
      guard++;
      dirty = false;
      Object.keys(pos).forEach(function (id) { delete pos[id]; });
      LANE_ORDER.forEach(function (lane) {
        Object.keys(rows[lane]).forEach(function (gs) { placeRow(lane, +gs); });
      });
      var lowest = {};
      Object.keys(pos).forEach(function (id) {
        var p = pos[id];
        lowest[p.gen] = Math.max(lowest[p.gen] || 0, p.y + p.h);
      });
      for (g = graph.maxGen; g >= 1; g--) {
        if (!lowest[g]) continue;
        var nextTop = cy[g - 1] - above[g - 1];
        var need = lowest[g] + EDGE_GAP;
        if (need > nextTop + 1) {
          var shift = need - nextTop;
          for (var gg = g - 1; gg >= 0; gg--) cy[gg] += shift;
          dirty = true;
        }
      }
    }

    /* Parents sit on the seam between father's lanes and mother's lanes. */
    function placeFocal() {
      var father = gen1.filter(function (id) { return laneFor(byId[id]) === "rushing" || byId[id].line === "rushing"; })[0];
      var mother = gen1.filter(function (id) { return id !== father; })[0];
      if (!father) father = gen1[0];
      if (!mother) mother = gen1[1];
      var fs = sizeOf(father, "direct");
      var ms = sizeOf(mother, "direct");
      var paternalLanes = ["rushing", "wood", "branscomb", "rathjens"].filter(function (l) { return laneLeft[l] != null; });
      var seam = paternalLanes.length ? laneLeft[paternalLanes[paternalLanes.length - 1]] + laneW[paternalLanes[paternalLanes.length - 1]] + LANE_GAP / 2 : lanesRight / 2;
      var pairW = fs.w + 28 + ms.w;
      var fatherX = seam - pairW / 2;
      var motherX = fatherX + fs.w + 28;
      pos[father] = { id: father, x: fatherX, y: cy[1] - fs.h / 2, w: fs.w, h: fs.h, gen: 1, direct: true };
      pos[mother] = { id: mother, x: motherX, y: cy[1] - ms.h / 2, w: ms.w, h: ms.h, gen: 1, direct: true };

      function placeSide(anchorId, ids, side) {
        if (!ids.length) return;
        var cols = Math.min(2, ids.length);
        var rowsN = Math.ceil(ids.length / cols);
        var blockW = cols * SIDE_W + (cols - 1) * SIDE_GAP;
        var blockH = rowsN * SIDE_H + (rowsN - 1) * SIDE_GAP;
        var anchor = pos[anchorId];
        var left = side === "left" ? anchor.x - 14 - blockW : anchor.x + anchor.w + 14;
        var top = anchor.y + anchor.h / 2 - blockH / 2;
        ids.forEach(function (id, i) {
          var col = i % cols;
          var r = Math.floor(i / cols);
          pos[id] = {
            id: id,
            x: left + col * (SIDE_W + SIDE_GAP),
            y: top + r * (SIDE_H + SIDE_GAP),
            w: SIDE_W, h: SIDE_H, gen: 1, direct: false,
          };
        });
      }
      placeSide(father, stackIds(graph, father), "left");
      placeSide(mother, stackIds(graph, mother), "right");

      var rootX = (pos[father].x + pos[father].w / 2 + pos[mother].x + pos[mother].w / 2) / 2 - rootSize.w / 2;
      pos[graph.subject] = {
        id: graph.subject,
        x: rootX,
        y: cy[0] - rootSize.h / 2,
        w: rootSize.w,
        h: rootSize.h,
        gen: 0,
        direct: true,
      };
      var leftN = Math.ceil(rootStack.length / 2);
      var leftIds = rootStack.slice(0, leftN);
      var rightIds = rootStack.slice(leftN);
      leftIds.forEach(function (id, i) {
        var fromCard = leftIds.length - i;
        pos[id] = {
          id: id,
          x: rootX - 16 - fromCard * SIDE_W - (fromCard - 1) * SIDE_GAP,
          y: cy[0] + rootSize.h / 2 - SIDE_H / 2,
          w: SIDE_W, h: SIDE_H, gen: 0, direct: false,
        };
      });
      rightIds.forEach(function (id, i) {
        pos[id] = {
          id: id,
          x: rootX + rootSize.w + 16 + i * (SIDE_W + SIDE_GAP),
          y: cy[0] + rootSize.h / 2 - SIDE_H / 2,
          w: SIDE_W, h: SIDE_H, gen: 0, direct: false,
        };
      });
    }
    placeFocal();

    /* If a gen-1 side stack crashes into the generation above, push gen 0–1 down. */
    var guard2 = 0;
    while (guard2 < 3) {
      guard2++;
      var bottoms = {};
      var tops = {};
      Object.keys(pos).forEach(function (id) {
        var p = pos[id];
        bottoms[p.gen] = Math.max(bottoms[p.gen] || 0, p.y + p.h);
        tops[p.gen] = Math.min(tops[p.gen] == null ? Infinity : tops[p.gen], p.y);
      });
      var moved = false;
      for (g = graph.maxGen; g >= 1; g--) {
        if (bottoms[g] == null || tops[g - 1] == null) continue;
        var gap = tops[g - 1] - bottoms[g];
        if (gap < EDGE_GAP - 4) {
          var shift = EDGE_GAP - gap;
          Object.keys(pos).forEach(function (id) {
            if (pos[id].gen <= g - 1) pos[id].y += shift;
          });
          for (var gg = g - 1; gg >= 0; gg--) cy[gg] += shift;
          moved = true;
        }
      }
      if (!moved) break;
    }

    var edges = [];
    data.unions.forEach(function (u) {
      var partners = (u.partners || []).filter(function (id) { return pos[id]; });
      var children = (u.children || []).filter(function (c) { return pos[c.id]; });
      if (partners.length >= 2 && !children.length) {
        edges.push({ kind: "spouse", from: partners[0], to: partners[1], confidence: u.confidence, unionId: u.id });
      }
      if (!partners.length || !children.length) return;
      var parentBottoms = partners.map(function (id) { return pos[id].y + pos[id].h; });
      var childTops = children.map(function (c) { return pos[c.id].y; });
      var y1 = Math.max.apply(null, parentBottoms);
      var y2 = Math.min.apply(null, childTops);
      var channel = (y1 + y2) / 2;
      var knotX = partners.reduce(function (s, id) { return s + pos[id].x + pos[id].w / 2; }, 0) / partners.length;
      partners.forEach(function (id) {
        edges.push({
          kind: "child",
          from: id,
          to: children[0].id,
          x1: pos[id].x + pos[id].w / 2,
          y1: pos[id].y + pos[id].h,
          x2: knotX,
          y2: channel,
          channel: channel,
          confidence: u.confidence,
          unionId: u.id
        });
      });
      children.forEach(function (c) {
        edges.push({
          kind: "child",
          from: c.id,
          to: c.id,
          x1: knotX,
          y1: channel,
          x2: pos[c.id].x + pos[c.id].w / 2,
          y2: pos[c.id].y,
          channel: channel,
          confidence: c.confidence,
          unionId: u.id
        });
      });
    });

    function bottomsOfGen(g) {
      var m = 0;
      Object.keys(pos).forEach(function (id) {
        if (pos[id].gen === g) m = Math.max(m, pos[id].y + pos[id].h);
      });
      return m;
    }

    data.people.forEach(function (p) {
      if (!p.siblingOf || !pos[p.id]) return;
      var shares = false;
      data.unions.forEach(function (u) {
        var ids = (u.children || []).map(function (c) { return c.id; });
        if (ids.indexOf(p.id) === -1) return;
        p.siblingOf.forEach(function (sid) { if (ids.indexOf(sid) !== -1) shares = true; });
      });
      if (shares) return;
      p.siblingOf.forEach(function (sid) {
        if (!pos[sid]) return;
        edges.push({
          kind: "sibling",
          from: sid,
          to: p.id,
          confidence: p.confidence,
          x1: pos[sid].x + (pos[sid].x < pos[p.id].x ? pos[sid].w : 0),
          y1: pos[sid].y + pos[sid].h / 2,
          x2: pos[p.id].x + (pos[p.id].x < pos[sid].x ? pos[p.id].w : 0),
          y2: pos[p.id].y + pos[p.id].h / 2,
        });
      });
    });

    var minX = 0;
    var maxX = LABEL_W;
    var maxY = HEADER;
    Object.keys(pos).forEach(function (id) {
      var p = pos[id];
      if (p.x < minX) minX = p.x;
      if (p.x + p.w > maxX) maxX = p.x + p.w;
      if (p.y + p.h > maxY) maxY = p.y + p.h;
    });
    if (minX < 8) {
      var slide = 16 - minX;
      Object.keys(pos).forEach(function (id) { pos[id].x += slide; });
      edges.forEach(function (e) {
        if (e.x1 != null) e.x1 += slide;
        if (e.x2 != null) e.x2 += slide;
      });
      maxX += slide;
      minX = 16;
    }
    maxX += 32;
    maxY += FOOTER;

    var bands = [];
    for (g = 0; g <= graph.maxGen; g++) {
      var top = Infinity;
      var bot = 0;
      var any = false;
      Object.keys(pos).forEach(function (id) {
        if (pos[id].gen !== g) return;
        any = true;
        if (pos[id].y < top) top = pos[id].y;
        if (pos[id].y + pos[id].h > bot) bot = pos[id].y + pos[id].h;
      });
      if (!any) continue;
      bands.push({
        gen: g,
        label: GEN_LABELS[g] || ("Generation " + g),
        y: top - 16,
        h: bot - top + 32,
        cy: (top + bot) / 2,
      });
    }

    var missing = data.people.filter(function (p) {
      return p.inTree !== false && !pos[p.id];
    }).map(function (p) { return p.id; });

    return {
      positions: pos,
      edges: edges,
      bands: bands,
      bounds: { x: 0, y: 0, w: Math.max(maxX, lanesRight + 32), h: maxY },
      graph: {
        byId: graph.byId,
        parentsOf: graph.parentsOf,
        spousesOf: graph.spousesOf,
        direct: graph.direct,
        gen: graph.gen,
        maxGen: graph.maxGen,
        subject: graph.subject,
      },
      missing: missing,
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
