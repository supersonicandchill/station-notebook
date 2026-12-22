/* Reads a text PDF into { title, sections }. Runs entirely in the browser; the file is never uploaded anywhere. */
window.readPdf = async function (file) {
  "use strict";
  var lib = await import("../vendor/pdf.min.mjs"); // loaded only when a PDF is picked
  lib.GlobalWorkerOptions.workerSrc = "vendor/pdf.worker.min.mjs";
  var pdf = await lib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false, disableFontFace: true }).promise;
  var lines = [];
  for (var n = 1; n <= pdf.numPages; n++) {
    var page = await pdf.getPage(n), height = page.getViewport({ scale: 1 }).height;
    var items = (await page.getTextContent()).items.filter(function (i) { return i.str; });
    var rows = [];
    items.forEach(function (i) {
      var y = i.transform[5];
      var row = rows.find(function (r) { return Math.abs(r.y - y) < 3; });
      if (!row) rows.push(row = { y: y, page: n, height: height, items: [] });
      row.items.push(i);
    });
    rows.sort(function (a, b) { return b.y - a.y; }).forEach(function (r) {
      r.items.sort(function (a, b) { return a.transform[4] - b.transform[4]; });
      var text = "", right = null;
      r.items.forEach(function (i) {
        if (right !== null && i.transform[4] - right > i.height * 0.2) text += " ";
        text += i.str; right = i.transform[4] + i.width;
      });
      var main = r.items.reduce(function (a, b) { return b.str.length > a.str.length ? b : a; });
      r.text = text.replace(/\s+/g, " ").trim(); r.right = right; r.size = Math.round(main.height * 10) / 10; r.font = main.fontName;
      // Small print in the top or bottom margin is a running header or footer.
      var margin = r.y > r.height - 60 || r.y < 60;
      if (r.text && !(margin && (r.size < 9.5 || /^(page )?\d+( of \d+)?$/i.test(r.text)))) lines.push(r);
    });
  }
  var weight = {};
  lines.forEach(function (l) { var k = l.size + "|" + l.font; weight[k] = (weight[k] || 0) + l.text.length; });
  var body = Object.keys(weight).sort(function (a, b) { return weight[b] - weight[a]; })[0];
  if (!body) return null; // a scanned picture has no text to read
  var bodySize = parseFloat(body), bodyFont = body.split("|")[1];
  var wide = Math.max.apply(null, lines.map(function (l) { return l.right; }));
  var top = Math.max.apply(null, lines.filter(function (l) { return l.page === 1; }).map(function (l) { return l.size; }));
  var title = [], sections = [], last = null, sec = null;
  lines.forEach(function (l) {
    if (!sec && l.page === 1 && l.size === top && top > bodySize + 2) { title.push(l.text); return; }
    var numbered = /^\d+[.)]\s+/.test(l.text);
    if (l.text.length < 90 && (l.size > bodySize + 0.4 || (numbered && l.font !== bodyFont && l.size >= bodySize))) {
      sections.push(sec = { heading: l.text.replace(/^\d+[.)]\s+/, ""), body: "" }); last = null; return;
    }
    if (!sec) {
      if (/^draft\b/i.test(l.text)) return;
      sections.push(sec = { heading: "Introduction", body: "" });
    }
    var fresh = !last || /^[•\-–]\s/.test(l.text) || (l.page === last.page ? last.y - l.y > l.size * 1.6 : last.right < wide * 0.85);
    sec.body += (sec.body ? (fresh ? "\n\n" : " ") : "") + l.text;
    last = l;
  });
  return { title: title.join(" ") || file.name.replace(/\.pdf$/i, "").replace(/_/g, " "), sections: sections };
};
