import { makeSession, cases } from "./data.js";
const { ReplayEngine, parseSessionJSON, reviewPacket, parseReview } =
  MalkariReplay;
const $ = (s) => document.querySelector(s),
  esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
const fmt = (n, d = 2) =>
  n === null || n === undefined
    ? "—"
    : n.toLocaleString("en-IN", {
        minimumFractionDigits: d,
        maximumFractionDigits: d,
      });
const clock = (t) =>
  new Date(t).toLocaleTimeString("en-GB", {
    timeZone: "Asia/Kolkata",
    hour12: false,
  });
const money = (n) =>
  n === null || n === undefined ? "—" : (n < 0 ? "−₹" : "₹") + fmt(Math.abs(n));
let session,
  engine,
  frame,
  cursor,
  playing = false,
  speed = 5,
  lastRAF = 0,
  lastPaint = 0,
  interval = 5000,
  training = null,
  decision = null,
  ai = null,
  aiBusy = false,
  aiGeneration = 0,
  viewWindow = 140000,
  chartGeometry = null,
  hover = null,
  notes = [],
  reference = null,
  noteTs = 0;
function toast(t) {
  $("#toast").textContent = t;
  $("#toast").classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => $("#toast").classList.remove("show"), 3000);
}
function download(name, text, type = "application/json") {
  const u = URL.createObjectURL(new Blob([text], { type })),
    a = document.createElement("a");
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}
function load(input) {
  const next = new ReplayEngine(input);
  engine = next;
  session = next.exportSession();
  cursor = engine.start + 180000;
  cursor = Math.min(cursor, engine.end);
  playing = false;
  training = null;
  decision = null;
  notes = [];
  reference = null;
  ai = null;
  aiGeneration++;
  $("#source-badge").textContent = session.synthetic
    ? "SYNTHETIC SESSION"
    : "LOCAL IMPORT";
  $("#session").disabled = false;
  render();
}
function stop() {
  playing = false;
  $("#play").textContent = "▶";
  $("#play").setAttribute("aria-label", "Play recording");
}
function seek(ts) {
  if (training && !training.revealed) {
    toast("Commit a decision before revealing future events.");
    return;
  }
  stop();
  cursor = Math.max(engine.start, Math.min(engine.end, ts));
  ai = null;
  aiGeneration++;
  render();
}
function route() {
  const r = location.hash.slice(1);
  return ["review", "training", "integrity"].includes(r) ? r : "replay";
}
function getLimit() {
  return training && !training.revealed ? training.cutoff : engine.end;
}
function render() {
  frame = engine.frame(cursor, interval);
  const blind = training && !training.revealed;
  $("#page").dataset.route = route();
  document
    .querySelectorAll("nav a")
    .forEach((a) => a.classList.toggle("active", a.hash === "#" + route()));
  $("#symbol").textContent = session.symbol;
  $("#recording-label").textContent = blind
    ? "Training recording · outcome hidden"
    : session.name + " · " + (session.synthetic ? "synthetic" : "local import");
  $("#chart-price").textContent = money(frame.lastPrice);
  const classification = frame.volume
    ? (100 * frame.classifiedVolume) / frame.volume
    : 0;
  const vals = [
    ["Last traded", money(frame.lastPrice), "Recorded trade price"],
    [
      "Spread",
      frame.spread === null ? "Unavailable" : money(frame.spread),
      frame.bookValid
        ? "Current displayed book"
        : "Gap or snapshot older than 2s",
    ],
    ["Cumulative delta", fmt(frame.delta, 0), "Known aggressors only"],
    [
      "Traded volume",
      fmt(frame.volume, 0),
      fmt(classification, 1) + "% classified",
    ],
    [
      "Book imbalance",
      frame.imbalance === null ? "—" : fmt(frame.imbalance * 100, 1) + "%",
      "Top 5 displayed levels",
    ],
    [
      "Events observed",
      fmt(frame.processed, 0),
      frame.gaps
        ? frame.gaps + " recording discontinuity"
        : "Up to " + clock(cursor),
    ],
  ];
  $("#stats").innerHTML = vals
    .map(
      (v, i) =>
        `<div class="stat"><label>${v[0]}</label><b class="${i === 2 ? (frame.delta >= 0 ? "positive" : "negative") : ""}">${esc(v[1])}</b><small>${esc(v[2])}</small></div>`,
    )
    .join("");
  $("#observations").innerHTML = frame.observations.length
    ? frame.observations
        .slice(-3)
        .reverse()
        .map(
          (o) =>
            `<button class="evidence" data-seek="${o.ts}"><time>${clock(o.ts)} IST · ${esc(o.kind.toUpperCase())}</time><strong>${esc(o.title)}</strong><p>${esc(o.detail)}</p><small>${o.eventIds.length} SOURCE EVENTS · INSPECT TIMESTAMP</small></button>`,
        )
        .join("")
    : '<p class="empty">No threshold observations yet. Continue replay or inspect the trade and depth panels.</p>';
  $("#clock").textContent = clock(cursor) + " IST";
  $("#range-label").textContent = blind
    ? "FUTURE HIDDEN"
    : `${Math.round((cursor - engine.start) / 1000)}s / ${Math.round((engine.end - engine.start) / 1000)}s`;
  $("#end-label").textContent = blind ? "DECISION CUTOFF" : "SESSION END";
  $("#scrub").value = String(
    (1000 * (cursor - engine.start)) / Math.max(1, getLimit() - engine.start),
  );
  $("#scrub").disabled = blind;
  $("#session").disabled = blind;
  ["play", "next", "back", "start", "jump-entry"].forEach(
    (id) => ($("#" + id).disabled = blind),
  );
  $("#play").textContent = playing ? "Ⅱ" : "▶";
  $("#play").setAttribute(
    "aria-label",
    playing ? "Pause recording" : "Play recording",
  );
  $("#book-state").textContent = frame.bookValid
    ? "SNAPSHOT ≤ 2s"
    : "UNAVAILABLE";
  $("#depth").innerHTML = frame.book
    ? depthTable(frame.book)
    : '<p class="empty">No current valid snapshot. Depth is not carried across gaps or beyond 2 seconds.</p>';
  $("#footprint").innerHTML =
    "<table><thead><tr><th>Price</th><th>Sell</th><th>Buy</th><th>Unknown</th><th>Delta</th></tr></thead><tbody>" +
    frame.footprint
      .slice(0, 14)
      .map(
        (r) =>
          `<tr><td>${fmt(r.price)}</td><td class="negative">${fmt(r.sell, 0)}</td><td class="positive">${fmt(r.buy, 0)}</td><td>${fmt(r.unknown, 0)}</td><td>${fmt(r.buy - r.sell, 0)}</td></tr>`,
      )
      .join("") +
    "</tbody></table>";
  $("#tape").innerHTML =
    "<table><thead><tr><th>Time · IST</th><th>Price</th><th>Size</th><th>Aggressor</th></tr></thead><tbody>" +
    frame.tape
      .slice(-12)
      .reverse()
      .map(
        (t) =>
          `<tr><td>${clock(t.ts)}</td><td>${fmt(t.price)}</td><td>${fmt(t.size, 0)}</td><td class="${t.side === "buy" ? "positive" : t.side === "sell" ? "negative" : ""}">${t.side}</td></tr>`,
      )
      .join("") +
    "</tbody></table>";
  const b = frame.bars.at(-1);
  $("#study-readout").innerHTML =
    [
      ["VWAP", b?.vwap],
      ["EMA 20", b?.ema],
      ["RSI 14", b?.rsi],
      ["ADX 14", b?.adx],
      ["Supertrend 10,3", b?.supertrend],
    ]
      .map(([label, value]) => `<span>${label}<b>${fmt(value)}</b></span>`)
      .join("") + "<span>Current bar may be partial</span>";
  $("#chart-status").textContent = blind
    ? "No-hindsight cutoff enforced"
    : "Only recorded events up to the cursor";
  $("#training-banner").hidden = !training;
  if (training)
    $("#training-banner").innerHTML =
      `<div><strong>${training.revealed ? "DECISION COMMITTED · OUTCOME REVEALED" : "NO-HINDSIGHT MODE · FUTURE HIDDEN"}</strong><p>${training.revealed ? esc(decision.choice) + " · " + esc(decision.reason) : "Frozen before the recorded entry. Review the visible market, then commit your reasoning."}</p></div><button id="training-action">${training.revealed ? "End training" : "Record my decision"}</button>`;
  if ($("#training-action"))
    $("#training-action").onclick = () => {
      if (training.revealed) {
        training = null;
        $("#session").disabled = false;
        render();
      } else $("#training-dialog").showModal();
    };
  renderNotebook();
  renderDetails();
  renderAI();
  draw();
}
function renderNotebook() {
  const visible = notes.filter((n) => n.ts <= cursor),
    active = reference && reference.ts <= cursor;
  $("#notebook").innerHTML =
    `<div class="notebook-title"><span class="eyebrow">REPLAY NOTEBOOK</span><span class="caption">${visible.length} visible bookmarks · memory only</span></div>${active ? `<div class="reference-strip"><strong>Reference ${clock(reference.ts)}</strong><span>Price change <b>${money(frame.lastPrice - reference.price)}</b></span><span>Net aggressor delta since reference <b>${fmt(frame.delta - reference.delta, 0)}</b></span><span>Spread then / now <b>${reference.spread === null ? "—" : fmt(reference.spread)} / ${frame.spread === null ? "—" : fmt(frame.spread)}</b></span></div>` : ""}<div class="bookmark-list">${visible.length ? visible.map((n, i) => `<button data-seek="${n.ts}"><time>${clock(n.ts)}</time> ${esc(n.text)}</button>`).join("") : '<p class="caption">Use Bookmark to attach your observation to the current timestamp. Pin a reference to compare the replay metrics as you advance.</p>'}</div>`;
}
function depthTable(book) {
  const bids = book.bids.slice(0, 8),
    asks = book.asks.slice(0, 8),
    max = Math.max(...bids.map((l) => l[1]), ...asks.map((l) => l[1]));
  return (
    "<table><thead><tr><th>Bid qty</th><th>Bid</th><th>Ask</th><th>Ask qty</th></tr></thead><tbody>" +
    bids
      .map(
        (b, i) =>
          `<tr><td><i class="depth-bar" style="width:${(100 * b[1]) / max}%"></i>${fmt(b[1], 0)}</td><td class="positive">${fmt(b[0])}</td><td class="negative">${fmt(asks[i]?.[0])}</td><td>${asks[i] ? fmt(asks[i][1], 0) : "—"}<i class="depth-bar ask" style="width:${(100 * (asks[i]?.[1] ?? 0)) / max}%"></i></td></tr>`,
      )
      .join("") +
    "</tbody></table>"
  );
}
function renderDetails() {
  const r = route(),
    el = $("#route-detail");
  if (r === "replay") {
    el.innerHTML = "";
    return;
  }
  if (r === "review") {
    el.innerHTML = `<div class="panel detail-panel"><span class="eyebrow">DECISION VS OUTCOME</span><h2 style="margin-top:12px">Recorded trade review</h2><p>Actual imported fill prices, without assumed fills. Future entries and exits stay hidden until the replay reaches them.</p><div class="detail-grid">${
      frame.journal.length
        ? frame.journal
            .map((j) => {
              const closed = j.exitPrice !== undefined,
                pnl = closed
                  ? (j.exitPrice - j.entryPrice) *
                    j.quantity *
                    (j.side === "long" ? 1 : -1)
                  : null,
                risk = Math.abs(j.entryPrice - j.stop) * j.quantity;
              return `<article class="detail-card"><h3>${esc(j.label)} · ${esc(j.side)}</h3><p>${esc(j.plan)}</p><dl><dt>Entry</dt><dd>${clock(j.entryTs)} · ${money(j.entryPrice)}</dd><dt>Quantity</dt><dd>${fmt(j.quantity, 0)}</dd><dt>Planned stop</dt><dd>${money(j.stop)}</dd><dt>Exit</dt><dd>${closed ? clock(j.exitTs) + " · " + money(j.exitPrice) : "Not yet observed"}</dd></dl><b class="${pnl >= 0 ? "positive" : "negative"}">${closed ? money(pnl) : "Position open"}</b><p>${closed ? "Gross P&L before fees · " + fmt(pnl / risk) + " R vs planned stop" : "No future exit or realized P&L exposed."}</p><button data-seek="${j.entryTs - 10000}">Inspect 10s before entry</button></article>`;
            })
            .join("")
        : '<div class="detail-card"><h3>No entry observed</h3><p>Entries appear only after their recorded timestamp. Replay further or record a training decision.</p></div>'
    }<article class="detail-card"><h3>Review the process</h3><p>Was the spread within your limits? Was the snapshot current? Did your entry follow your recorded plan? Displayed liquidity can change and is not a promise of execution.</p>${decision ? "<p><strong>Your committed reasoning</strong><br>" + esc(decision.reason) + "</p>" : ""}</article></div></div>`;
  } else if (r === "integrity") {
    el.innerHTML = `<div class="panel detail-panel"><span class="eyebrow">BEFORE INTERPRETATION, CHECK THE RECORDING</span><h2 style="margin-top:12px">Data integrity</h2><p>${esc(session.source)}</p><div class="detail-grid"><article class="detail-card"><h3>Feed status at the cursor</h3><dl><dt>Observed discontinuities</dt><dd>${frame.gaps}</dd><dt>Book usable</dt><dd>${frame.bookValid ? "Yes" : "No"}</dd><dt>Snapshot age</dt><dd>${frame.bookAgeMs === null ? "—" : fmt(frame.bookAgeMs, 0) + " ms"}</dd><dt>Aggressor coverage</dt><dd>${frame.volume ? fmt((frame.classifiedVolume / frame.volume) * 100, 1) : "0"}%</dd></dl><p>A 2-second stale threshold is a research convention. Unrecorded gaps cannot be discovered reliably from this format alone.</p></article><article class="detail-card"><h3>What this recording can support</h3><p>Full-depth snapshots are sampled at recorded times. The heatmap holds a snapshot for at most 2 seconds. It cannot reconstruct unrecorded order changes, queue position, hidden orders or trader intent. Unknown aggressors stay unknown.</p><p style="margin-top:12px">${session.synthetic ? "This entire session is synthetic." : "Imported labels and source claims are supplied by the file, not independently verified."}</p></article></div></div>`;
  } else {
    el.innerHTML = `<div class="panel detail-panel"><span class="eyebrow">NO-HINDSIGHT TRAINING LAB</span><h2 style="margin-top:12px">Practice the decision, before the reveal.</h2><p>Training pauses immediately before the first recorded entry. All analytics and AI packets use only events at or before the cutoff. Commit a choice and your reasoning to reveal the recorded outcome.</p><div class="detail-grid"><article class="detail-card"><h3>Observe</h3><p>Inspect the market and current book. The playback controls are locked during the blind decision.</p></article><article class="detail-card"><h3>Commit & review</h3><p>Your timestamped decision is kept in this tab and included only when you explicitly export your review. This is practice, not a future-return score.</p></article></div><button class="primary" style="margin-top:20px" id="train-detail">${training ? "Return to current training" : "Start no-hindsight training"}</button></div>`;
    $("#train-detail").onclick = () =>
      training
        ? window.scrollTo({ top: 0, behavior: "smooth" })
        : beginTraining();
  }
}
function renderAI() {
  const el = $("#ai-result");
  $("#ai-review").disabled = aiBusy;
  $("#ai-review").textContent = aiBusy
    ? "Asking local model…"
    : "Generate AI review";
  if (aiBusy) return;
  if (!ai) {
    el.textContent = "";
    return;
  }
  if (ai.error) {
    el.textContent = ai.error;
    return;
  }
  el.innerHTML =
    "<p>" +
    esc(ai.summary) +
    "</p>" +
    ai.findings
      .map(
        (f) =>
          "<p>" +
          esc(f.text) +
          "</p>" +
          f.evidenceIds
            .map(
              (id) =>
                `<button class="ai-cite" data-seek="${frame.observations.find((o) => o.id === id)?.ts ?? cursor}">${esc(id)}</button>`,
            )
            .join(""),
      )
      .join("") +
    '<p class="caption">AI explanation · citations checked for valid IDs, meaning still requires review.</p>';
}
function draw() {
  if (!frame) return;
  const canvas = $("#chart"),
    rect = canvas.getBoundingClientRect(),
    w = rect.width,
    h = rect.height;
  if (w < 1 || h < 1) return;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const c = canvas.getContext("2d");
  c.scale(dpr, dpr);
  c.fillStyle = "#10161e";
  c.fillRect(0, 0, w, h);
  if (!frame.bars.length) {
    c.fillStyle = "#94a3b6";
    c.font = "14px sans-serif";
    c.textAlign = "center";
    c.fillText("No recorded trades at this cursor", w / 2, h / 2);
    chartGeometry = null;
    return;
  }
  const left = 15,
    right = w > 600 ? 83 : 57,
    top = 24,
    bottom = h - 50,
    volumeTop = bottom - 48;
  const to = cursor,
    from = Math.max(engine.start, to - viewWindow),
    bars = frame.bars.filter((b) => b.time + interval >= from);
  let lows = bars.map((b) => b.low),
    highs = bars.map((b) => b.high);
  if (!bars.length) {
    lows = [frame.lastPrice ?? 1000];
    highs = lows;
  }
  let low = Math.min(...lows) - 0.6,
    high = Math.max(...highs) + 0.6;
  const span = Math.max(0.1, high - low);
  low -= span * 0.06;
  high += span * 0.06;
  const priceBottom = volumeTop - 16,
    x = (t) =>
      left + ((t - from) / Math.max(interval, to - from)) * (w - left - right),
    y = (p) => top + ((high - p) / (high - low)) * (priceBottom - top);
  chartGeometry = { from, to, x, y, low, high, left, right, w, h };
  c.font = "10px ui-monospace,monospace";
  for (let i = 0; i < 6; i++) {
    const p = low + ((high - low) * i) / 5,
      yy = y(p);
    c.strokeStyle = "#24303e88";
    c.beginPath();
    c.moveTo(left, yy);
    c.lineTo(w - right, yy);
    c.stroke();
    c.fillStyle = "#7f90a5";
    c.fillText(p.toFixed(2), w - right + 9, yy + 3);
  }
  const xTicks = w < 600 ? 3 : 5;
  for (let i = 0; i < xTicks; i++) {
    const t = from + ((to - from) * i) / (xTicks - 1),
      xx = x(t);
    c.strokeStyle = "#202b3880";
    c.beginPath();
    c.moveTo(xx, top);
    c.lineTo(xx, bottom);
    c.stroke();
    c.fillStyle = "#708399";
    c.fillText(
      clock(t).slice(0, 8),
      Math.max(left, Math.min(w - right - 42, xx - 21)),
      h - 20,
    );
  }
  if ($("#heat").checked) {
    const columns = engine.heatmap(to, from, Math.round(Math.min(220, w / 4))),
      width = (w - left - right) / columns.length + 1;
    for (const col of columns)
      for (const [levels, color] of [
        [col.bids, "60,164,151"],
        [col.asks, "166,126,74"],
      ])
        for (const [p, q] of levels) {
          if (p < low || p > high) continue;
          c.fillStyle = `rgba(${color},${Math.min(0.58, q / 1800)})`;
          c.fillRect(
            x(col.ts),
            y(p + session.tickSize / 2),
            width,
            Math.max(
              1,
              y(p - session.tickSize / 2) - y(p + session.tickSize / 2),
            ),
          );
        }
  }
  // Mark known discontinuities only; never paint unobserved future gap markers.
  for (const e of frame.observations.filter(
    (e) => e.kind === "gap" && e.ts >= from,
  )) {
    c.fillStyle = "#ef8b9220";
    c.fillRect(x(e.ts), top, 3, bottom - top);
  }
  if ($("#profile").checked && frame.profile.length) {
    const max = Math.max(...frame.profile.map((r) => r.volume)),
      width = (w - left - right) * 0.16;
    for (const r of frame.profile) {
      if (r.price < low || r.price > high) continue;
      const total = (width * r.volume) / max,
        yy = y(r.price),
        hh = Math.max(2, Math.min(7, y(r.price - session.tickSize) - yy));
      c.fillStyle = "#8ee8c145";
      c.fillRect(w - right - total, yy, total * (r.buy / r.volume), hh);
      c.fillStyle = "#ef8b9240";
      c.fillRect(
        w - right - total + (total * r.buy) / r.volume,
        yy,
        (total * r.sell) / r.volume,
        hh,
      );
      c.fillStyle = "#7f90a550";
      c.fillRect(
        w - right - (total * r.unknown) / r.volume,
        yy,
        (total * r.unknown) / r.volume,
        hh,
      );
    }
  }
  const bw = Math.max(
      1,
      Math.min(
        11,
        (((w - left - right) * interval) / Math.max(interval, to - from)) *
          0.65,
      ),
    ),
    maxV = Math.max(1, ...bars.map((b) => b.volume));
  for (const b of bars) {
    const xx = x(Math.max(from, Math.min(to, b.time + interval / 2))),
      up = b.close >= b.open;
    c.strokeStyle = up ? "#9ceac8" : "#eb9097";
    c.fillStyle = c.strokeStyle;
    c.beginPath();
    c.moveTo(xx, y(b.high));
    c.lineTo(xx, y(b.low));
    c.stroke();
    c.fillRect(
      xx - bw / 2,
      Math.min(y(b.open), y(b.close)),
      bw,
      Math.max(1.5, Math.abs(y(b.close) - y(b.open))),
    );
    c.globalAlpha = 0.65;
    let stacked = bottom;
    for (const [amount, color] of [
      [b.buy, "#9ceac8"],
      [b.sell, "#eb9097"],
      [b.unknown, "#8b9aaf"],
    ]) {
      const height = (40 * amount) / maxV;
      stacked -= height;
      c.fillStyle = color;
      c.fillRect(xx - bw / 2, stacked, bw, height);
    }
    c.globalAlpha = 1;
  }
  for (const [id, key, color] of [
    ["vwap", "vwap", "#d5bb7e"],
    ["ema", "ema", "#84a9dd"],
    ["supertrend", "supertrend", "#cc9ee8"],
  ]) {
    if (!$("#" + id).checked) continue;
    c.strokeStyle = color;
    c.lineWidth = 1.4;
    c.beginPath();
    let started = false;
    for (const b of bars) {
      if (b[key] === null) continue;
      const xx = x(Math.max(from, Math.min(to, b.time + interval / 2))),
        yy = y(b[key]);
      if (!started) {
        c.moveTo(xx, yy);
        started = true;
      } else c.lineTo(xx, yy);
    }
    c.stroke();
    c.lineWidth = 1;
  }
  for (const j of frame.journal) {
    if (j.entryTs >= from && j.entryTs <= to) {
      const xx = x(j.entryTs),
        yy = y(j.entryPrice);
      c.fillStyle = "#c5f1dc";
      c.beginPath();
      c.moveTo(xx, yy + 4);
      c.lineTo(xx - 5, yy + 13);
      c.lineTo(xx + 5, yy + 13);
      c.fill();
      c.font = "10px ui-monospace,monospace";
      c.fillText("ENTRY", xx + 8, yy + 17);
    }
    if (j.exitTs && j.exitTs >= from) {
      const xx = x(j.exitTs),
        yy = y(j.exitPrice);
      c.fillStyle = "#f0a6aa";
      c.fillRect(xx - 4, yy - 4, 8, 8);
      c.fillText("EXIT", xx + 8, yy - 7);
    }
  }
  if (frame.lastPrice !== null) {
    const yy = y(frame.lastPrice);
    c.strokeStyle = "#9ceac899";
    c.setLineDash([3, 4]);
    c.beginPath();
    c.moveTo(left, yy);
    c.lineTo(w - right, yy);
    c.stroke();
    c.setLineDash([]);
    c.fillStyle = "#a1e8c6";
    c.fillRect(w - right, yy - 10, right - 3, 20);
    c.fillStyle = "#132e25";
    c.font = "10px ui-monospace,monospace";
    c.fillText(frame.lastPrice.toFixed(2), w - right + 6, yy + 4);
  }
  if (hover && hover.x >= left && hover.x < w - right) {
    c.strokeStyle = "#adbed288";
    c.setLineDash([3, 3]);
    c.beginPath();
    c.moveTo(hover.x, top);
    c.lineTo(hover.x, bottom);
    c.moveTo(left, hover.y);
    c.lineTo(w - right, hover.y);
    c.stroke();
    c.setLineDash([]);
  }
}
function beginTraining() {
  if (!session.journal.length) {
    toast("This recording has no journal entry to train against.");
    return;
  }
  if (session.journal[0].entryTs <= engine.start) {
    toast("Training needs recorded events before the entry timestamp.");
    return;
  }
  stop();
  training = { cutoff: session.journal[0].entryTs - 1, revealed: false };
  cursor = Math.max(engine.start, training.cutoff);
  training.cutoff = cursor;
  decision = null;
  reference = null;
  ai = null;
  aiGeneration++;
  $("#session").value = "blind";
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}
$("#session").innerHTML =
  cases
    .map((c) => `<option value="${c.id}">${esc(c.label)}</option>`)
    .join("") +
  '<option value="local" hidden>Imported recording</option><option value="blind" hidden>Training recording</option>';
