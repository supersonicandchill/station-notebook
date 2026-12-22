/* Data layer. Everything the app remembers lives in one versioned record. */
(function (root) {
  "use strict";
  var KEY = "stationNotebook.v1";
  var FIRST = ["Check checks", "Tasks", "Tools", "Timesheets", "Right Stuff",
               "Quick Drill", "RPD", "Rostering", "Staffing update"];

  // Local calendar date. toISOString() would be UTC and roll the day over at 7 PM in Ohio.
  function dayKey(d) {
    d = d || new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function id() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  function fresh(today) {
    return {
      app: "station-notebook", version: 1, focus: "", lastOpen: today,
      lastChange: null, lastBackup: null, missed: [],
      items: FIRST.map(function (t) { return { id: id(), text: t, type: "daily", done: null, created: today }; })
    };
  }

  var BLANK = { pass: [], people: [], goals: [], mine: [], custom: [], edits: {}, lastRun: {}, notes: [], booknotes: {},
    quotes: { custom: [], removed: [], seen: [], current: null, day: null },
    refs: { added: [], removed: [] }, doc: { title: "My Expectations as a Company Officer", status: "draft", sections: [] } };

  function kind(v) { return Array.isArray(v) ? "array" : v === null ? "null" : typeof v; }
  function fill(s) {
    Object.keys(BLANK).forEach(function (k) { if (s[k] === undefined) s[k] = JSON.parse(JSON.stringify(BLANK[k])); });
    return s;
  }
  function has(o, keys) { return !!o && typeof o === "object" && keys.every(function (k) { return typeof o[k] === "string"; }); }
  function list(a, keys) { return Array.isArray(a) && a.every(function (o) { return has(o, keys); }); }
  function extras(s) {
    var shaped = Object.keys(BLANK).every(function (k) { return s[k] === undefined || kind(s[k]) === kind(BLANK[k]); });
    if (!shaped) return false;
    var c = fill(JSON.parse(JSON.stringify(s)));
    return list(c.pass, ["id", "text", "date"]) && list(c.people, ["id", "name", "primary", "secondary", "strengths", "working"]) &&
      list(c.goals, ["id", "who", "title", "specific", "measure", "achievable", "relevant", "deadline", "firstAction"]) &&
      c.goals.every(function (g) { return list(g.milestones, ["id", "text"]) && list(g.checkins, ["at"]); }) &&
      list(c.mine, ["id", "drill", "date"]) && list(c.custom, ["id", "name", "cat", "text"]) && list(c.notes, ["id", "text", "date"]) &&
      Object.keys(c.booknotes).every(function (k) { return list(c.booknotes[k], ["id", "text", "date"]); }) &&
      list(c.quotes.custom, ["id", "t", "a", "w"]) && Array.isArray(c.quotes.removed) && Array.isArray(c.quotes.seen) &&
      Array.isArray(c.refs.added) && c.refs.added.every(function (r) { return has(r, ["id", "topic"]) && (!r.url || /^https?:\/\//i.test(r.url)); }) &&
      Array.isArray(c.refs.removed) && list(c.doc.sections, ["id", "heading", "body"]);
  }

  // Anything loaded from disk or a backup file has to pass this before it is used.
  function valid(s) {
    var str = function (v) { return typeof v === "string"; };
    return !!s && s.app === "station-notebook" && s.version === 1 && str(s.focus) && str(s.lastOpen) &&
      Array.isArray(s.items) && Array.isArray(s.missed) &&
      s.items.every(function (i) { return i && str(i.id) && str(i.text) && str(i.created) && (i.type === "daily" || i.type === "monthly" || i.type === "once"); }) &&
      s.missed.every(function (m) { return m && str(m.id) && str(m.text) && Array.isArray(m.dates); }) && extras(s);
  }

  function isDone(item, today) {
    if (!item.done) return false;
    if (item.type === "once") return false;
    return item.type === "daily" ? item.done === today : item.done.slice(0, 7) === today.slice(0, 7);
  }

  // Runs when the date has moved forward. Flags what was left unchecked on the last day used.
  function rollover(s, today) {
    if (today <= s.lastOpen) return false;           // same day, or the clock went backwards
    var last = s.lastOpen;
    var worked = s.items.some(function (i) { return i.type === "daily" && i.done === last; });
    var newMonth = last.slice(0, 7) !== today.slice(0, 7);
    s.items.forEach(function (i) {
      var miss = null;
      if (i.type === "daily" && worked && i.done !== last) miss = last;
      if (i.type === "monthly" && newMonth && !isDone(i, last)) miss = last.slice(0, 7);
      if (!miss) return;
      var m = s.missed.find(function (x) { return x.id === i.id; });
      if (!m) { s.missed.push({ id: i.id, text: i.text, dates: [miss] }); }
      else if (m.dates.indexOf(miss) < 0) { m.dates.push(miss); }
    });
    s.lastOpen = today;
    return true;
  }

  // Never throws away data it cannot read: it is copied aside first.
  function load(storage, today) {
    var raw = storage.getItem(KEY);
    if (raw === null) return { state: fill(fresh(today)), damaged: false };
    try {
      var s = JSON.parse(raw);
      if (valid(s)) return { state: fill(s), damaged: false };
    } catch (e) { /* handled below */ }
    storage.setItem(KEY + ".damaged." + Date.now(), raw);
    return { state: fill(fresh(today)), damaged: true };
  }

  root.Store = { KEY: KEY, dayKey: dayKey, id: id, fill: fill, fresh: fresh, valid: valid, isDone: isDone, rollover: rollover, load: load };
})(window);
