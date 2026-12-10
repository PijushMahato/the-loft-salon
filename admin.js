(() => {
  "use strict";
  const L = window.Loft;
  const db = L.db;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = L.esc;
  const siteUrl = location.href.replace(/admin\.html.*$/, "").split("#")[0];

  const st = {
    user: null,
    settings: null,
    services: [],
    bookings: [],
    filter: "new",
    svcCat: "men",
    editing: null,
    channel: null,
    pollTimer: null
  };

  /* ================= auth ================= */
  function showLogin(msg) {
    $("#app").hidden = true;
    $("#login").hidden = false;
    $("#lError").hidden = !msg;
    if (msg) $("#lError").textContent = msg;
    stopLive();
  }

  async function enter(user) {
    const { data: ok, error } = await db.rpc("is_admin");
    if (error || !ok) {
      await db.auth.signOut();
      showLogin("This account isn't allowed to manage the salon.");
      return;
    }
    st.user = user;
    $("#acctEmail").textContent = user.email;
    $("#login").hidden = true;
    $("#app").hidden = false;
    await Promise.all([loadSettings(), loadServices(), loadBookings()]);
    startLive();
  }

  $("#lShow").addEventListener("click", () => {
    const i = $("#lPass");
    const show = i.type === "password";
    i.type = show ? "text" : "password";
    $("#lShow").textContent = show ? "Hide" : "Show";
    $("#lShow").setAttribute("aria-label", show ? "Hide password" : "Show password");
  });

  $("#loginForm").addEventListener("submit", async e => {
    e.preventDefault();
    const email = $("#lEmail").value.trim(), password = $("#lPass").value;
    if (!email || !password) { showLogin("Enter your email and password."); return; }
    const btn = $("#lSubmit");
    btn.disabled = true; btn.textContent = "Signing in…";
    const { data, error } = await db.auth.signInWithPassword({ email, password });
    btn.disabled = false; btn.textContent = "Sign in";
    if (error) {
      showLogin(/invalid/i.test(error.message) ? "Wrong email or password." : `Couldn't sign in: ${error.message}`);
      return;
    }
    $("#lPass").value = "";
    enter(data.user);
  });

  $("#btnSignOut").addEventListener("click", async () => {
    await db.auth.signOut();
    showLogin();
  });

  $("#pwForm").addEventListener("submit", async e => {
    e.preventDefault();
    const a = $("#pw1").value, b = $("#pw2").value, err = $("#pwError");
    err.hidden = true;
    if (a.length < 8) { err.textContent = "Use at least 8 characters."; err.hidden = false; return; }
    if (a !== b) { err.textContent = "The two passwords don't match."; err.hidden = false; return; }
    const { error } = await db.auth.updateUser({ password: a });
    if (error) { err.textContent = `Couldn't change the password: ${error.message}`; err.hidden = false; return; }
    $("#pw1").value = $("#pw2").value = "";
    L.toast("Password changed");
  });

  /* ================= navigation ================= */
  function openTab(name) {
    $$(".anav__btn").forEach(b => b.dataset.tab === name ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
    ["bookings", "services", "settings", "account"].forEach(t => { $(`#tab-${t}`).hidden = t !== name; });
    scrollTo({ top: 0 });
    try { sessionStorage.setItem("loft-tab", name); } catch { /* ignore */ }
  }
  $("#anav").addEventListener("click", e => {
    const b = e.target.closest(".anav__btn");
    if (b) openTab(b.dataset.tab);
  });

  function segSelect(group, attr, value) {
    $$(`#${group} .seg__btn`).forEach(b => b.setAttribute("aria-selected", b.dataset[attr] === value));
  }

  /* ================= bookings ================= */
  async function loadBookings() {
    const from = L.ymd(L.addDays(L.today(), -45));
    const { data, error } = await db.from("bookings").select("*")
      .gte("booking_date", from)
      .order("booking_date", { ascending: true }).order("slot_time", { ascending: true })
      .limit(1000);
    if (error) { $("#bkList").innerHTML = `<p class="empty">Couldn't load bookings. ${esc(error.message)}</p>`; return; }
    st.bookings = data;
    renderBookings();
  }

  const isPast = b => L.parseYmd(b.booking_date) < L.today();
  const groups = {
    new: b => b.status === "pending",
    upcoming: b => b.status === "confirmed" && !isPast(b),
    past: b => b.status === "done" || b.status === "cancelled" || (b.status === "confirmed" && isPast(b))
  };

  function confirmedAt(b) {
    return st.bookings.filter(x => x.id !== b.id && x.status === "confirmed" && x.booking_date === b.booking_date
      && x.slot_time === b.slot_time && x.section === b.section).length;
  }
  const cap = sec => (sec === "gents" ? st.settings?.gents_chairs : st.settings?.ladies_chairs) || 1;

  function renderBookings() {
    const nNew = st.bookings.filter(groups.new).length;
    const nUp = st.bookings.filter(groups.upcoming).length;
    $("#cntNew").textContent = nNew || "";
    $("#cntUp").textContent = nUp || "";
    $("#navBadge").textContent = nNew;
    $("#navBadge").hidden = !nNew;
    document.title = (nNew ? `(${nNew}) ` : "") + "Admin | The Loft Family Salon";
    segSelect("bkFilter", "f", st.filter);

    let list = st.bookings.filter(groups[st.filter]);
    if (st.filter === "past") list = list.slice().reverse().slice(0, 150);
    if (!list.length) {
      $("#bkList").innerHTML = `<p class="empty">${{
        new: "No new booking requests. New ones appear here straight away.",
        upcoming: "No confirmed bookings coming up.",
        past: "No past bookings in the last 45 days."
      }[st.filter]}</p>`;
      return;
    }
    let lastDay = "";
    $("#bkList").innerHTML = list.map(b => {
      const d = L.parseYmd(b.booking_date);
      const isToday = b.booking_date === L.ymd(L.today());
      const head = b.booking_date !== lastDay
        ? `<h2 class="bkday">${isToday ? "Today, " : b.booking_date === L.ymd(L.addDays(L.today(), 1)) ? "Tomorrow, " : ""}${L.fmtDay(d)}</h2>` : "";
      lastDay = b.booking_date;
      return head + bookingCard(b);
    }).join("");
  }

  function bookingCard(b) {
    const mins = L.toMins(b.slot_time);
    const svcs = (b.services || []).map(s => esc(s.name)).join(", ") || "No services listed";
    const clash = b.status === "pending" && confirmedAt(b) >= cap(b.section);
    const statusLabel = { pending: "Waiting", confirmed: "Confirmed", done: "Done", cancelled: "Cancelled" }[b.status];
    const actions = {
      pending: `<button class="btn btn--crimson btn--sm" data-act="confirm">Confirm</button><button class="btn btn--line btn--sm" data-act="decline">Decline</button>`,
      confirmed: isPast(b)
        ? `<button class="btn btn--line btn--sm" data-act="done">Mark done</button>`
        : `<button class="btn btn--line btn--sm" data-act="done">Mark done</button><button class="btn btn--line btn--sm" data-act="cancel">Cancel</button>`,
      done: `<button class="btn btn--line btn--sm" data-act="delete">Delete</button>`,
      cancelled: `<button class="btn btn--line btn--sm" data-act="reopen">Reopen</button><button class="btn btn--line btn--sm" data-act="delete">Delete</button>`
    }[b.status];
    const contact = b.phone
      ? `<button class="btn btn--wa btn--sm" data-act="wa">WhatsApp</button><a class="btn btn--line btn--sm" href="tel:+91${esc(b.phone)}">Call</a>` : "";
    return `<article class="bk bk--${b.section} bk--${b.status}" data-id="${b.id}">
      <div class="bk__time"><b>${L.fmtTime(mins)}</b><span class="pill pill--${b.status}">${statusLabel}</span></div>
      <div class="bk__main">
        <p class="bk__name">${esc(b.customer_name)} <span class="who who--${b.section}">${L.FOR[b.for_whom]}, ${L.SECTION[b.section].toLowerCase()}</span></p>
        <p class="bk__svc">${svcs}${b.total_text ? ` <span class="bk__total">${esc(b.total_text)}</span>` : ""}</p>
        ${b.note ? `<p class="bk__note">“${esc(b.note)}”</p>` : ""}
        <p class="bk__meta">${b.phone ? `${esc(b.phone.slice(0, 5))} ${esc(b.phone.slice(5))}` : "No phone"}<span>Booking ${esc(b.ref)}</span><span>${b.source === "admin" ? "Added by staff" : "From website"}</span></p>
        ${clash ? `<p class="bk__warn">This time already has ${confirmedAt(b)} confirmed ${b.section} booking${confirmedAt(b) > 1 ? "s" : ""} and only ${cap(b.section)} chair${cap(b.section) > 1 ? "s" : ""}.</p>` : ""}
        <div class="bk__actions">${actions}${contact}</div>
      </div>
    </article>`;
  }

  async function setStatus(b, status) {
    const { error } = await db.from("bookings").update({ status }).eq("id", b.id);
    if (error) { L.toast(`Couldn't update: ${error.message}`); return false; }
    b.status = status;
    renderBookings();
    return true;
  }

  function customerMessage(b) {
    const d = L.parseYmd(b.booking_date), t = L.fmtTime(L.toMins(b.slot_time));
    const name = st.settings?.full_name || "The Loft Family Salon";
    const svcs = (b.services || []).map(s => s.name).join(", ");
    if (b.status === "confirmed") return `Hello ${b.customer_name}, your booking at ${name} is confirmed.\n\nDay: ${L.fmtDay(d)}\nTime: ${t}\nServices: ${svcs}\nBooking number: ${b.ref}\n\nSee you soon!`;
    if (b.status === "cancelled") return `Hello ${b.customer_name}, sorry, we can't take your booking ${b.ref} for ${L.fmtDay(d)} at ${t}. Please pick another time here: ${siteUrl}`;
    return `Hello ${b.customer_name}, this is ${name} about your booking ${b.ref} for ${L.fmtDay(d)} at ${t}.`;
  }

  $("#bkList").addEventListener("click", async e => {
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const card = btn.closest(".bk");
    const b = st.bookings.find(x => x.id === card.dataset.id);
    if (!b) return;
    const act = btn.dataset.act;
    if (act === "wa") { L.openUrl(L.waUrl(b.phone, customerMessage(b))); return; }
    if (act === "confirm") {
      const n = confirmedAt(b);
      if (n >= cap(b.section) && !confirm(`This time already has ${n} confirmed ${b.section} booking(s). Confirm anyway?`)) return;
      if (await setStatus(b, "confirmed")) L.toast("Confirmed. It now shows as booked on the website. Tap WhatsApp to tell the customer.", 4500);
    }
    if (act === "decline" && confirm(`Decline ${b.customer_name}'s booking?`)) {
      if (await setStatus(b, "cancelled")) L.toast("Declined. Tap WhatsApp in the Past list to tell the customer.", 4000);
    }
    if (act === "cancel" && confirm(`Cancel ${b.customer_name}'s confirmed booking? The time becomes free on the website.`)) {
      if (await setStatus(b, "cancelled")) L.toast("Cancelled. The time is free again.");
    }
    if (act === "done") { if (await setStatus(b, "done")) L.toast("Marked as done"); }
    if (act === "reopen") { if (await setStatus(b, "pending")) L.toast("Moved back to New"); }
    if (act === "delete" && confirm("Delete this booking for good?")) {
      const { error } = await db.from("bookings").delete().eq("id", b.id);
      if (error) { L.toast(`Couldn't delete: ${error.message}`); return; }
      st.bookings = st.bookings.filter(x => x.id !== b.id);
      renderBookings();
      L.toast("Deleted");
    }
  });

  $("#bkFilter").addEventListener("click", e => {
    const b = e.target.closest(".seg__btn");
    if (!b) return;
    st.filter = b.dataset.f;
    renderBookings();
  });

  /* ---------- live updates ---------- */
  function beep() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.18].forEach(t => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(0.12, ctx.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.15);
        o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.16);
      });
      if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
    } catch { /* sound not allowed */ }
  }
  function startLive() {
    stopLive();
    st.channel = db.channel("bookings-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, payload => {
        if (payload.eventType === "INSERT" && payload.new?.source === "website") {
          L.toast(`New booking from ${payload.new.customer_name}`, 5000);
          beep();
        }
        loadBookings();
      })
      .subscribe();
    st.pollTimer = setInterval(loadBookings, 60000);
  }
  function stopLive() {
    if (st.channel) { db.removeChannel(st.channel); st.channel = null; }
    clearInterval(st.pollTimer);
  }

  /* ---------- add booking dialog ---------- */
  function fillTimes() {
    const f = $("#bkForm");
    const d = f.booking_date.value ? L.parseYmd(f.booking_date.value) : L.today();
    const slots = L.slotsFor(d, st.settings);
    f.slot_time.innerHTML = slots.map(x => `<option value="${L.hhmm(x.mins)}">${L.fmtTime(x.mins)}</option>`).join("");
    const firstFree = slots.find(x => !x.past);
    if (firstFree) f.slot_time.value = L.hhmm(firstFree.mins);
  }
  function fillBkServices() {
    const f = $("#bkForm");
    const cat = { man: "men", woman: "women", boy: "kids", girl: "kids" }[f.for_whom.value];
    $("#bkSvc").innerHTML = st.services.filter(s => s.category === cat).map(s =>
      `<label class="pick"><input type="checkbox" value="${s.id}"><span>${esc(s.name)} <b>${esc(L.priceText(s))}</b></span></label>`).join("")
      || `<p class="hint">No services for this group yet.</p>`;
  }
  $("#btnAddBooking").addEventListener("click", () => {
    const f = $("#bkForm");
    f.reset();
    f.booking_date.value = L.ymd(L.today());
    $("#bkError").hidden = true;
    fillTimes(); fillBkServices();
    $("#dlgBooking").showModal();
  });
  $("#bkForm").booking_date.addEventListener("change", fillTimes);
  $("#bkForm").for_whom.addEventListener("change", fillBkServices);
  $("#bkForm").addEventListener("submit", async e => {
    e.preventDefault();
    const f = e.target, err = $("#bkError");
    err.hidden = true;
    const phone = L.digits(f.phone.value).replace(/^91(?=\d{10}$)/, "");
    const ids = $$("#bkSvc input:checked").map(i => i.value);
    const items = st.services.filter(s => ids.includes(String(s.id)));
    const problem = !f.customer_name.value.trim() ? "Enter the customer's name."
      : phone && !/^[6-9]\d{9}$/.test(phone) ? "Enter a 10-digit mobile number, or leave it empty."
      : !f.booking_date.value || !f.slot_time.value ? "Choose a day and time." : "";
    if (problem) { err.textContent = problem; err.hidden = false; return; }
    const { error } = await db.from("bookings").insert({
      customer_name: f.customer_name.value.trim(), phone, for_whom: f.for_whom.value,
      booking_date: f.booking_date.value, slot_time: f.slot_time.value,
      services: items.map(s => ({ name: s.name, price: L.priceText(s) })),
      total_text: items.length ? L.totalOf(items) : "", note: f.note.value.trim(),
      source: "admin", status: f.confirmed.checked ? "confirmed" : "pending"
    });
    if (error) { err.textContent = `Couldn't add: ${error.message}`; err.hidden = false; return; }
    $("#dlgBooking").close();
    st.filter = f.confirmed.checked ? "upcoming" : "new";
    await loadBookings();
    L.toast("Booking added");
  });

  /* ================= services ================= */
  async function loadServices() {
    st.services = await L.loadServices(true);
    renderServices();
  }
  const inCat = c => st.services.filter(s => s.category === c).sort((a, b) => a.sort - b.sort || a.created_at.localeCompare(b.created_at));

  function renderServices() {
    segSelect("svcFilter", "c", st.svcCat);
    const list = inCat(st.svcCat);
    $("#svcList").innerHTML = list.length ? list.map((s, i) => `
      <li class="svc${s.active ? "" : " svc--off"}" data-id="${s.id}">
        <div class="svc__info">
          <p class="svc__name">${esc(s.name)}${s.active ? "" : ' <span class="pill pill--cancelled">Hidden</span>'}</p>
          <p class="svc__meta"><b>${esc(L.priceText(s))}</b><span>${s.duration_min} min</span>${s.note ? `<span>${esc(s.note)}</span>` : ""}</p>
        </div>
        <div class="svc__tools">
          <button class="iconbtn" data-sact="up" aria-label="Move ${esc(s.name)} up" ${i === 0 ? "disabled" : ""}><svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
          <button class="iconbtn" data-sact="down" aria-label="Move ${esc(s.name)} down" ${i === list.length - 1 ? "disabled" : ""}><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
          <button class="btn btn--line btn--sm" data-sact="edit">Edit</button>
        </div>
      </li>`).join("") : `<li class="empty">No ${L.CATS[st.svcCat].toLowerCase()} services yet. Tap "Add service".</li>`;
  }

  $("#svcFilter").addEventListener("click", e => {
    const b = e.target.closest(".seg__btn");
    if (!b) return;
    st.svcCat = b.dataset.c;
    renderServices();
  });

  $("#svcList").addEventListener("click", async e => {
    const btn = e.target.closest("[data-sact]");
    if (!btn) return;
    const id = btn.closest(".svc").dataset.id;
    const act = btn.dataset.sact;
    if (act === "edit") { openServiceDialog(st.services.find(s => s.id === id)); return; }
    const list = inCat(st.svcCat);
    const i = list.findIndex(s => s.id === id), j = act === "up" ? i - 1 : i + 1;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    const changes = list.map((s, k) => ({ s, sort: k + 1 })).filter(x => x.s.sort !== x.sort);
    changes.forEach(x => { x.s.sort = x.sort; });
    renderServices();
    const results = await Promise.all(changes.map(x => db.from("services").update({ sort: x.sort }).eq("id", x.s.id)));
    if (results.some(r => r.error)) { L.toast("Couldn't save the new order. Try again."); loadServices(); }
  });

  function openServiceDialog(s) {
    const f = $("#svcForm");
    st.editing = s || null;
    f.reset();
    $("#svcTitle").textContent = s ? "Edit service" : "Add service";
    $("#svcDelete").hidden = !s;
    $("#svcError").hidden = true;
    f.category.value = s ? s.category : st.svcCat;
    f.name.value = s ? s.name : "";
    f.price_min.value = s ? s.price_min : "";
    f.price_max.value = s && s.price_max != null ? s.price_max : "";
    f.from_price.checked = s ? s.from_price : false;
    f.duration_min.value = String(s ? s.duration_min : 30);
    if (!f.duration_min.value) f.duration_min.value = "30";
    f.note.value = s ? s.note : "";
    f.active.checked = s ? s.active : true;
    $("#dlgService").showModal();
    f.name.focus();
  }
  $("#btnAddService").addEventListener("click", () => openServiceDialog(null));

  $("#svcForm").addEventListener("submit", async e => {
    e.preventDefault();
    const f = e.target, err = $("#svcError");
    err.hidden = true;
    const min = parseInt(f.price_min.value, 10);
    const max = f.price_max.value === "" ? null : parseInt(f.price_max.value, 10);
    const problem = !f.name.value.trim() ? "Enter the service name."
      : isNaN(min) || min < 0 ? "Enter the price."
      : max !== null && max < min ? "\"Up to\" price must be more than the price." : "";
    if (problem) { err.textContent = problem; err.hidden = false; return; }
    const row = {
      category: f.category.value, name: f.name.value.trim(),
      price_min: min, price_max: max === min ? null : max, from_price: f.from_price.checked,
      duration_min: parseInt(f.duration_min.value, 10) || 30, note: f.note.value.trim(), active: f.active.checked
    };
    let res;
    if (st.editing) res = await db.from("services").update(row).eq("id", st.editing.id);
    else {
      row.sort = inCat(row.category).length + 1;
      res = await db.from("services").insert(row);
    }
    if (res.error) { err.textContent = `Couldn't save: ${res.error.message}`; err.hidden = false; return; }
    $("#dlgService").close();
    st.svcCat = row.category;
    await loadServices();
    L.toast(st.editing ? "Service updated" : "Service added");
  });

  $("#svcDelete").addEventListener("click", async () => {
    const s = st.editing;
    if (!s || !confirm(`Delete "${s.name}" for good? To keep it but take it off the website, untick "Show on the website" instead.`)) return;
    const { error } = await db.from("services").delete().eq("id", s.id);
    if (error) { $("#svcError").textContent = `Couldn't delete: ${error.message}`; $("#svcError").hidden = false; return; }
    $("#dlgService").close();
    await loadServices();
    L.toast("Service deleted");
  });

  /* ================= settings ================= */
  const setForm = $("#setForm");
  $("#closedDays").innerHTML = L.WK_LONG.map((d, i) =>
    `<label class="daychip"><input type="checkbox" value="${i}"><span>${d.slice(0, 3)}</span></label>`).join("");

  async function loadSettings() {
    const { data, error } = await db.from("settings").select("*").eq("id", 1).single();
    if (error) { L.toast(`Couldn't load settings: ${error.message}`); return; }
    st.settings = data;
    const f = setForm;
    ["whatsapp", "phone", "address", "map_link", "map_query", "offer_text", "offer_condition", "full_name", "tagline"]
      .forEach(k => { f[k].value = data[k] || ""; });
    f.open_time.value = data.open_time.slice(0, 5);
    f.close_time.value = data.close_time.slice(0, 5);
    f.slot_minutes.value = String(data.slot_minutes);
    if (!f.slot_minutes.value) f.slot_minutes.add(new Option(`${data.slot_minutes} minutes`, data.slot_minutes, true, true));
    f.days_ahead.value = String(data.days_ahead);
    if (!f.days_ahead.value) f.days_ahead.add(new Option(`${data.days_ahead} days ahead`, data.days_ahead, true, true));
    f.gents_chairs.value = data.gents_chairs;
    f.ladies_chairs.value = data.ladies_chairs;
    f.offer_on.checked = data.offer_on;
    $$("#closedDays input").forEach(i => { i.checked = (data.closed_days || []).includes(+i.value); });
    renderPreview();
    markSaved(true);
  }

  function renderPreview() {
    const lines = setForm.offer_text.value.split("\n").map(x => x.trim()).filter(Boolean);
    const html = lines.map(l => `<span>${esc(l)}</span>`).join("");
    $("#offerPreview").innerHTML = html + html;
    $(".preview").classList.toggle("is-off", !setForm.offer_on.checked);
  }
  function markSaved(saved) {
    $("#setState").textContent = saved ? "All changes saved" : "You have unsaved changes";
    $("#setState").classList.toggle("is-dirty", !saved);
  }
  setForm.addEventListener("input", () => { markSaved(false); renderPreview(); });
  setForm.addEventListener("change", () => { markSaved(false); renderPreview(); });

  setForm.addEventListener("submit", async e => {
    e.preventDefault();
    const f = setForm;
    const clean = v => L.digits(v).replace(/^0+/, "");
    const wa = clean(f.whatsapp.value), ph = clean(f.phone.value);
    const problems = [];
    if (wa && !(wa.length === 10 || (wa.length === 12 && wa.startsWith("91")))) problems.push("WhatsApp number should be 10 digits.");
    if (ph && !(ph.length === 10 || (ph.length === 12 && ph.startsWith("91")) || ph.length === 11)) problems.push("Phone number looks wrong.");
    if (!f.open_time.value || !f.close_time.value || f.close_time.value <= f.open_time.value) problems.push("Closing time must be after opening time.");
    const g = parseInt(f.gents_chairs.value, 10), l = parseInt(f.ladies_chairs.value, 10);
    if (!(g >= 1 && g <= 20) || !(l >= 1 && l <= 20)) problems.push("Chairs must be between 1 and 20.");
    if (!f.full_name.value.trim()) problems.push("Enter the salon name.");
    if (problems.length) { L.toast(problems[0], 4000); return; }

    const row = {
      whatsapp: wa.length === 12 ? wa.slice(2) : wa,
      phone: ph.length === 12 ? ph.slice(2) : ph,
      address: f.address.value.trim(), map_link: f.map_link.value.trim(), map_query: f.map_query.value.trim(),
      open_time: f.open_time.value, close_time: f.close_time.value,
      closed_days: $$("#closedDays input:checked").map(i => +i.value),
      slot_minutes: +f.slot_minutes.value, days_ahead: +f.days_ahead.value,
      gents_chairs: g, ladies_chairs: l,
      offer_on: f.offer_on.checked, offer_text: f.offer_text.value.trim(), offer_condition: f.offer_condition.value.trim(),
      full_name: f.full_name.value.trim(), tagline: f.tagline.value.trim()
    };
    const btn = $("#setSave");
    btn.disabled = true; btn.textContent = "Saving…";
    const { error } = await db.from("settings").update(row).eq("id", 1);
    btn.disabled = false; btn.textContent = "Save settings";
    if (error) { L.toast(`Couldn't save: ${error.message}`, 5000); return; }
    await loadSettings();
    L.toast("Settings saved. The website shows them now.");
  });

  /* ================= dialogs ================= */
  $$("dialog [data-close]").forEach(b => b.addEventListener("click", () => b.closest("dialog").close()));
  $$("dialog").forEach(d => d.addEventListener("click", e => { if (e.target === d) d.close(); }));

  /* ================= start ================= */
  async function start() {
    try { const t = sessionStorage.getItem("loft-tab"); if (t) openTab(t); } catch { /* ignore */ }
    const { data } = await db.auth.getSession();
    if (data.session) enter(data.session.user);
    else showLogin();
    db.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") showLogin(); });
  }
  start();
})();
