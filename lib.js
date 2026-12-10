/* Shared helpers for the site and the admin panel */
window.Loft = (() => {
  "use strict";
  const C = window.LOFT_CONFIG;
  const db = window.supabase.createClient(C.supabaseUrl, C.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: "loft-auth" }
  });

  const WK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const WK_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const MO = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const CATS = { men: "Men", women: "Women", kids: "Kids" };
  const FOR = { man: "Man", woman: "Woman", boy: "Boy", girl: "Girl" };
  const SECTION = { gents: "Gents chair", ladies: "Ladies chair" };

  const num = n => Number(n).toLocaleString("en-IN");
  const inr = n => "₹" + num(n);

  function priceText(s) {
    if (s.from_price) return "from " + inr(s.price_min);
    if (s.price_max != null && s.price_max !== s.price_min) return `₹${num(s.price_min)}–${num(s.price_max)}`;
    return inr(s.price_min);
  }
  function totalOf(list) {
    let min = 0, max = 0, from = false;
    list.forEach(s => {
      min += s.price_min;
      max += s.price_max != null ? s.price_max : s.price_min;
      if (s.from_price) from = true;
    });
    if (from) return "from " + inr(min);
    return min === max ? inr(min) : `₹${num(min)}–${num(max)}`;
  }

  const toMins = t => { const [h, m] = String(t).split(":").map(Number); return h * 60 + (m || 0); };
  const hhmm = mins => `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
  function fmtTime(mins) {
    const h = Math.floor(mins / 60), m = mins % 60;
    return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h >= 12 ? "pm" : "am"}`;
  }
  const fmtDay = d => `${WK[d.getDay()]}, ${d.getDate()} ${MO[d.getMonth()]} ${d.getFullYear()}`;
  const fmtDayShort = d => `${WK[d.getDay()]} ${d.getDate()} ${MO[d.getMonth()]}`;
  const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const parseYmd = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const digits = v => String(v || "").replace(/\D/g, "");

  const sectionOf = forWhom => (forWhom === "man" || forWhom === "boy" ? "gents" : forWhom ? "ladies" : null);

  function slotsFor(date, s) {
    const out = [];
    const open = toMins(s.open_time), close = toMins(s.close_time), step = s.slot_minutes || 30;
    const now = new Date();
    for (let t = open; t + step <= close; t += step) {
      const dt = new Date(date.getFullYear(), date.getMonth(), date.getDate(), Math.floor(t / 60), t % 60);
      out.push({ mins: t, past: dt < now });
    }
    return out;
  }

  function hoursText(s) {
    const closed = (s.closed_days || []).map(d => WK_LONG[d]);
    const range = `${fmtTime(toMins(s.open_time))} to ${fmtTime(toMins(s.close_time))}`;
    return closed.length ? `${range}, closed on ${closed.join(" and ")}` : `Every day, ${range}`;
  }

  function openStatus(s) {
    const now = new Date();
    const mins = now.getHours() * 60 + now.getMinutes();
    const closedToday = (s.closed_days || []).includes(now.getDay());
    const open = toMins(s.open_time), close = toMins(s.close_time);
    if (!closedToday && mins >= open && mins < close) return { open: true, text: `Open now, until ${fmtTime(close)}` };
    if (!closedToday && mins < open) return { open: false, text: `Opens today at ${fmtTime(open)}` };
    for (let i = 1; i <= 7; i++) {
      const d = addDays(today(), i);
      if (!(s.closed_days || []).includes(d.getDay())) {
        return { open: false, text: `Closed now, opens ${i === 1 ? "tomorrow" : WK_LONG[d.getDay()]} at ${fmtTime(open)}` };
      }
    }
    return { open: false, text: "Closed now" };
  }

  function waUrl(number, text) {
    let n = digits(number);
    if (n.length === 10) n = "91" + n;
    return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
  }
  function openUrl(url) {
    const w = window.open(url, "_blank");
    if (w) w.opener = null; else location.href = url;
  }

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function fallbackServices() {
    return C.fallback.services.map(([category, name, price_min, price_max = null, note = "", from_price = false], i) => ({
      id: `fb-${i}`, category, name, price_min, price_max, note, from_price, duration_min: 30, active: true, sort: i
    }));
  }

  async function loadSettings() {
    const { data, error } = await db.from("settings").select("*").eq("id", 1).single();
    if (error || !data) return { ...C.fallback.settings, _offline: true };
    return data;
  }
  async function loadServices(all = false) {
    let q = db.from("services").select("*").order("category").order("sort").order("created_at");
    if (!all) q = q.eq("active", true);
    const { data, error } = await q;
    if (error || !data) return all ? [] : fallbackServices();
    return data;
  }

  function toast(msg, ms = 3000) {
    let t = document.getElementById("toast");
    if (!t) { t = document.createElement("div"); t.id = "toast"; t.className = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add("is-on");
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove("is-on"), ms);
  }

  return {
    db, C, WK, WK_LONG, MO, CATS, FOR, SECTION,
    inr, priceText, totalOf, toMins, hhmm, fmtTime, fmtDay, fmtDayShort, ymd, parseYmd, today, addDays,
    digits, sectionOf, slotsFor, hoursText, openStatus, waUrl, openUrl, esc, loadSettings, loadServices, toast
  };
})();
