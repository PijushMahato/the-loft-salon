(() => {
  "use strict";
  const S = window.SALON;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const selected = new Set();
  let lastBooking = null;

  /* ---------- helpers ---------- */
  const inr = n => "₹" + n.toLocaleString("en-IN");
  const priceOf = s => (s.max && s.max !== s.min ? `₹${s.min}–${s.max}` : inr(s.min));
  const svcById = id => S.services.find(s => s.id === id);
  const toMins = hhmm => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
  const fmtTime = mins => {
    const h = Math.floor(mins / 60), m = mins % 60;
    const ap = h >= 12 ? "pm" : "am";
    const h12 = ((h + 11) % 12) + 1;
    return `${h12}:${String(m).padStart(2, "0")} ${ap}`;
  };
  const WK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const MO = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const fmtDay = d => `${WK[d.getDay()]}, ${d.getDate()} ${MO[d.getMonth()]} ${d.getFullYear()}`;
  const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const digits = v => String(v || "").replace(/\D/g, "");

  function totals() {
    let min = 0, max = 0;
    selected.forEach(id => { const s = svcById(id); min += s.min; max += s.max || s.min; });
    return { min, max, text: min === max ? inr(min) : `₹${min}–${max}` };
  }
  function countText() {
    const n = selected.size;
    return `${n} service${n === 1 ? "" : "s"}, ${totals().text}`;
  }

  let toastTimer;
  function toast(msg, ms = 3200) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("is-on"), ms);
  }

  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } }
  };

  /* ---------- contact actions ---------- */
  const waNumber = digits(S.whatsapp);
  const phoneNumber = digits(S.phone);

  function openWhatsApp(text) {
    if (!waNumber) { toast("The salon's WhatsApp number isn't added yet."); return false; }
    const url = `https://wa.me/${waNumber}?text=${encodeURIComponent(text)}`;
    const w = window.open(url, "_blank");
    if (w) w.opener = null; else location.href = url;
    return true;
  }
  function call() {
    if (!phoneNumber) { toast("The salon's phone number isn't added yet."); return; }
    location.href = `tel:+${phoneNumber}`;
  }

  document.addEventListener("click", e => {
    const a = e.target.closest("[data-action]");
    if (!a) return;
    if (a.dataset.action === "call") call();
    if (a.dataset.action === "whatsapp") openWhatsApp(`Hello ${S.fullName}, I have a question.`);
  });

  /* ---------- rate board ---------- */
  function renderBoard() {
    const list = $("#boardList");
    list.innerHTML = S.services.map((s, i) => {
      const price = s.max && s.max !== s.min
        ? `₹${s.min}<small>–${s.max}</small>`
        : inr(s.min);
      return `<li><button type="button" class="rate" data-id="${s.id}" aria-pressed="false" style="--i:${i}">
        <span class="rate__name">${s.name}${s.note ? `<span class="rate__note">${s.note}</span>` : ""}</span>
        <span class="rate__dots" aria-hidden="true"></span>
        <span class="rate__price" aria-label="${priceOf(s).replace("–", " to ")}">${price}</span>
        <span class="rate__tick" aria-hidden="true"></span>
      </button></li>`;
    }).join("");
    list.addEventListener("click", e => {
      const b = e.target.closest(".rate");
      if (!b) return;
      toggle(b.dataset.id);
      const s = svcById(b.dataset.id);
      toast(selected.has(s.id) ? `${s.name} added` : `${s.name} removed`, 1600);
    });
  }

  function renderChips() {
    $("#serviceChips").innerHTML = S.services.map(s =>
      `<label class="chip"><input type="checkbox" value="${s.id}"><span>${s.name} <b>${priceOf(s)}</b></span></label>`
    ).join("");
    $("#serviceChips").addEventListener("change", e => {
      if (e.target.matches("input")) toggle(e.target.value, e.target.checked);
    });
  }

  function toggle(id, force) {
    const on = force === undefined ? !selected.has(id) : force;
    on ? selected.add(id) : selected.delete(id);
    if (on) $("#err-services").hidden = true;
    syncSelection();
  }

  function syncSelection() {
    $$(".rate").forEach(b => b.setAttribute("aria-pressed", selected.has(b.dataset.id)));
    $$("#serviceChips input").forEach(i => { i.checked = selected.has(i.value); });
    $("#boardTotal").textContent = selected.size ? countText() : "Nothing added yet";
    updateBar();
    renderSummary();
  }

  /* ---------- days & slots ---------- */
  const days = [];
  let chosenDay = null;
  let chosenSlot = null;

  function slotsFor(d) {
    const out = [];
    const open = toMins(S.hours.open), close = toMins(S.hours.close);
    const cutoff = Date.now() + S.leadMinutes * 60000;
    for (let t = open; t + S.slotMinutes <= close; t += S.slotMinutes) {
      const dt = new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(t / 60), t % 60);
      out.push({ mins: t, past: dt.getTime() < cutoff });
    }
    return out;
  }

  function renderDays() {
    const now = new Date();
    for (let i = 0; i < S.daysAhead; i++) {
      days.push(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i));
    }
    $("#dayList").innerHTML = days.map((d, i) => {
      const closed = S.closedDays.includes(d.getDay());
      const wk = i === 0 ? "Today" : i === 1 ? "Tomorrow" : WK[d.getDay()];
      return `<label class="day"><input type="radio" name="day" value="${i}" ${closed ? "disabled" : ""}>
        <span><span class="day__wk">${closed ? "Closed" : wk}</span><span class="day__dt">${d.getDate()} ${MO[d.getMonth()]}</span></span></label>`;
    }).join("");
    $("#dayList").addEventListener("change", e => { if (e.target.name === "day") pickDay(+e.target.value); });

    const first = days.findIndex(d => !S.closedDays.includes(d.getDay()) && slotsFor(d).some(s => !s.past));
    if (first >= 0) {
      $(`#dayList input[value="${first}"]`).checked = true;
      pickDay(first);
    }
  }

  function pickDay(i) {
    chosenDay = i;
    chosenSlot = null;
    renderSlots();
    renderSummary();
  }

  function renderSlots() {
    const box = $("#slotList");
    const d = days[chosenDay];
    const slots = slotsFor(d);
    if (!slots.some(s => !s.past)) {
      box.innerHTML = `<p class="slots-empty">No more slots today. Pick another day.</p>`;
      return;
    }
    const groups = [
      ["Morning", s => s.mins < 720],
      ["Afternoon", s => s.mins >= 720 && s.mins < 1020],
      ["Evening", s => s.mins >= 1020]
    ];
    box.innerHTML = groups.map(([label, test]) => {
      const g = slots.filter(test);
      if (!g.length || g.every(s => s.past)) return "";
      return `<div class="slotgroup"><h3 class="slotgroup__title">${label}</h3><div class="slots" role="radiogroup" aria-label="${label}">${
        g.map(s => `<label class="slot"><input type="radio" name="slot" value="${s.mins}" ${s.past ? "disabled" : ""}><span>${fmtTime(s.mins)}</span></label>`).join("")
      }</div></div>`;
    }).join("");
  }

  $("#slotList").addEventListener("change", e => {
    if (e.target.name !== "slot") return;
    chosenSlot = +e.target.value;
    $("#err-time").hidden = true;
    renderSummary();
  });

  /* ---------- summary ---------- */
  function renderSummary() {
    const el = $("#summary");
    if (!selected.size && chosenSlot === null) {
      el.innerHTML = `<p class="summary__empty">Your booking summary shows here once you pick services and a time.</p>`;
      return;
    }
    const names = [...selected].map(id => svcById(id).name).join(", ") || "None yet";
    const when = chosenDay !== null && chosenSlot !== null
      ? `${fmtDay(days[chosenDay])}, ${fmtTime(chosenSlot)}`
      : chosenDay !== null ? `${fmtDay(days[chosenDay])}, pick a time` : "Pick a day";
    el.innerHTML = `<dl>
      <div class="summary__row"><dt>Services</dt><dd>${names}</dd></div>
      <div class="summary__row"><dt>When</dt><dd>${when}</dd></div>
      <div class="summary__row summary__total"><dt>Estimated total</dt><dd>${selected.size ? totals().text : "₹0"}</dd></div>
    </dl>`;
  }

  /* ---------- sticky bar ---------- */
  let bookInView = false;
  let doneShown = false;
  function updateBar() {
    const show = selected.size > 0 && !bookInView && !doneShown;
    $("#bar").hidden = !show;
    $("#fab").hidden = show;
    if (show) $("#barText").textContent = countText();
  }
  new IntersectionObserver(([entry]) => {
    bookInView = entry.isIntersecting;
    updateBar();
  }, { threshold: 0.05 }).observe($("#book"));

  /* ---------- form ---------- */
  const fName = $("#fName"), fPhone = $("#fPhone"), fNote = $("#fNote");
  const saved = store.get("loft-customer");
  if (saved) { fName.value = saved.name || ""; fPhone.value = saved.phone || ""; }

  function normalisePhone(v) {
    let d = digits(v);
    if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
    if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
    return d;
  }

  function setErr(input, errEl, bad) {
    errEl.hidden = !bad;
    if (input) input.setAttribute("aria-invalid", bad ? "true" : "false");
    return bad;
  }

  fName.addEventListener("input", () => setErr(fName, $("#err-name"), false));
  fPhone.addEventListener("input", () => setErr(fPhone, $("#err-phone"), false));

  $("#bookForm").addEventListener("submit", e => {
    e.preventDefault();
    const phone = normalisePhone(fPhone.value);
    const problems = [
      setErr(null, $("#err-services"), selected.size === 0) && $("#serviceChips input"),
      setErr(null, $("#err-time"), chosenSlot === null) && ($("#slotList input:not(:disabled)") || $("#dayList input:not(:disabled)")),
      setErr(fName, $("#err-name"), fName.value.trim().length < 2) && fName,
      setErr(fPhone, $("#err-phone"), !/^[6-9]\d{9}$/.test(phone)) && fPhone
    ].filter(Boolean);
    if (problems.length) {
      problems[0].focus({ preventScroll: false });
      problems[0].scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }

    const day = days[chosenDay];
    const items = [...selected].map(svcById);
    const t = totals();
    const lines = [
      `Hello ${S.fullName}, I'd like to book a slot.`,
      ``,
      `Name: ${fName.value.trim()}`,
      `Phone: ${phone}`,
      `Day: ${fmtDay(day)}`,
      `Time: ${fmtTime(chosenSlot)}`,
      `Services: ${items.map(s => `${s.name} (${priceOf(s)})`).join(", ")}`,
      `Estimated total: ${t.text}`
    ];
    if (fNote.value.trim()) lines.push(`Note: ${fNote.value.trim()}`);
    const message = lines.join("\n");

    if (!openWhatsApp(message)) return;

    store.set("loft-customer", { name: fName.value.trim(), phone });
    lastBooking = { day, mins: chosenSlot, items, total: t.text, message };
    showDone();
  });

  function showDone() {
    const b = lastBooking;
    $("#doneRecap").textContent =
      `${fmtDay(b.day)} at ${fmtTime(b.mins)}\n${b.items.map(s => s.name).join(", ")}\nEstimated total ${b.total}`;
    $("#bookForm").hidden = true;
    $("#done").hidden = false;
    doneShown = true;
    updateBar();
    $("#done").focus();
  }

  $("#btnResend").addEventListener("click", () => lastBooking && openWhatsApp(lastBooking.message));
  $("#btnAgain").addEventListener("click", () => {
    selected.clear();
    fNote.value = "";
    $("#done").hidden = true;
    $("#bookForm").hidden = false;
    doneShown = false;
    const sel = $("#slotList input:checked");
    if (sel) sel.checked = false;
    chosenSlot = null;
    syncSelection();
    $("#book").scrollIntoView({ behavior: "smooth" });
  });

  $("#btnIcs").addEventListener("click", () => {
    if (!lastBooking) return;
    const b = lastBooking;
    const pad = n => String(n).padStart(2, "0");
    const stamp = (d, mins) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(Math.floor(mins / 60))}${pad(mins % 60)}00`;
    const dur = Math.max(30, b.items.reduce((a, s) => a + (s.duration || 30), 0));
    const now = new Date();
    const utc = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}00Z`;
    const esc = s => String(s).replace(/[\\;,]/g, m => "\\" + m).replace(/\n/g, "\\n");
    const ics = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//The Loft Family Salon//Booking//EN", "BEGIN:VEVENT",
      `UID:${Date.now()}@theloftsalon`,
      `DTSTAMP:${utc}`,
      `DTSTART:${stamp(b.day, b.mins)}`,
      `DTEND:${stamp(b.day, b.mins + dur)}`,
      `SUMMARY:${esc(`${S.fullName}: ${b.items.map(s => s.name).join(", ")}`)}`,
      S.address ? `LOCATION:${esc(S.address)}` : "",
      `DESCRIPTION:${esc(`Booked on WhatsApp. Estimated total ${b.total}.`)}`,
      "END:VEVENT", "END:VCALENDAR"
    ].filter(Boolean).join("\r\n");
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `the-loft-${ymd(b.day)}.ics` });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  });

  /* ---------- share the offer ---------- */
  const pageUrl = location.href.split("#")[0];
  const shareText = `${S.fullName} offer: Hair cut ₹150, Beard trim ₹80–100, Facial ₹500, Head massage ₹200 and more. Book here: ${pageUrl}`;
  if (navigator.share) $('[data-share="native"]').hidden = false;

  document.addEventListener("click", async e => {
    const b = e.target.closest("[data-share]");
    if (!b) return;
    const kind = b.dataset.share;
    if (kind === "whatsapp") window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, "_blank", "noopener");
    if (kind === "facebook") window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(pageUrl)}`, "_blank", "noopener");
    if (kind === "native") {
      try { await navigator.share({ title: S.fullName, text: shareText, url: pageUrl }); } catch { /* cancelled */ }
    }
    if (kind === "copy") {
      try { await navigator.clipboard.writeText(pageUrl); toast("Link copied"); }
      catch { toast(pageUrl); }
    }
  });

  /* ---------- visit section ---------- */
  function renderVisit() {
    $("#vAddress").textContent = S.address || "Ask us on WhatsApp for directions";
    const closed = S.closedDays.map(d => ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d]);
    $("#vHours").textContent = `${closed.length ? "Every day except " + closed.join(", ") : "Every day"}, ${fmtTime(toMins(S.hours.open))} to ${fmtTime(toMins(S.hours.close))}`;
    $("#vPhone").innerHTML = phoneNumber
      ? `<a href="tel:+${phoneNumber}">+${phoneNumber.replace(/^91(\d{5})(\d{5})$/, "91 $1 $2")}</a>`
      : "Number coming soon";
    const q = S.mapQuery || S.address;
    const dir = $("#vDirections");
    if (q) {
      dir.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
      $("#vMap").innerHTML = `<iframe title="Map to ${S.fullName}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q=${encodeURIComponent(q)}&output=embed"></iframe>`;
    } else {
      dir.hidden = true;
    }
  }

  /* ---------- structured data for Google ---------- */
  function addSchema() {
    const data = {
      "@context": "https://schema.org",
      "@type": "HairSalon",
      name: S.fullName,
      slogan: S.tagline,
      url: pageUrl,
      priceRange: "₹80–₹500",
      openingHours: `Mo-Su ${S.hours.open}-${S.hours.close}`,
      makesOffer: S.services.map(s => ({
        "@type": "Offer", name: s.name, priceCurrency: "INR",
        ...(s.max && s.max !== s.min
          ? { priceSpecification: { "@type": "PriceSpecification", minPrice: s.min, maxPrice: s.max, priceCurrency: "INR" } }
          : { price: s.min })
      }))
    };
    if (phoneNumber) data.telephone = "+" + phoneNumber;
    if (S.address) data.address = S.address;
    const tag = document.createElement("script");
    tag.type = "application/ld+json";
    tag.textContent = JSON.stringify(data);
    document.head.appendChild(tag);
  }

  /* ---------- top bar shadow ---------- */
  const topbar = $("#topbar");
  addEventListener("scroll", () => topbar.classList.toggle("is-scrolled", scrollY > 8), { passive: true });

  /* ---------- go ---------- */
  $("#year").textContent = new Date().getFullYear();
  renderBoard();
  renderChips();
  renderDays();
  renderVisit();
  syncSelection();
  addSchema();
})();
