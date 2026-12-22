(function () {
  "use strict";
  var SN = window.SN = { views: {}, ui: { open: {}, edit: null, panel: null } };
  var $ = function (s) { return document.querySelector(s); };
  var state, damaged = false, saveFailed = false, editing = null, undoState = null, toastTimer;

  function today() { return Store.dayKey(); }

  // Text the user types is only ever set with textContent, never as HTML.
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") n.textContent = attrs[k];
      else if (k.slice(0, 2) === "on") n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }

  function write() {
    try { localStorage.setItem(Store.KEY, JSON.stringify(state)); saveFailed = false; }
    catch (e) { saveFailed = true; }
  }
  function start() {
    try {
      var r = Store.load(localStorage, today());
      state = r.state; damaged = damaged || r.damaged;
    } catch (e) { state = Store.fresh(today()); saveFailed = true; }
    Store.rollover(state, today());
    write(); render();
  }
  function change(fn, undoMessage) {
    Store.rollover(state, today());
    var before = JSON.stringify(state);
    fn();
    state.lastChange = new Date().toISOString();
    write(); render();
    if (undoMessage) toast(undoMessage, before);
    else { $("#toast").hidden = true; undoState = null; }
  }
  function toast(msg, before) {
    undoState = before;
    $("#toast span").textContent = msg;
    $("#toast button").hidden = !before;
    $("#toast").hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { $("#toast").hidden = true; }, 8000);
  }

  function nice(key) {
    var p = key.split("-");
    var d = new Date(+p[0], +p[1] - 1, +(p[2] || 1));
    return d.toLocaleDateString("en-US", p[2] ? { month: "short", day: "numeric" } : { month: "long" });
  }
  function iconButton(icon, label, fn) {
    return el("button", { type: "button", "aria-label": label, title: label, onclick: fn }, [el("i", { "class": "ic " + icon })]);
  }

  function editForm(value, label, save) {
    var input = el("input", { type: "text", value: value, "aria-label": label, maxlength: "200" });
    var f = el("form", {
      onsubmit: function (e) { e.preventDefault(); editing = null; save(input.value.trim()); },
      onkeydown: function (e) { if (e.key === "Escape") { editing = null; render(); } }
    }, [input, el("button", { type: "submit", text: "Save" })]);
    setTimeout(function () { input.focus(); }, 0);
    return f;
  }

  function itemRow(item) {
    if (editing === item.id) {
      return editForm(item.text, "Edit item", function (v) {
        if (!v) { render(); return; }
        change(function () {
          item = state.items.find(function (i) { return i.id === item.id; });
          item.text = v;
          state.missed.forEach(function (m) { if (m.id === item.id) m.text = v; });
        });
      });
    }
    var done = Store.isDone(item, today());
    var box = el("input", { type: "checkbox", onchange: function () {
      change(function () {
        var it = state.items.find(function (i) { return i.id === item.id; });
        it.done = box.checked ? today() : null;
      });
    } });
    box.checked = done;
    return el("div", { "class": "row" + (done ? " done" : "") }, [
      el("label", {}, [box, el("span", { "class": "text", text: item.text })]),
      iconButton("edit", "Edit " + item.text, function () { editing = item.id; render(); }),
      iconButton("trash", "Delete " + item.text, function () {
        change(function () {
          state.items = state.items.filter(function (i) { return i.id !== item.id; });
          state.missed = state.missed.filter(function (m) { return m.id !== item.id; });
        }, "Deleted “" + item.text + "”");
      })
    ]);
  }

  function listCard(title, type, placeholder) {
    var input = el("input", { type: "text", placeholder: placeholder, "aria-label": placeholder, maxlength: "200", id: "add-" + type });
    var form = el("form", { onsubmit: function (e) {
      e.preventDefault();
      var v = input.value.trim();
      if (!v) return;
      change(function () { state.items.push({ id: Store.id(), text: v, type: type, done: null, created: today() }); });
      $("#add-" + type).focus();
    } }, [input, el("button", { type: "submit", "aria-label": "Add" }, [el("i", { "class": "ic add" })])]);
    var rows = state.items.filter(function (i) { return i.type === type; }).map(itemRow);
    return el("section", { "class": "card", "data-type": type }, [el("h3", { text: title })].concat(rows, [form]));
  }

  function focusCard() {
    var body = editing === "focus"
      ? editForm(state.focus, "My focus", function (v) { change(function () { state.focus = v; }); })
      : el("div", { "class": "row" }, [
          el("label", {}, [el("span", { text: state.focus || "Set one focus", "class": state.focus ? "" : "small" })]),
          iconButton("edit", "Edit my focus", function () { editing = "focus"; render(); })
        ]);
    return el("section", { "class": "card wide", id: "focus" }, [el("h3", { text: "Working on (me)" }), body]);
  }

  function missedCard() {
    if (!state.missed.length) return null;
    var rows = state.missed.map(function (m) {
      var box = el("input", { type: "checkbox", onchange: function () {
        change(function () { state.missed = state.missed.filter(function (x) { return x.id !== m.id; }); }, "Cleared “" + m.text + "”");
      } });
      var dates = m.dates.slice(-4).map(nice).join(", ") + (m.dates.length > 4 ? " and " + (m.dates.length - 4) + " earlier" : "");
      return el("div", { "class": "row" }, [el("label", {}, [box, el("span", {}, [
        el("span", { text: m.text }), el("span", { "class": "small", text: "Missed " + dates })])])]);
    });
    return el("section", { "class": "card missed wide", id: "missed" }, [el("h3", { text: "Missed (check to clear)" })].concat(rows));
  }

  SN.views.today = function () {
    var t = today();
    var left = state.items.filter(function (i) { return i.type === "daily" && !Store.isDone(i, t); }).length;
    return [new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }) + " · " + left + " left today",
      column([focusCard(), listCard("Daily", "daily", "Add a daily item")]),
      column([SN.passCard(), missedCard(), onceCard(), listCard("This month", "monthly", "Add a monthly item")]),
      SN.quoteCard()];
  };
  // Two columns on a wide screen; on a phone the left one stacks first.
  function column(cards) { return el("div", { "class": "col" }, cards.filter(Boolean)); }
  function onceCard() {
    var todo = state.items.filter(function (i) { return i.type === "once"; });
    if (!todo.length) return null;
    var rows = todo.map(function (i) {
      var box = el("input", { type: "checkbox", onchange: function () {
        change(function () { state.items = state.items.filter(function (x) { return x.id !== i.id; }); }, "Done: " + i.text);
      } });
      return el("div", { "class": "row" }, [el("label", {}, [box, el("span", {}, [el("span", { text: i.text }),
        el("span", { "class": "small", text: "Since " + nice(i.created) })])])]);
    });
    var late = todo.some(function (i) { return i.created < today(); });
    return el("section", { "class": "card wide" + (late ? " missed" : ""), id: "once" }, [el("h3", { text: "To do" })].concat(rows));
  }

  function alerts() {
    var box = $("#alerts");
    box.textContent = "";
    function add(msg, cls, label, fn) {
      box.appendChild(el("div", { "class": "alert " + cls }, [el("span", { text: msg }),
        label ? el("button", { type: "button", text: label, onclick: fn }) : null]));
    }
    if (saveFailed) add("NOT SAVING. This browser is blocking or out of storage. Press Back Up now.", "danger");
    if (damaged) add("Saved data could not be read. A copy was set aside and a fresh list started. Use Restore with your latest backup.", "danger");
    var due = state.lastChange && (!state.lastBackup || Store.dayKey(new Date(state.lastBackup)) < today()) &&
              (!state.lastBackup || state.lastChange > state.lastBackup);
    if (due) add(state.lastBackup ? "Last backup " + nice(Store.dayKey(new Date(state.lastBackup))) + "." : "Not backed up yet.", "", "Back Up", backup);
  }

  var TABS = [["today","Today"],["crew","Crew"],["drills","Drills"],["notes","Notes"],["topics","Topics"],["doc","Expectations"],["goals","Goals"]];
  function tab() {
    var h = location.hash.slice(1);
    return TABS.some(function (t) { return t[0] === h; }) ? h : "today";
  }
  function render() {
    var id = tab(), y = window.scrollY, view = $("#view");
    var nav = $("#tabs"); nav.textContent = "";
    TABS.forEach(function (t) {
      nav.appendChild(el("a", { href: "#" + t[0], "class": t[0] === id ? "on" : "", "aria-current": t[0] === id ? "page" : "false" },
        [el("i", { "class": "ic t-" + t[0] }), el("span", { text: t[1] })]));
    });
    view.textContent = ""; view.className = "v-" + id;
    var parts = SN.views[id]();
    $("#heading").textContent = parts.shift();
    parts.forEach(function (c) { if (c) view.appendChild(c); });
    alerts();
    window.scrollTo(0, y);
  }
  function backup() {
    var stamp = new Date().toISOString();
    var copy = JSON.parse(JSON.stringify(state));
    copy.lastBackup = stamp;
    var url = URL.createObjectURL(new Blob([JSON.stringify(copy, null, 2)], { type: "application/json" }));
    var a = el("a", { href: url, download: "station-notebook-backup-" + today() + ".json" });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
    // The browser does not report whether the file was kept, so the message says where to look.
    state.lastBackup = stamp; write(); render();
    toast("Backup sent to Downloads. Check that it is there.", null);
  }

  function restore(file) {
    file.text().then(function (text) {
      var data = null;
      try { data = JSON.parse(text); } catch (e) { /* reported below */ }
      if (!Store.valid(data)) { window.alert("That is not a Station Notebook backup. Nothing was changed."); return; }
      var when = data.lastBackup ? new Date(data.lastBackup).toLocaleString("en-US") : "unknown date";
      if (!window.confirm("Replace everything here with the backup from " + when + "?\n\n" +
          data.items.length + " list items, " + (data.people || []).length + " people, " + (data.goals || []).length + " goals, " + (data.notes || []).length + " notes.")) return;
      var before = JSON.stringify(state);
      state = Store.fill(data); damaged = false;
      state.lastOpen = today();   // never invent missed flags from the age of a backup
      write(); render();
      toast("Backup restored.", before);
    });
  }

  Object.assign(SN, { el: el, change: change, render: function () { render(); }, today: today, nice: nice, iconButton: iconButton,
    state: function () { return state; }, save: function () { write(); }, toast: toast });
  window.SNViews(SN);
  $("#backupBtn").addEventListener("click", backup);
  $("#restoreBtn").addEventListener("click", function () { $("#restoreFile").click(); });
  $("#restoreFile").addEventListener("change", function (e) {
    if (e.target.files[0]) restore(e.target.files[0]);
    e.target.value = "";
  });
  $("#toast button").addEventListener("click", function () {
    if (!undoState) return;
    state = JSON.parse(undoState); undoState = null;
    $("#toast").hidden = true;
    write(); render();
  });
  // Another window of the app saved: take its copy so this one cannot overwrite it.
  window.addEventListener("storage", function (e) { if (e.key === Store.KEY) start(); });
  // The app can sit open past midnight.
  function tick() { if (!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && Store.dayKey() > state.lastOpen) start(); }
  document.addEventListener("visibilitychange", tick);
  setInterval(tick, 60000);

  window.addEventListener("hashchange", function () { SN.ui.edit = null; SN.ui.panel = null; editing = null; window.scrollTo(0, 0); render(); });
  start();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
})();