$("#session").onchange = (e) => {
  if (cases.some((c) => c.id === e.target.value))
    load(makeSession(e.target.value));
};
$("#play").onclick = () => {
  if (training && !training.revealed) return;
  if (cursor >= engine.end) cursor = engine.start;
  playing = !playing;
  lastRAF = 0;
  ai = null;
  aiGeneration++;
  render();
};
$("#speed").onchange = (e) => (speed = Number(e.target.value));
$("#start").onclick = () => seek(engine.start);
$("#back").onclick = () => {
  const e = session.events.filter((e) => e.ts < cursor).at(-1);
  seek(e?.ts ?? engine.start);
};
$("#next").onclick = () =>
  seek(session.events.find((e) => e.ts > cursor)?.ts ?? engine.end);
$("#jump-entry").onclick = () =>
  seek((session.journal[0]?.entryTs ?? engine.start) - 10000);
$("#scrub").oninput = (e) =>
  seek(
    engine.start +
      ((engine.end - engine.start) * Number(e.target.value)) / 1000,
  );
$("#interval").onchange = (e) => {
  interval = Number(e.target.value);
  render();
};
["heat", "profile", "vwap", "ema", "supertrend"].forEach(
  (id) => ($("#" + id).onchange = draw),
);
$("#reset-zoom").onclick = () => {
  viewWindow = 140000;
  hover = null;
  $("#crosshair-label").hidden = true;
  draw();
};
$("#chart").addEventListener(
  "wheel",
  (e) => {
    if (e.ctrlKey) return;
    e.preventDefault();
    viewWindow = Math.max(
      15000,
      Math.min(300000, viewWindow * (e.deltaY > 0 ? 1.15 : 0.85)),
    );
    draw();
  },
  { passive: false },
);
$("#chart").onpointermove = (e) => {
  const r = e.currentTarget.getBoundingClientRect();
  hover = { x: e.clientX - r.left, y: e.clientY - r.top };
  const g = chartGeometry;
  if (!g) return;
  const t = Math.max(
      g.from,
      Math.min(
        cursor,
        g.from +
          ((hover.x - g.left) / (g.w - g.left - g.right)) * (g.to - g.from),
      ),
    ),
    p =
      g.high - ((hover.y - 24) / (g.h - 50 - 48 - 16 - 24)) * (g.high - g.low);
  $("#crosshair-label").hidden = false;
  $("#crosshair-label").textContent = clock(t) + " IST · " + money(p);
  draw();
};
$("#chart").onpointerleave = () => {
  hover = null;
  $("#crosshair-label").hidden = true;
  draw();
};
$("#pin-reference").onclick = () => {
  if (frame.lastPrice === null) {
    toast("Replay a trade before pinning a price reference.");
    return;
  }
  reference = {
    ts: cursor,
    price: frame.lastPrice,
    delta: frame.delta,
    spread: frame.spread,
  };
  renderNotebook();
  toast("Reference pinned at " + clock(cursor));
};
$("#note-open").onclick = () => {
  stop();
  noteTs = cursor;
  $("#note-time").textContent =
    "Recorded timestamp: " +
    clock(cursor) +
    " IST. Notes stay in memory until you export your review.";
  $("#note-error").textContent = "";
  $("#note-text").value = "";
  $("#note-dialog").showModal();
};
$("#note-save").onclick = () => {
  const text = $("#note-text").value.trim();
  if (text.length < 3) {
    $("#note-error").textContent =
      "Add an observation of at least 3 characters.";
    return;
  }
  if (notes.length >= 100) {
    $("#note-error").textContent = "This session already has 100 bookmarks.";
    return;
  }
  notes.push({ ts: noteTs, text });
  notes.sort((a, b) => a.ts - b.ts);
  $("#note-dialog").close();
  renderNotebook();
};
$("#capture").onclick = () => {
  const a = document.createElement("a");
  a.href = $("#chart").toDataURL("image/png");
  a.download = "malkari-replay-chart.png";
  a.click();
};
$("#train").onclick = beginTraining;
$("#commit").onclick = () => {
  const reason = $("#reason").value.trim();
  if (!training || training.revealed) return;
  if (reason.length < 15) {
    $("#decision-error").textContent =
      "Add at least 15 characters explaining your decision.";
    return;
  }
  decision = {
    choice: $("#decision").value,
    reason,
    cutoff: training.cutoff,
    committedAt: new Date().toISOString(),
  };
  training.revealed = true;
  cursor = Math.max(
    training.cutoff,
    ...session.journal.map((j) => j.exitTs ?? j.entryTs),
  );
  ai = null;
  aiGeneration++;
  $("#decision-error").textContent = "";
  $("#training-dialog").close();
  $("#session").value = session.id.startsWith("synthetic-")
    ? session.id.slice(10)
    : "local";
  render();
  toast("Decision committed. The recorded outcome is now visible.");
};
$("#import-open").onclick = () => {
  $("#import-error").textContent = "";
  $("#import-dialog").showModal();
};
$("#import-file").onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    if (f.size > 30000000) throw Error("File exceeds 30 MB limit");
    const parsed = parseSessionJSON(await f.text());
    load(parsed);
    $("#session").value = "local";
    $("#import-dialog").close();
    toast("Recording loaded locally. No upload performed.");
  } catch (error) {
    $("#import-error").textContent = error.message;
  } finally {
    e.target.value = "";
  }
};
$("#ai-packet").onclick = () =>
  download(
    "malkari-evidence-packet.json",
    JSON.stringify(reviewPacket(session, frame), null, 2),
  );
