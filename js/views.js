/* The other six screens. All typed text is set with textContent, never as HTML. */
window.SNViews = function (SN) {
  "use strict";
  var el = SN.el, ui = SN.ui;
  var S = function () { return SN.state(); };
  var uid = function () { return Store.id(); };
  var byId = function (a, id) { return a.find(function (x) { return x.id === id; }); };
  var without = function (a, id) { return a.filter(function (x) { return x.id !== id; }); };
  var go = function () { SN.render(); };

  function card(title, kids, cls) { return el("section", { "class": "card " + (cls || "") }, [title ? el("h3", { text: title }) : null].concat(kids)); }
  function row(main, buttons) { return el("div", { "class": "row" }, [typeof main === "string" ? el("span", { "class": "grow", text: main }) : main].concat(buttons || [])); }
  function btn(text, fn, cls) { return el("button", { type: "button", text: text, "class": cls || "", onclick: fn }); }
  function btns(list) { return el("div", { "class": "btns" }, list); }
  function edit(key, value) { return function () { ui.edit = key; ui.draft = value; go(); }; }
  function pencil(label, fn) { return SN.iconButton("edit", label, fn); }
  function bin(label, fn) { return SN.iconButton("trash", label, fn); }
  function note(text) { return el("div", { "class": "pad small", text: text }); }

  // A small form: fields are [key, label, type, value, options]. Enter saves single-line forms.
  function form(fields, save, opts) {
    opts = opts || {};
    var inputs = {};
    var kids = fields.map(function (f) {
      var type = f[2] || "text", n;
      if (type === "area") n = el("textarea", { "aria-label": f[1], maxlength: "20000" });
      else if (type === "select") n = el("select", { "aria-label": f[1] }, f[4].map(function (o) { return el("option", { value: o[0], text: o[1] }); }));
      else n = el("input", { type: type, "aria-label": f[1], maxlength: "500" });
      if (opts.inline) n.setAttribute("placeholder", f[1]);
      n.value = f[3] || "";
      if (f[0] === opts.required) n.required = true;
      inputs[f[0]] = n;
      return opts.inline ? n : el("label", {}, [el("span", { text: f[1] }), n]);
    });
    var actions = [el("button", { type: "submit", text: opts.submit || "Save" })];
    if (opts.cancel) actions.push(btn("Cancel", function () { ui.edit = null; go(); }));
    kids.push(opts.inline ? actions[0] : btns(actions));
    return el("form", { "class": opts.inline ? "" : "stack", onsubmit: function (e) {
      e.preventDefault();
      var v = {};
      Object.keys(inputs).forEach(function (k) { v[k] = inputs[k].value.trim(); });
      if (opts.required && !v[opts.required]) return;
      ui.edit = null;
      save(v);
    } }, kids);
  }
  function quickAdd(placeholder, save, key) {
    return form([["v", placeholder]], function (v) {
      save(v.v);
      var again = document.querySelector('[data-add="' + key + '"] input'); if (again) again.focus();
    }, { inline: true, required: "v", submit: "Add" });
  }
  function adder(key, placeholder, save) { var f = quickAdd(placeholder, save, key); f.setAttribute("data-add", key); return f; }

  function fold(key, summary, kids) {
    var d = el("details", {}, [el("summary", {}, summary)].concat(kids));
    if (ui.open[key]) d.open = true;
    d.addEventListener("toggle", function () { ui.open[key] = d.open; });
    return d;
  }

  /* ---------- Quotes ---------- */
  function allQuotes() {
    var gone = S().quotes.removed;
    return DATA.QUOTES.concat(S().quotes.custom).filter(function (q) { return gone.indexOf(q.id) < 0; });
  }
  // One per day of use. Nothing repeats until everything has been shown.
  function todaysQuote() {
    var q = S().quotes, all = allQuotes(), t = SN.today();
    var cur = byId(all, q.current);
    if (cur && q.day === t) return cur;
    var pool = all.filter(function (x) { return q.seen.indexOf(x.id) < 0; });
    if (!pool.length) { q.seen = []; pool = all.filter(function (x) { return x.id !== q.current; }); }
    if (!pool.length) pool = all;
    if (!pool.length) return null;
    cur = pool[Math.floor(Math.random() * pool.length)];
    q.current = cur.id; q.day = t; q.seen.push(cur.id);
    SN.save();
    return cur;
  }
  function removeQuote(id) {
    SN.change(function () {
      S().quotes.removed.push(id);
      S().quotes.custom = without(S().quotes.custom, id);
    }, "Quote deleted");
  }
  function quoteRow(q) {
    return row(el("blockquote", { "class": "grow" }, [el("div", { text: q.t }), el("span", { "class": "small", text: q.a + (q.w ? ", " + q.w : "") })]),
      [bin("Delete this quote", function () { removeQuote(q.id); })]);
  }
  SN.quoteCard = function () {
    var q = todaysQuote();
    return q ? card("Quote", [quoteRow(q)], "wide quote") : null;
  };

  /* ---------- Crew ---------- */
  var colorOf = function (k) { return DATA.COLORS.find(function (c) { return c.key === k; }); };
  function howTo(c) {
    return [["What you see", c.see], ["Strengths", c.strengths], ["Watch for", c.watch], ["Talking with them", c.talk], ["Assigning", c.assign],
      ["Training", c.train], ["Correcting", c.correct], ["Praising", c.praise], ["Motivated by", c.motivators], ["Dislikes", c.hates]]
      .map(function (p) { return el("div", { "class": "pad" }, [el("b", { text: p[0] + ": " }), el("span", { text: p[1] })]); });
  }
  function colorPicker(p, field, label) {
    return el("div", { "class": "btns" }, [el("span", { "class": "small grow", text: label })].concat(DATA.COLORS.map(function (c) {
      var on = p[field] === c.key;
      var b = btn(c.name, function () {
        SN.change(function () { var x = byId(S().people, p.id); x[field] = on ? "" : c.key; if (x.primary === x.secondary && field === "secondary") x.secondary = ""; });
      }, on ? "on" : "");
      b.setAttribute("aria-pressed", on ? "true" : "false");
      b.setAttribute("aria-label", label + " " + c.name);
      return b;
    })));
  }
  function textBlock(p, field, label, multi) {
    var key = field + ":" + p.id;
    if (ui.edit === key) {
      return form([["v", label, multi ? "area" : "text", p[field]]], function (v) {
        SN.change(function () { byId(S().people, p.id)[field] = v.v; });
      }, { cancel: true });
    }
    return row(el("span", { "class": "grow" }, [el("b", { text: label }), el("span", { "class": "small pre", text: p[field] || "Nothing yet" })]),
      [pencil("Edit " + label + " for " + p.name, edit(key))]);
  }
  function removePerson(p, dropGoals) {
    ui.panel = null;
    SN.change(function () {
      S().people = without(S().people, p.id);
      S().goals = dropGoals ? S().goals.filter(function (g) { return g.who !== p.id; })
        : S().goals.map(function (g) { if (g.who === p.id) { g.who = "former"; g.whoName = p.name; } return g; });
    }, "Removed " + p.name);
  }
  function person(p) {
    var a = colorOf(p.primary), b = colorOf(p.secondary);
    var head = [a ? el("span", { "class": "dot" }) : null, b ? el("span", { "class": "dot" }) : null, el("span", { text: p.name })];
    if (a) head[0].style.background = a.hex;
    if (b) head[1].style.background = b.hex;
    var kids = [];
    if (ui.edit === "name:" + p.id) {
      kids.push(form([["v", "Name", "text", p.name]], function (v) { SN.change(function () { byId(S().people, p.id).name = v.v; }); }, { cancel: true, required: "v" }));
    }
    kids.push(textBlock(p, "strengths", "Strengths", true), textBlock(p, "working", "Working on…"),
      note("Ask yourself: is this about drive, ability or humility?"));
    var goals = S().goals.filter(function (g) { return g.who === p.id && !g.done; });
    goals.forEach(function (g) {
      kids.push(row(el("a", { "class": "grow", href: "#goals", onclick: function () { ui.filter = "crew"; ui.open["g" + g.id] = true; } , text: "Goal: " + g.title + (g.deadline ? " · by " + SN.nice(g.deadline) : "") })));
    });
    kids.push(btns([btn("Add a goal", function () { ui.filter = "crew"; ui.newGoal = p.id; location.hash = "goals"; })]));
    kids.push(colorPicker(p, "primary", "Main color"), colorPicker(p, "secondary", "Second color"));
    if (a) {
      var blend = b ? DATA.BLENDS[[a.key, b.key].sort().join("")] : "";
      if (blend) kids.push(el("div", { "class": "pad", text: a.name + " + " + b.name + ": " + blend }));
      kids.push(fold("how" + p.id, [el("span", { text: "How to work with " + a.name })], howTo(a)));
      if (b) kids.push(fold("how2" + p.id, [el("span", { text: "Second color: " + b.name })], howTo(b)));
      kids.push(note("This color model has weak scientific support. Use it as a guess about delivery, never for evaluation or assignments."));
    }
    if (ui.panel === "rm:" + p.id) {
      kids.push(el("div", { "class": "pad", text: p.name + " has goals. What should happen to them?" }),
        btns([btn("Keep goals", function () { removePerson(p, false); }), btn("Delete goals too", function () { removePerson(p, true); }),
          btn("Cancel", function () { ui.panel = null; go(); })]));
    } else {
      kids.push(btns([btn("Rename", edit("name:" + p.id)), btn(p.crew ? "Move to Others" : "Move to My crew", function () {
        SN.change(function () { byId(S().people, p.id).crew = !p.crew; });
      }), btn("Remove", function () {
        if (S().goals.some(function (g) { return g.who === p.id; })) { ui.panel = "rm:" + p.id; go(); } else removePerson(p, false);
      })]));
    }
    return fold("p" + p.id, head, kids);
  }
  SN.views.crew = function () {
    var q = (ui.crewSearch || "").toLowerCase();
    var search = el("input", { type: "text", placeholder: "Search names", "aria-label": "Search names", id: "crewSearch" });
    search.value = ui.crewSearch || "";
    var lists = el("div", { "class": "wide" });
    function fill() {
      lists.textContent = "";
      [["My crew", true], ["Others", false]].forEach(function (g) {
        var ps = S().people.filter(function (p) { return p.crew === g[1] && p.name.toLowerCase().indexOf(q) >= 0; })
          .sort(function (a, b) { return a.name.localeCompare(b.name); });
        lists.appendChild(card(g[0], ps.length ? ps.map(person) : [note(q ? "No match" : "No one yet")]));
      });
    }
    search.addEventListener("input", function () { ui.crewSearch = search.value; q = search.value.toLowerCase(); fill(); });
    fill();
    function addPerson(crew) {
      return function (name) {
        SN.change(function () {
          var p = { id: uid(), name: name, crew: crew, primary: "", secondary: "", strengths: "", working: "" };
          S().people.push(p); ui.open["p" + p.id] = true;
        });
      };
    }
    return ["Crew",
      card("Add to My crew", [adder("crew", "Name, then Return", addPerson(true))]),
      card("Add to Others", [adder("others", "Name, then Return", addPerson(false))]),
      card("", [el("div", { "class": "pad" }, [search])], "wide"), lists,
      el("div", { "class": "wide small" }, [el("a", { href: "https://supersonicandchill.github.io/discipline-tracker/", target: "_blank", rel: "noopener", text: "Discipline tracker" })])];
  };

  /* ---------- Goals ---------- */
  function goalFields(g) {
    var who = [["me", "Me"]].concat(S().people.map(function (p) { return [p.id, p.name]; }));
    if (g.who === "former") who.push(["former", g.whoName || "Former member"]);
    return [["title", "Goal", "text", g.title], ["who", "Whose goal", "select", g.who || "me", who],
      ["specific", "Specific: what exactly?", "area", g.specific], ["measure", "Measure: how will you know?", "area", g.measure],
      ["achievable", "Achievable: why can it be done?", "area", g.achievable], ["relevant", "Relevant: why does it matter?", "area", g.relevant],
      ["deadline", "Time: by what date?", "date", g.deadline], ["firstAction", "First action step", "text", g.firstAction]];
  }
  function whoName(g) {
    if (g.who === "me") return "Me";
    var p = byId(S().people, g.who);
    return p ? p.name : g.whoName || "Former member";
  }
  function goal(g) {
    var live = function () { return byId(S().goals, g.id); };
    var kids = [];
    if (ui.edit === "goal:" + g.id) {
      kids.push(form(goalFields(g), function (v) { SN.change(function () { Object.assign(live(), v); }); }, { cancel: true, required: "title" }));
    } else {
      [["Specific", g.specific], ["Measure", g.measure], ["Achievable", g.achievable], ["Relevant", g.relevant],
        ["By", g.deadline ? SN.nice(g.deadline) + ", " + g.deadline.slice(0, 4) : ""], ["First action", g.firstAction]].forEach(function (p) {
        if (p[1]) kids.push(el("div", { "class": "pad pre" }, [el("b", { text: p[0] + ": " }), el("span", { text: p[1] })]));
      });
      g.milestones.forEach(function (m) {
        var box = el("input", { type: "checkbox", onchange: function () { SN.change(function () { byId(live().milestones, m.id).done = box.checked; }); } });
        box.checked = !!m.done;
        kids.push(el("div", { "class": "row" + (m.done ? " done" : "") }, [el("label", {}, [box, el("span", { "class": "text", text: m.text })]),
          bin("Delete milestone " + m.text, function () { SN.change(function () { live().milestones = without(live().milestones, m.id); }, "Milestone deleted"); })]));
      });
      kids.push(adder("m" + g.id, "Add a milestone", function (t) { SN.change(function () { live().milestones.push({ id: uid(), text: t, done: false }); }); }));
      g.checkins.slice().reverse().forEach(function (c) {
        kids.push(el("div", { "class": "pad pre" }, [el("b", { text: "Check-in " + SN.nice(c.at) }),
          el("span", { "class": "small", text: [c.done && "Done: " + c.done, c.obstacles && "In the way: " + c.obstacles, c.next && "Next: " + c.next].filter(Boolean).join("\n") })]));
      });
      if (ui.edit === "check:" + g.id) {
        kids.push(form([["done", "What got done?", "area"], ["obstacles", "What is in the way?", "area"], ["next", "Next step", "text"]], function (v) {
          v.at = SN.today(); SN.change(function () { live().checkins.push(v); });
        }, { cancel: true, submit: "Save check-in" }));
      }
      kids.push(btns([btn("Check in", edit("check:" + g.id)), btn("Edit", edit("goal:" + g.id)),
        btn(g.done ? "Reopen" : "Mark complete", function () { SN.change(function () { live().done = !g.done; }, g.done ? "Reopened" : "Completed " + g.title); }),
        btn("Delete", function () { SN.change(function () { S().goals = without(S().goals, g.id); }, "Deleted " + g.title); })]));
    }
    return fold("g" + g.id, [el("span", { text: g.title + " · " + whoName(g) })], kids);
  }
  SN.views.goals = function () {
    var f = ui.filter || "mine";
    var shown = S().goals.filter(function (g) { return f === "done" ? g.done : !g.done && (f === "mine" ? g.who === "me" : g.who !== "me"); });
    var bar = btns([["mine", "Mine"], ["crew", "Crew"], ["done", "Completed"]].map(function (x) {
      return btn(x[1], function () { ui.filter = x[0]; ui.newGoal = null; ui.edit = null; go(); }, f === x[0] ? "on" : "");
    }));
    bar.classList.add("wide");
    var adding = ui.newGoal
      ? card("New goal", [form(goalFields({ who: ui.newGoal }), function (v) {
          ui.newGoal = null; ui.filter = v.who === "me" ? "mine" : "crew";
          SN.change(function () { var g = Object.assign({ id: uid(), done: false, milestones: [], checkins: [] }, v); S().goals.push(g); ui.open["g" + g.id] = true; });
        }, { required: "title" }), btns([btn("Cancel", function () { ui.newGoal = null; go(); })])], "wide")
      : btns([btn("Add a goal", function () { ui.newGoal = f === "crew" && S().people[0] ? S().people[0].id : "me"; go(); })]);
    adding.classList.add("wide");
    return ["Goals", bar, adding, card("", shown.length ? shown.map(goal) : [note("No goals here yet.")], "wide")];
  };

  /* ---------- Drills ---------- */
  function library() {
    var st = S();
    return DATA.DRILLS.map(function (d) { var e = st.edits[d.id]; return e ? { id: d.id, name: e.name, cat: d.cat, text: e.text, edited: true } : d; })
      .concat(st.custom.map(function (d) { return Object.assign({ own: true }, d); }));
  }
  function putOnList(id, date) {
    var e = S().mine.find(function (m) { return m.drill === id; });
    if (e) { if (date) e.date = date; } else S().mine.push({ id: uid(), drill: id, date: date || "" });
  }
  function ran(entry, d) {
    SN.change(function () {
      S().lastRun[d.id] = SN.today();
      S().mine = without(S().mine, entry.id);
      S().items.push({ id: uid(), text: "Fill out training form: " + d.name, type: "once", done: null, created: SN.today() });
    }, "Logged " + d.name + ". Training form added to Today.");
  }
  function drillBody(d) {
    var last = S().lastRun[d.id];
    if (ui.edit === "drill:" + d.id) {
      return [form([["name", "Drill name", "text", d.name], ["text", "Details", "area", d.text]], function (v) {
        SN.change(function () {
          if (d.own) Object.assign(byId(S().custom, d.id), v); else S().edits[d.id] = v;
        });
      }, { cancel: true, required: "name" })];
    }
    return [el("div", { "class": "pad small", text: last ? "Last run " + SN.nice(last) + ", " + last.slice(0, 4) : "Not run yet" }),
      d.text ? el("div", { "class": "pad pre", text: d.text }) : null,
      btns([btn("Edit drill", edit("drill:" + d.id)),
        d.edited ? btn("Restore original", function () { SN.change(function () { delete S().edits[d.id]; }, "Original restored"); }) : null,
        d.own ? btn("Delete drill", function () {
          SN.change(function () { S().custom = without(S().custom, d.id); S().mine = S().mine.filter(function (m) { return m.drill !== d.id; }); }, "Deleted " + d.name);
        }) : null].filter(Boolean))];
  }
  function mineEntry(m, d) {
    var box = el("input", { type: "checkbox", "aria-label": "Ran " + d.name, onchange: function () { ran(m, d); } });
    var date = el("input", { type: "date", "aria-label": "Date for " + d.name });
    date.value = m.date;
    date.addEventListener("change", function () { SN.change(function () { byId(S().mine, m.id).date = date.value; }); });
    return el("div", {}, [row(el("label", {}, [box, el("span", {}, [el("span", { text: d.name }),
      el("span", { "class": "small", text: m.date ? SN.nice(m.date) : "No date" })])]),
      [bin("Take " + d.name + " off my list", function () { SN.change(function () { S().mine = without(S().mine, m.id); }, "Removed from list"); })]),
      fold("m" + m.id, [el("span", { "class": "small", text: "Date and details" })], [el("div", { "class": "pad" }, [date])].concat(drillBody(d)))]);
  }
  SN.views.drills = function () {
    var lib = library();
    var mine = S().mine.slice().sort(function (a, b) { return (a.date || "9999").localeCompare(b.date || "9999"); })
      .map(function (m) { var d = byId(lib, m.drill); return d ? mineEntry(m, d) : null; }).filter(Boolean);
    var add = adder("drill", "Add a drill or idea", function (name) {
      SN.change(function () { var d = { id: uid(), name: name, cat: "My drills", text: "" }; S().custom.push(d); putOnList(d.id); });
    });
    var search = el("input", { type: "text", placeholder: "Search the library", "aria-label": "Search the library" });
    search.value = ui.drillSearch || "";
    var box = el("div", {});
    function fill() {
      var q = (ui.drillSearch || "").toLowerCase();
      box.textContent = "";
      var cats = [];
      lib.forEach(function (d) { if (cats.indexOf(d.cat) < 0) cats.push(d.cat); });
      cats.forEach(function (c) {
        var ds = lib.filter(function (d) { return d.cat === c && (!q || (d.name + " " + d.text).toLowerCase().indexOf(q) >= 0); });
        if (!ds.length) return;
        var key = "c" + c, wrap = el("div", {});
        // Drill details are built only when a category is opened, which keeps the page quick.
        function fillCat() {
          if (wrap.firstChild || !(q || ui.open[key])) return;
          ds.forEach(function (d) {
            var body = el("div", {});
            var f = fold("d" + d.id, [el("span", { text: d.name })], [btns([btn("Add to my list", function () {
              SN.change(function () { putOnList(d.id); }, "Added " + d.name);
            })]), body]);
            var fillBody = function () { if (!body.firstChild && ui.open["d" + d.id]) drillBody(d).forEach(function (n) { if (n) body.appendChild(n); }); };
            f.addEventListener("toggle", fillBody); fillBody();
            wrap.appendChild(f);
          });
        }
        var group = fold(key, [el("span", { text: c + " (" + ds.length + ")" })], [wrap]);
        if (q) group.open = true;
        group.addEventListener("toggle", fillCat); fillCat();
        box.appendChild(group);
      });
      if (!box.firstChild) box.appendChild(note("No drill matches."));
    }
    search.addEventListener("input", function () { ui.drillSearch = search.value; fill(); });
    fill();
    return ["Drills", card("My list", [add].concat(mine.length ? mine : [note("Add a drill above or from the library. Check it off when you run it.")])),
      card("Library (" + lib.length + ")", [el("div", { "class": "pad" }, [search]), box])];
  };

  /* ---------- Notes ---------- */
  function noteList(list, key, getList, setList) {
    return list.map(function (n) {
      if (ui.edit === key + n.id) {
        return form([["v", "Note", "area", n.text]], function (v) { SN.change(function () { byId(getList(), n.id).text = v.v; }); }, { cancel: true, required: "v" });
      }
      return row(el("span", { "class": "grow" }, [el("span", { "class": "pre", text: n.text }), el("span", { "class": "small", text: SN.nice(n.date) + ", " + n.date.slice(0, 4) })]),
        [pencil("Edit note", edit(key + n.id)), bin("Delete note", function () { SN.change(function () { setList(without(getList(), n.id)); }, "Note deleted"); })]);
    });
  }
  SN.views.notes = function () {
    var search = el("input", { type: "text", placeholder: "Search notes", "aria-label": "Search notes" });
    search.value = ui.noteSearch || "";
    var box = el("div", {});
    function fill() {
      var q = (ui.noteSearch || "").toLowerCase();
      box.textContent = "";
      var ns = S().notes.filter(function (n) { return n.text.toLowerCase().indexOf(q) >= 0; }).reverse();
      noteList(ns, "note:", function () { return S().notes; }, function (l) { S().notes = l; }).forEach(function (n) { box.appendChild(n); });
      if (!ns.length) box.appendChild(note(q ? "No match." : "Nothing written yet."));
    }
    search.addEventListener("input", function () { ui.noteSearch = search.value; fill(); });
    fill();
    var quotes = el("div", {});
    var fq = function () { if (!quotes.firstChild && ui.open.allq) allQuotes().forEach(function (x) { quotes.appendChild(quoteRow(x)); }); };
    var all = fold("allq", [el("span", { text: "All quotes (" + allQuotes().length + ")" })], [quotes]);
    all.addEventListener("toggle", fq); fq();
    return ["Notes",
      card("Notes", [adder("note", "Type a note, press Return", function (t) { SN.change(function () { S().notes.push({ id: uid(), text: t, date: SN.today() }); }); }),
        el("div", { "class": "pad" }, [search]), box]),
      card("Quotes", [form([["t", "Quote", "area"], ["a", "Who said it"], ["w", "Book or source"]], function (v) {
        SN.change(function () { S().quotes.custom.push({ id: uid(), t: v.t, a: v.a, w: v.w }); });
        SN.toast("Quote added", null);
      }, { required: "t", submit: "Add quote" }), all])];
  };

  SN.passCard = function () {
    var rows = noteList(S().pass.slice().reverse(), "pass:", function () { return S().pass; }, function (l) { S().pass = l; });
    return card("Pass Along", [adder("pass", "Add a pass along, press Return", function (t) {
      SN.change(function () { S().pass.push({ id: uid(), text: t, date: SN.today() }); });
    })].concat(rows), "wide");
  };

  /* ---------- Topics ---------- */
  function refsFor(name) {
    var t = DATA.TOPICS.find(function (x) { return x.name === name; });
    var gone = S().refs.removed;
    return (t ? t.refs : []).concat(S().refs.added.filter(function (r) { return r.topic === name; })).filter(function (r) { return gone.indexOf(r.id) < 0; });
  }
  function topicNames() {
    var n = DATA.TOPICS.map(function (t) { return t.name; });
    S().refs.added.forEach(function (r) { if (n.indexOf(r.topic) < 0) n.push(r.topic); });
    return n;
  }
  var noteKey = function (r) { return r.url || r.b; };
  function sentence(r) {
    var many = / and /.test(r.a);
    var essay = r.b === "The Servant as Leader";
    return [r.a + (many ? " discuss" : " discusses") + " this topic in the " + (essay ? "essay " : "book "), el("i", { text: r.b }), (r.c ? " and " + r.c : "") + "."];
  }
  function notesFor(key, prefix) {
    var list = S().booknotes[key] || [];
    var get = function () { return S().booknotes[key] || []; };
    var set = function (l) { if (l.length) S().booknotes[key] = l; else delete S().booknotes[key]; };
    return fold(prefix + key, [el("span", { "class": "small", text: "My notes (" + list.length + ")" })],
      noteList(list, "bn:" + prefix, get, set).concat([adder(prefix + key, "What I learned, press Return", function (t) {
        SN.change(function () { var l = get(); l.push({ id: uid(), text: t, date: SN.today() }); set(l); });
      })]));
  }
  function refRow(r, topic) {
    var text = el("span", { "class": "grow" }, r.url
      ? [el("a", { href: r.url, target: "_blank", rel: "noopener noreferrer", text: r.t })]
      : sentence(r).map(function (x) { return typeof x === "string" ? document.createTextNode(x) : x; }));
    return el("div", {}, [row(text, [bin("Remove this reference", function () {
      SN.change(function () {
        S().refs.removed.push(r.id);
        S().refs.added = without(S().refs.added, r.id);
      }, "Reference removed. Your notes are kept.");
    })]), el("div", {}, [notesFor(noteKey(r), topic)])]);
  }
  function addRef(topic) {
    return [form([["a", "Author"], ["b", "Book title"], ["c", "Chapter (optional)"], ["url", "Or an article link", "url"], ["t", "Article title"]], function (v) {
      var r = { id: uid(), topic: topic || v.topic };
      if (v.url) {
        if (!/^https?:\/\//i.test(v.url)) { window.alert("The link has to start with https://"); return; }
        r.url = v.url; r.t = v.t || v.url;
      } else if (v.a && v.b) {
        r.a = v.a; r.b = v.b; r.c = v.c ? "the chapter titled “" + v.c + "”" : "";
      } else { window.alert("Enter an author and book, or an article link."); return; }
      ui.open["t" + r.topic] = true;
      SN.change(function () { S().refs.added.push(r); });
    }, { submit: "Add" })];
  }
  SN.views.topics = function () {
    var by = ui.by || "topic";
    var bar = btns([["topic", "By topic"], ["book", "By book"]].map(function (x) { return btn(x[1], function () { ui.by = x[0]; go(); }, by === x[0] ? "on" : ""); }));
    bar.classList.add("wide");
    var warn = el("div", { "class": "wide small", text: "References may be inaccurate. They came from web searches, not the books. Check before quoting or teaching from one. Article links have not all been opened." });
    if (by === "book") {
      var keys = Object.keys(S().booknotes);
      var all = [];
      topicNames().forEach(function (n) { all = all.concat(refsFor(n)); });
      return ["Topics", bar, card("Books and articles with my notes", keys.length ? keys.map(function (k) {
        var r = all.find(function (x) { return noteKey(x) === k; });
        return el("div", {}, [el("div", { "class": "pad" }, [el("b", { text: r && r.url ? r.t : k })]), notesFor(k, "book:")]);
      }) : [note("No book notes yet. Open a topic and add what you learned.")], "wide")];
    }
    var list = topicNames().map(function (n) {
      var wrap = el("div", {});
      var f = fold("t" + n, [el("span", { text: n })], [wrap]);
      var fill = function () {
        if (wrap.firstChild || !ui.open["t" + n]) return;
        refsFor(n).forEach(function (r) { wrap.appendChild(refRow(r, n)); });
        wrap.appendChild(fold("add" + n, [el("span", { text: "Add a book or article" })], addRef(n)));
      };
      f.addEventListener("toggle", fill); fill();
      return f;
    });
    return ["Topics", bar, warn, card("Topics", list, "wide"),
      card("", [fold("newtopic", [el("span", { text: "New topic" })], [form([["topic", "Topic name"], ["a", "Author"], ["b", "Book title"]], function (v) {
        if (!v.topic || !v.a || !v.b) { window.alert("A new topic needs a name, an author and a book."); return; }
        ui.open["t" + v.topic] = true; ui.open.newtopic = false;
        SN.change(function () { S().refs.added.push({ id: uid(), topic: v.topic, a: v.a, b: v.b, c: "" }); });
      }, { submit: "Add topic" })])], "wide")];
  };

  /* ---------- Expectations ---------- */
  function move(i, by) {
    SN.change(function () { var a = S().doc.sections, x = a.splice(i, 1)[0]; a.splice(i + by, 0, x); });
  }
  function useDoc(d) {
    if (S().doc.sections.length && !window.confirm("Replace the document here with the one in this file?")) return;
    SN.change(function () {
      S().doc = { title: d.title, status: "draft", sections: d.sections.map(function (s) { return { id: uid(), heading: s.heading, body: s.body }; }) };
    }, "Document loaded");
  }
  function loadDoc(file) {
    var bad = function () { window.alert("That file could not be read. Nothing was changed."); };
    if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") {
      window.readPdf(file).then(function (d) {
        if (!d || !d.sections.length) { window.alert("No text was found in that PDF. A scanned picture cannot be read. Nothing was changed."); return; }
        useDoc(d);
      }, bad);
      return;
    }
    file.text().then(function (text) {
      var d = null;
      try { d = JSON.parse(text); } catch (e) { /* reported below */ }
      var ok = d && d.app === "station-notebook-expectations" && typeof d.title === "string" && Array.isArray(d.sections) &&
        d.sections.every(function (s) { return s && typeof s.heading === "string" && typeof s.body === "string"; });
      if (ok) useDoc(d); else bad();
    });
  }
  // Same layout as the original: letter size, 1 inch margins, Times body, Helvetica headings.
  function exportPdf() {
    var doc = S().doc, draft = doc.status === "draft";
    var pdf = new window.jspdf.jsPDF({ unit: "pt", format: "letter" });
    var navy = [43, 58, 82], teal = [61, 122, 111], amber = [212, 134, 11], ink = [26, 26, 46];
    function font(face, style, size, color) { pdf.setFont(face, style); pdf.setFontSize(size); pdf.setTextColor(color[0], color[1], color[2]); }
    var y = 77;
    function page() { pdf.addPage(); y = 77; }
    function room(n) { if (y + n > 712) page(); }
    font("times", "bold", 24, navy);
    pdf.splitTextToSize(doc.title, 468).forEach(function (l) { pdf.text(l, 72, y, { baseline: "top" }); y += 28; });
    if (draft) { font("helvetica", "bold", 10, amber); pdf.text("DRAFT – NOT FINALIZED", 72, y + 2, { baseline: "top" }); y += 14; }
    y += 6; pdf.setDrawColor(navy[0], navy[1], navy[2]); pdf.setLineWidth(1); pdf.line(72, y, 540, y);
    y = y + 18;
    doc.sections.forEach(function (s, i) {
      font("times", "normal", 12, ink);
      var lines = [];
      s.body.split(/\n/).forEach(function (p) { lines = lines.concat(pdf.splitTextToSize(p, 468)); });
      font("helvetica", "bold", 12.5, teal);
      var num = (i + 1) + ".  ", indent = pdf.getTextWidth(num);
      var head = pdf.splitTextToSize(s.heading, 468 - indent);
      // Keep a section together when it fits on one page.
      var need = head.length * 16 + 3 + lines.length * 17;
      room(need <= 635 ? need : head.length * 16 + 3 + 34);
      font("helvetica", "bold", 12.5, teal); pdf.text(num, 72, y, { baseline: "top" });
      font("helvetica", "bold", 12.5, navy);
      head.forEach(function (l) { pdf.text(l, 72 + indent, y, { baseline: "top" }); y += 16; });
      y += 3;
      font("times", "normal", 12, ink);
      lines.forEach(function (l) {
        if (y + 14 > 712) { page(); font("times", "normal", 12, ink); }
        pdf.text(l, 72, y, { baseline: "top" }); y += 17;
      });
      y += 15;
    });
    var n = pdf.getNumberOfPages();
    for (var p = 1; p <= n; p++) {
      pdf.setPage(p);
      pdf.setDrawColor(teal[0], teal[1], teal[2]); pdf.setLineWidth(0.8);
      pdf.line(72, 50.4, 540, 50.4); pdf.line(72, 741.6, 540, 741.6);
      if (draft) { font("helvetica", "bold", 8.5, amber); pdf.text("DRAFT – NOT FINALIZED", 72, 38, { baseline: "top" }); }
      font("helvetica", "normal", 8.5, navy);
      pdf.text(doc.title, 540, 38, { align: "right", baseline: "top" });
      if (draft) pdf.text("Draft – wording subject to change", 72, 749, { baseline: "top" });
      pdf.text("Page " + p, 540, 749, { align: "right", baseline: "top" });
    }
    pdf.save(doc.title.replace(/[^\w ]+/g, "").trim().replace(/ +/g, "_") + (draft ? "_DRAFT" : "") + ".pdf");
  }
  SN.views.doc = function () {
    var doc = S().doc;
    var file = el("input", { type: "file", accept: ".pdf,application/pdf,.json,application/json", id: "docFile", hidden: "" });
    file.addEventListener("change", function () { if (file.files[0]) loadDoc(file.files[0]); file.value = ""; });
    var bar = btns([["draft", "Draft"], ["final", "Final"]].map(function (x) {
      return btn(x[1], function () { SN.change(function () { S().doc.status = x[0]; }); }, doc.status === x[0] ? "on" : "");
    }).concat([doc.sections.length ? btn("Export PDF", exportPdf) : null, btn("Upload PDF", function () { file.click(); }), file].filter(Boolean)));
    bar.classList.add("wide");
    var secs = doc.sections.map(function (s, i) {
      var live = function () { return byId(S().doc.sections, s.id); };
      if (ui.edit === "sec:" + s.id) {
        return card("", [form([["heading", "Heading", "text", s.heading], ["body", "Text", "area", s.body]], function (v) {
          SN.change(function () { Object.assign(live(), v); });
        }, { cancel: true, required: "heading" })], "wide");
      }
      var up = btn("Move up", function () { move(i, -1); }), down = btn("Move down", function () { move(i, 1); });
      up.disabled = i === 0; down.disabled = i === doc.sections.length - 1;
      return card((i + 1) + ". " + s.heading, [el("div", { "class": "pad pre", text: s.body }),
        btns([btn("Edit", edit("sec:" + s.id)), up, down,
          btn("Delete", function () { SN.change(function () { S().doc.sections = without(S().doc.sections, s.id); }, "Deleted " + s.heading); })])], "wide");
    });
    if (!secs.length) secs = [card("", [note("Upload your expectations PDF, then check the text against it. Or add the first section below.")], "wide")];
    return [doc.title, bar].concat(secs, [card("Add a section", [adder("sec", "Section heading, press Return", function (h) {
      SN.change(function () { var s = { id: uid(), heading: h, body: "" }; S().doc.sections.push(s); ui.edit = "sec:" + s.id; });
    })], "wide")]);
  };
};
