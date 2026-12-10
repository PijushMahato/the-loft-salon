(() => {
  "use strict";
  const L = window.Loft;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = L.esc;

  const state = {
    s: L.C.fallback.settings,
    services: [],
    boardCat: "men",
    forWhom: null,          // man | woman | boy | girl
    cat: null,              // men | women | kids – category of the chosen services
    selected: new Set(),
    days: [],
    dayIdx: null,
    slot: null,
    booked: new Map(),      // "yyyy-mm-dd|HH:MM|section" -> taken
    last: null
  };

  const catOfWho = w => (w === "man" ? "men" : w === "woman" ? "women" : w ? "kids" : null);
  const svc = id => state.services.find(s => String(s.id) === String(id));
  const chosen = () => [...state.selected].map(svc).filter(Boolean);
  const section = () => L.sectionOf(state.forWhom);

  /* ---------- top bar & ticker ---------- */
  const topbar = $("#topbar");
  addEventListener("scroll", () => topbar.classList.toggle("is-scrolled", scrollY > 8), { passive: true });

  function renderTicker() {
    const t = $("#ticker");
    const lines = (state.s.offer_text || "").split("\n").map(x => x.trim()).filter(Boolean);
    if (!state.s.offer_on || !lines.length) { t.hidden = true; return; }
    const group = `<div class="ticker__group">${lines.map(l => `<span class="ticker__item">${esc(l)}</span>`).join("")}</div>`;
    $("#tickerTrack").innerHTML = group + group.replace('class="ticker__group"', 'class="ticker__group" aria-hidden="true"');
    const chars = lines.join("").length;
    $("#tickerTrack").style.setProperty("--dur", `${Math.max(18, Math.round(chars * 0.22))}s`);
    t.hidden = false;
  }

  /* ---------- hero ---------- */
  function renderHero() {
    $("#tagline").textContent = state.s.tagline || "Look good, feel confident";
    const st = L.openStatus(state.s);
    $("#openStatusText").textContent = st.text;
    $("#openStatus").classList.toggle("is-open", st.open);
    $("#openStatus").hidden = false;
  }

  /* ---------- contact ---------- */
  const wa = () => L.digits(state.s.whatsapp);
  const ph = () => L.digits(state.s.phone || state.s.whatsapp);
  function call() {
    if (!ph()) { L.toast("The salon's phone number isn't added yet."); return; }
    const n = ph().length === 10 ? "91" + ph() : ph();
    location.href = `tel:+${n}`;
  }
  function whatsapp(text) {
    if (!wa()) { L.toast("The salon's WhatsApp number isn't added yet. Please call instead."); return false; }
    L.openUrl(L.waUrl(wa(), text));
    return true;
  }
  document.addEventListener("click", e => {
    const a = e.target.closest("[data-action]");
    if (!a) return;
    if (a.dataset.action === "call") call();
    if (a.dataset.action === "whatsapp") whatsapp(`Hello ${state.s.full_name}, I have a question.`);
  });

  /* ---------- price board ---------- */
  function renderBoard() {
    const list = state.services.filter(s => s.category === state.boardCat);
    $$(".tabs__btn").forEach(b => b.setAttribute("aria-selected", b.dataset.cat === state.boardCat));
    $("#boardList").innerHTML = list.length ? list.map((s, i) => {
      const p = L.priceText(s);
      const price = s.from_price
        ? `<small>from</small>${L.inr(s.price_min)}`
        : (s.price_max != null && s.price_max !== s.price_min ? `₹${s.price_min}<small>–${s.price_max}</small>` : L.inr(s.price_min));
      return `<li><button type="button" class="rate" data-id="${esc(s.id)}" aria-pressed="${state.selected.has(String(s.id))}" style="--i:${i}">
        <span class="rate__name">${esc(s.name)}${s.note ? `<span class="rate__note">${esc(s.note)}</span>` : ""}</span>
        <span class="rate__dots" aria-hidden="true"></span>
        <span class="rate__price" aria-label="${esc(p.replace("–", " to "))}">${price}</span>
        <span class="rate__tick" aria-hidden="true"></span>
      </button></li>`;
    }).join("") : `<li class="board__empty">No ${L.CATS[state.boardCat].toLowerCase()} services listed yet.</li>`;
  }

  $(".tabs").addEventListener("click", e => {
    const b = e.target.closest(".tabs__btn");
    if (!b) return;
    state.boardCat = b.dataset.cat;
    renderBoard();
  });
  $(".tabs").addEventListener("keydown", e => {
    if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    const tabs = $$(".tabs__btn");
    const i = tabs.findIndex(t => t.dataset.cat === state.boardCat);
    const next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
    next.focus(); next.click();
  });

  $("#boardList").addEventListener("click", e => {
    const b = e.target.closest(".rate");
    if (!b || !b.dataset.id) return;
    const s = svc(b.dataset.id);
    if (state.cat !== s.category) {
      // switching between men / women / kids starts a fresh selection
      const had = state.selected.size;
      state.selected.clear();
      state.cat = s.category;
      state.forWhom = s.category === "men" ? "man" : s.category === "women" ? "woman" : (["boy", "girl"].includes(state.forWhom) ? state.forWhom : null);
      if (had) L.toast(`Switched to ${L.CATS[s.category].toLowerCase()}'s services`, 1800);
      syncWho();
      renderChips();
      renderSlots();
    }
    toggle(String(s.id));
    L.toast(state.selected.has(String(s.id)) ? `${s.name} added` : `${s.name} removed`, 1500);
  });

  function toggle(id, force) {
    const on = force === undefined ? !state.selected.has(id) : force;
    on ? state.selected.add(id) : state.selected.delete(id);
    if (on) $("#err-services").hidden = true;
    syncSelection();
  }

  function selectionText() {
    const list = chosen();
    return `${list.length} service${list.length === 1 ? "" : "s"}, ${L.totalOf(list)}`;
  }

  function syncSelection() {
    $$(".rate[data-id]").forEach(b => b.setAttribute("aria-pressed", state.selected.has(b.dataset.id)));
    $$("#serviceChips input").forEach(i => { i.checked = state.selected.has(i.value); });
    $("#boardTotal").textContent = state.selected.size ? selectionText() : "Nothing added yet";
    updateBar();
    renderSummary();
  }

  /* ---------- step 1: who ---------- */
  function syncWho() {
    $$("#whoList input").forEach(i => { i.checked = i.value === state.forWhom; });
    const sec = section();
    $("#timeStep").dataset.section = sec || "";
    $("#book").dataset.section = sec || "";
    const tag = $("#seatTag");
    tag.hidden = !sec;
    if (sec) { tag.textContent = L.SECTION[sec]; tag.dataset.section = sec; }
  }

  $("#whoList").addEventListener("change", e => {
    const w = e.target.value;
    const newCat = catOfWho(w);
    if (newCat !== state.cat) { state.selected.clear(); state.cat = newCat; }
    state.forWhom = w;
    state.slot = null;
    $("#err-who").hidden = true;
    syncWho();
    renderChips();
    renderSlots();
    syncSelection();
  });

  /* ---------- step 2: services ---------- */
  function renderChips() {
    const box = $("#serviceChips");
    if (!state.cat) { box.innerHTML = `<p class="muted">Choose who it's for first.</p>`; return; }
    const list = state.services.filter(s => s.category === state.cat);
    box.innerHTML = list.map(s =>
      `<label class="chip"><input type="checkbox" value="${esc(s.id)}" ${state.selected.has(String(s.id)) ? "checked" : ""}><span>${esc(s.name)} <b>${esc(L.priceText(s))}</b></span></label>`
    ).join("") || `<p class="muted">No services listed yet.</p>`;
  }
  $("#serviceChips").addEventListener("change", e => {
    if (e.target.matches("input")) toggle(e.target.value, e.target.checked);
  });

  /* ---------- step 3: day ---------- */
  function renderDays() {
    const s = state.s;
    state.days = [];
    for (let i = 0; i <= s.days_ahead; i++) state.days.push(L.addDays(L.today(), i));
    const closed = d => (s.closed_days || []).includes(d.getDay());
    $("#dayList").innerHTML = state.days.map((d, i) => {
      const wk = i === 0 ? "Today" : i === 1 ? "Tomorrow" : L.WK[d.getDay()];
      return `<label class="day"><input type="radio" name="day" value="${i}" ${closed(d) ? "disabled" : ""}>
        <span><span class="day__wk">${closed(d) ? "Closed" : wk}</span><span class="day__dt">${d.getDate()} ${L.MO[d.getMonth()]}</span></span></label>`;
    }).join("");
    const first = state.days.findIndex(d => !closed(d) && L.slotsFor(d, s).some(x => !x.past));
    if (first >= 0) { $(`#dayList input[value="${first}"]`).checked = true; state.dayIdx = first; }
  }
  $("#dayList").addEventListener("change", e => {
    if (e.target.name !== "day") return;
    state.dayIdx = +e.target.value;
    state.slot = null;
    renderSlots();
    renderSummary();
  });

  /* ---------- step 4: time ---------- */
  async function loadBooked() {
    const from = L.today(), to = L.addDays(from, state.s.days_ahead);
    const { data, error } = await L.db.rpc("booked_slots", { p_from: L.ymd(from), p_to: L.ymd(to) });
    if (error || !data) return;
    state.booked = new Map(data.map(r => [`${r.booking_date}|${r.slot_time.slice(0, 5)}|${r.section}`, r.taken]));
  }
  const capacity = sec => (sec === "gents" ? state.s.gents_chairs : state.s.ladies_chairs) || 1;
  const isBooked = (d, mins, sec) => (state.booked.get(`${L.ymd(d)}|${L.hhmm(mins)}|${sec}`) || 0) >= capacity(sec);

  function renderSlots() {
    const box = $("#slotList");
    const sec = section();
    if (state.dayIdx === null) { box.innerHTML = `<p class="muted">No days are open for booking right now.</p>`; return; }
    if (!sec) {
      box.innerHTML = state.cat === "kids"
        ? `<p class="muted">Choose boy or girl above to see free times.</p>`
        : `<p class="muted">Choose who it's for to see free times.</p>`;
      return;
    }
    const d = state.days[state.dayIdx];
    const slots = L.slotsFor(d, state.s).map(x => ({ ...x, booked: !x.past && isBooked(d, x.mins, sec) }));
    if (!slots.some(x => !x.past)) { box.innerHTML = `<p class="muted">No more times today. Pick another day.</p>`; return; }
    if (!slots.some(x => !x.past && !x.booked)) { box.innerHTML = `<p class="muted">Every time on this day is booked. Pick another day.</p>`; return; }
    const groups = [["Morning", x => x.mins < 720], ["Afternoon", x => x.mins >= 720 && x.mins < 1020], ["Evening", x => x.mins >= 1020]];
    box.innerHTML = groups.map(([label, test]) => {
      const g = slots.filter(test);
      if (!g.length || g.every(x => x.past)) return "";
      return `<div class="slotgroup"><h3 class="slotgroup__title">${label}</h3><div class="slots" role="radiogroup" aria-label="${label}">${
        g.map(x => `<label class="slot${x.booked ? " slot--booked" : ""}"><input type="radio" name="slot" value="${x.mins}" ${x.past || x.booked ? "disabled" : ""} ${state.slot === x.mins ? "checked" : ""}><span>${L.fmtTime(x.mins)}${x.booked ? "<em>Booked</em>" : ""}</span></label>`).join("")
      }</div></div>`;
    }).join("");
  }
  $("#slotList").addEventListener("change", e => {
    if (e.target.name !== "slot") return;
    state.slot = +e.target.value;
    $("#err-time").hidden = true;
    renderSummary();
  });

  /* ---------- summary ---------- */
  function renderSummary() {
    const el = $("#summary");
    const list = chosen();
    if (!state.forWhom && !list.length) {
      el.innerHTML = `<p class="summary__empty">Your booking summary shows here as you choose.</p>`;
      return;
    }
    const d = state.dayIdx !== null ? state.days[state.dayIdx] : null;
    const when = d && state.slot !== null ? `${L.fmtDay(d)}, ${L.fmtTime(state.slot)}` : d ? `${L.fmtDay(d)}, pick a time` : "Pick a day";
    el.innerHTML = `<dl>
      <div class="summary__row"><dt>For</dt><dd>${state.forWhom ? `${L.FOR[state.forWhom]}, ${L.SECTION[section()].toLowerCase()}` : state.cat === "kids" ? "Kid, choose boy or girl" : "Not chosen"}</dd></div>
      <div class="summary__row"><dt>Services</dt><dd>${list.length ? esc(list.map(s => s.name).join(", ")) : "None yet"}</dd></div>
      <div class="summary__row"><dt>When</dt><dd>${when}</dd></div>
      <div class="summary__row summary__total"><dt>Estimated total</dt><dd>${list.length ? L.totalOf(list) : "₹0"}</dd></div>
    </dl>`;
  }

  /* ---------- sticky bar ---------- */
  let bookInView = false, doneShown = false;
  function updateBar() {
    const show = state.selected.size > 0 && !bookInView && !doneShown;
    $("#bar").hidden = !show;
    $("#fab").hidden = show;
    if (show) $("#barText").textContent = selectionText();
  }
  new IntersectionObserver(([en]) => { bookInView = en.isIntersecting; updateBar(); }, { threshold: 0.05 }).observe($("#book"));

  /* ---------- submit ---------- */
  const fName = $("#fName"), fPhone = $("#fPhone"), fNote = $("#fNote");
  try {
    const saved = JSON.parse(localStorage.getItem("loft-customer") || "null");
    if (saved) { fName.value = saved.name || ""; fPhone.value = saved.phone || ""; }
  } catch { /* storage unavailable */ }

  const normPhone = v => {
    let d = L.digits(v);
    if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
    if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
    return d;
  };
  function setErr(input, el, bad) {
    el.hidden = !bad;
    if (input) input.setAttribute("aria-invalid", bad ? "true" : "false");
    return bad;
  }
  fName.addEventListener("input", () => setErr(fName, $("#err-name"), false));
  fPhone.addEventListener("input", () => setErr(fPhone, $("#err-phone"), false));

  function bookingMessage(b) {
    return [
      `Hello ${state.s.full_name}, I've sent a booking request on your website.`,
      ``,
      `Booking number: ${b.ref}`,
      `Name: ${b.name}`,
      `For: ${L.FOR[b.forWhom]}`,
      `Day: ${L.fmtDay(b.day)}`,
      `Time: ${L.fmtTime(b.mins)}`,
      `Services: ${b.items.map(s => s.name).join(", ")}`,
      `Estimated total: ${b.total}`,
      b.note ? `Note: ${b.note}` : ""
    ].filter(x => x !== "").join("\n").replace("number: \n", "");
  }

  $("#bookForm").addEventListener("submit", async e => {
    e.preventDefault();
    $("#formError").hidden = true;
    const phone = normPhone(fPhone.value);
    const bad = [
      setErr(null, $("#err-who"), !state.forWhom) && $("#whoList input"),
      setErr(null, $("#err-services"), state.selected.size === 0) && ($("#serviceChips input") || $("#whoList input")),
      setErr(null, $("#err-time"), state.slot === null) && ($("#slotList input:not(:disabled)") || $("#dayList input:not(:disabled)")),
      setErr(fName, $("#err-name"), fName.value.trim().length < 2) && fName,
      setErr(fPhone, $("#err-phone"), !/^[6-9]\d{9}$/.test(phone)) && fPhone
    ].filter(Boolean);
    if (bad.length) {
      bad[0].focus();
      bad[0].scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }

    const btn = $("#btnSubmit");
    btn.disabled = true;
    btn.textContent = "Sending…";
    const items = chosen();
    const b = {
      name: fName.value.trim(), phone, forWhom: state.forWhom,
      day: state.days[state.dayIdx], mins: state.slot, items,
      total: L.totalOf(items), note: fNote.value.trim()
    };
    const { data, error } = await L.db.rpc("create_booking", {
      p_name: b.name, p_phone: b.phone, p_for: b.forWhom,
      p_date: L.ymd(b.day), p_time: L.hhmm(b.mins),
      p_services: items.map(s => ({ name: s.name, price: L.priceText(s) })),
      p_total: b.total, p_note: b.note
    });
    btn.disabled = false;
    btn.textContent = "Send booking request";

    if (error) {
      const msg = error.message && !/fetch|network/i.test(error.message)
        ? error.message
        : "Couldn't send your booking. Check your internet and try again, or book on WhatsApp.";
      $("#formError").textContent = msg;
      $("#formError").hidden = false;
      if (/booked/i.test(msg)) { await loadBooked(); state.slot = null; renderSlots(); }
      $("#formError").scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }

    b.ref = data;
    state.last = b;
    try { localStorage.setItem("loft-customer", JSON.stringify({ name: b.name, phone })); } catch { /* ignore */ }
    showDone();
  });

  function showDone() {
    const b = state.last;
    $("#doneRef").textContent = b.ref;
    $("#doneRecap").textContent = `${L.fmtDay(b.day)} at ${L.fmtTime(b.mins)}\n${L.FOR[b.forWhom]}: ${b.items.map(s => s.name).join(", ")}\nEstimated total ${b.total}`;
    $("#btnWaNotify").hidden = !wa();
    $("#bookForm").hidden = true;
    $("#done").hidden = false;
    doneShown = true;
    updateBar();
    $("#done").focus();
    $("#done").scrollIntoView({ block: "start", behavior: "smooth" });
  }

  $("#btnWaNotify").addEventListener("click", () => state.last && whatsapp(bookingMessage(state.last)));
  $("#btnAgain").addEventListener("click", async () => {
    state.selected.clear();
    state.slot = null;
    fNote.value = "";
    $("#done").hidden = true;
    $("#bookForm").hidden = false;
    doneShown = false;
    syncSelection();
    renderChips();
    await loadBooked();
    renderSlots();
    $("#book").scrollIntoView({ behavior: "smooth" });
  });

  $("#btnIcs").addEventListener("click", () => {
    const b = state.last;
    if (!b) return;
    const pad = n => String(n).padStart(2, "0");
    const stamp = (d, m) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(Math.floor(m / 60))}${pad(m % 60)}00`;
    const dur = Math.max(30, b.items.reduce((a, s) => a + (s.duration_min || 30), 0));
    const n = new Date();
    const utc = `${n.getUTCFullYear()}${pad(n.getUTCMonth() + 1)}${pad(n.getUTCDate())}T${pad(n.getUTCHours())}${pad(n.getUTCMinutes())}00Z`;
    const icsEsc = s => String(s).replace(/[\\;,]/g, m => "\\" + m).replace(/\n/g, "\\n");
    const ics = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//The Loft Family Salon//Booking//EN", "BEGIN:VEVENT",
      `UID:${b.ref}-${Date.now()}@theloftsalon`, `DTSTAMP:${utc}`,
      `DTSTART:${stamp(b.day, b.mins)}`, `DTEND:${stamp(b.day, b.mins + dur)}`,
      `SUMMARY:${icsEsc(`${state.s.full_name}: ${b.items.map(s => s.name).join(", ")}`)}`,
      state.s.address ? `LOCATION:${icsEsc(state.s.address)}` : "",
      `DESCRIPTION:${icsEsc(`Booking number ${b.ref}. Waiting for the salon to confirm. Estimated total ${b.total}.`)}`,
      "END:VEVENT", "END:VCALENDAR"
    ].filter(Boolean).join("\r\n");
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `the-loft-${L.ymd(b.day)}.ics` });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  });

  /* ---------- offer & sharing ---------- */
  const pageUrl = location.href.split("#")[0];
  function renderOffer() {
    $("#offer").hidden = !state.s.offer_on;
    $("#offerCondition").textContent = state.s.offer_condition || "";
  }
  function shareText() {
    const men = state.services.filter(s => s.category === "men").slice(0, 3);
    const list = men.map(s => `${s.name} ${L.priceText(s)}`).join(", ");
    return `${state.s.full_name}, Dhubri: unisex salon for men, women and kids. ${list ? list + " and more. " : ""}Book here: ${pageUrl}`;
  }
  if (navigator.share) $('[data-share="native"]').hidden = false;
  document.addEventListener("click", async e => {
    const b = e.target.closest("[data-share]");
    if (!b) return;
    const k = b.dataset.share;
    if (k === "whatsapp") L.openUrl(`https://wa.me/?text=${encodeURIComponent(shareText())}`);
    if (k === "facebook") L.openUrl(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(pageUrl)}`);
    if (k === "native") { try { await navigator.share({ title: state.s.full_name, text: shareText(), url: pageUrl }); } catch { /* cancelled */ } }
    if (k === "copy") { try { await navigator.clipboard.writeText(pageUrl); L.toast("Link copied"); } catch { L.toast(pageUrl); } }
  });

  /* ---------- visit ---------- */
  function renderVisit() {
    const s = state.s;
    $("#vAddress").textContent = s.address || "Ask us on WhatsApp for directions";
    $("#vHours").textContent = L.hoursText(s);
    const p = ph();
    $("#vPhone").innerHTML = p ? `<a href="tel:+${p.length === 10 ? "91" + p : p}">${p.length === 10 ? `${p.slice(0, 5)} ${p.slice(5)}` : "+" + p}</a>` : "Ask us on WhatsApp";
    const dir = $("#vDirections");
    const q = s.map_query || s.address;
    if (s.map_link || q) {
      dir.href = s.map_link || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
      dir.hidden = false;
    } else dir.hidden = true;
    $("#vMap").innerHTML = q
      ? `<iframe title="Map to ${esc(s.full_name)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q=${encodeURIComponent(q)}&output=embed"></iframe>`
      : "";
  }

  function addSchema() {
    const s = state.s;
    const data = {
      "@context": "https://schema.org", "@type": "BeautySalon",
      name: s.full_name, slogan: s.tagline, url: pageUrl, priceRange: "₹₹",
      address: { "@type": "PostalAddress", streetAddress: "Guru Teg Bahadur Rd, Ward No. 1, Boro Bazar", addressLocality: "Dhubri", addressRegion: "Assam", postalCode: "783301", addressCountry: "IN" },
      openingHours: `Mo-Su ${s.open_time.slice(0, 5)}-${s.close_time.slice(0, 5)}`
    };
    if (ph()) data.telephone = "+" + (ph().length === 10 ? "91" + ph() : ph());
    const tag = document.createElement("script");
    tag.type = "application/ld+json";
    tag.textContent = JSON.stringify(data);
    document.head.appendChild(tag);
  }

  /* ---------- start ---------- */
  async function start() {
    $("#year").textContent = new Date().getFullYear();
    const [settings, services] = await Promise.all([L.loadSettings(), L.loadServices()]);
    state.s = settings;
    state.services = services.map(s => ({ ...s, id: String(s.id) }));
    renderTicker();
    renderHero();
    renderOffer();
    renderBoard();
    renderDays();
    renderVisit();
    syncWho();
    renderChips();
    syncSelection();
    addSchema();
    await loadBooked();
    renderSlots();
    // keep booked times fresh while the page stays open
    setInterval(async () => { if (!doneShown) { await loadBooked(); renderSlots(); } }, 60000);
  }
  start();
})();