$("#ai-review").onclick = async () => {
  stop();
  const packet = reviewPacket(session, frame),
    generation = ++aiGeneration;
  aiBusy = true;
  ai = null;
  renderAI();
  try {
    const controller = new AbortController(),
      timeout = setTimeout(() => controller.abort(), 65000);
    let response;
    try {
      response = await fetch("api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(packet),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }
    if (!response.ok) {
      let msg =
        "Local AI unavailable. Run python3 scripts/serve.py and start Ollama; see the guide.";
      try {
        const d = await response.json();
        msg = d.error || msg;
      } catch {}
      throw Error(msg);
    }
    const result = parseReview(
      await response.json(),
      packet.evidence.map((e) => e.id),
    );
    if (generation === aiGeneration) ai = result;
  } catch (e) {
    if (generation === aiGeneration)
      ai = {
        error:
          e.name === "AbortError"
            ? "Local model timed out. The deterministic evidence remains available."
            : e.message,
      };
  } finally {
    aiBusy = false;
    renderAI();
  }
};
$("#export").onclick = () =>
  download(
    "malkari-market-review.json",
    JSON.stringify(
      {
        version: 1,
        generatedAt: new Date().toISOString(),
        symbol: session.symbol,
        synthetic: session.synthetic,
        cursor,
        mode: training && !training.revealed ? "blind" : "review",
        metrics: reviewPacket(session, frame).metrics,
        evidence: frame.observations,
        journal: frame.journal,
        bookmarks: notes.filter((n) => n.ts <= cursor),
        reference: reference && reference.ts <= cursor ? reference : null,
        decision,
        ai: ai && !ai.error ? ai : null,
      },
      null,
      2,
    ),
  );
$("#page").addEventListener("click", (e) => {
  const b = e.target.closest("[data-seek]");
  if (b) seek(Number(b.dataset.seek));
});
window.addEventListener("hashchange", () => {
  render();
  if (route() !== "replay")
    $("#route-detail").scrollIntoView({ behavior: "smooth", block: "start" });
});
window.addEventListener("keydown", (e) => {
  if (
    e.target.closest("input,textarea,select,dialog,button") ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey
  )
    return;
  if (e.code === "Space") {
    e.preventDefault();
    $("#play").click();
  }
  if (e.key === "ArrowRight") {
    e.preventDefault();
    $("#next").click();
  }
  if (e.key === "ArrowLeft") {
    e.preventDefault();
    $("#back").click();
  }
});
new ResizeObserver(() => draw()).observe($("#chart").parentElement);
function animate(now) {
  if (playing) {
    if (lastRAF)
      cursor = Math.min(
        engine.end,
        cursor + Math.min(250, now - lastRAF) * speed,
      );
    if (now - lastPaint > 90 || cursor >= engine.end) {
      if (cursor >= engine.end) stop();
      render();
      lastPaint = now;
    }
    lastRAF = now;
  }
  requestAnimationFrame(animate);
}
load(makeSession());
requestAnimationFrame(animate);
// Diagnostic API is not a security boundary: imported recordings already exist in the browser.
window.marketReplay = {
  get frame() {
    return structuredClone(frame);
  },
  get cursor() {
    return cursor;
  },
  get training() {
    return structuredClone(training);
  },
  get decision() {
    return structuredClone(decision);
  },
  get packet() {
    return reviewPacket(session, frame);
  },
  load,
  seek,
  beginTraining,
  get engine() {
    return engine;
  },
  draw,
};
