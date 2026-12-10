/*
  The Loft Family Salon – site settings
  Edit only this file to change numbers, address, hours or prices.
*/
window.SALON = {
  name: "The Loft",
  fullName: "The Loft Family Salon",
  tagline: "Look good, feel confident",

  // Digits only, with country code. Example: "919876543210"
  phone: "",
  whatsapp: "",

  // Shown in "Visit us". mapQuery is what you'd type into Google Maps.
  address: "",
  mapQuery: "",

  // Opening hours (24-hour clock) used for booking slots
  hours: { open: "09:00", close: "21:00" },
  closedDays: [],        // 0 = Sunday, 1 = Monday ... 6 = Saturday
  slotMinutes: 30,       // gap between booking slots
  leadMinutes: 30,       // earliest bookable slot from "now"
  daysAhead: 14,         // how many days customers can book ahead

  // Men's offer price list (from the flyer)
  services: [
    { id: "haircut",  name: "Hair cut",       min: 150, duration: 30 },
    { id: "beard",    name: "Beard trim",     min: 80, max: 100, duration: 15 },
    { id: "facial",   name: "Facial",         min: 500, duration: 45 },
    { id: "detan",    name: "De-tan",         min: 500, duration: 30 },
    { id: "cleanup",  name: "Face clean-up",  min: 300, duration: 30 },
    { id: "head",     name: "Head massage",   min: 200, duration: 15, note: "15 min" },
    { id: "body",     name: "Body massage",   min: 350, duration: 15, note: "15 min" }
  ]
};
