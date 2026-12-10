/*
  The Loft Family Salon – connection settings.
  Everything else (WhatsApp number, hours, prices, offer banner) is edited
  in the admin panel: open admin.html on the live site and sign in.
*/
window.LOFT_CONFIG = {
  supabaseUrl: "https://qlfujhgdscwgwzqldpyf.supabase.co",
  supabaseKey: "sb_publishable_CRLe_wRuBOIHMTeuFtbrhw_s0XBpr0E",

  // Used only if the database can't be reached, so the page never shows empty
  fallback: {
    settings: {
      salon_name: "The Loft",
      full_name: "The Loft Family Salon",
      tagline: "Look good, feel confident",
      whatsapp: "", phone: "",
      address: "Guru Teg Bahadur Rd, Ward No. 1, Boro Bazar, Dhubri, Assam 783301",
      map_link: "https://maps.app.goo.gl/PBX3hreC46bqreXa9",
      map_query: "The Loft Beauty Salon, Guru Teg Bahadur Rd, Boro Bazar, Dhubri, Assam 783301",
      open_time: "09:00:00", close_time: "21:00:00", closed_days: [],
      slot_minutes: 30, days_ahead: 14, gents_chairs: 1, ladies_chairs: 1,
      offer_on: true,
      offer_text: "Men's offer: Hair cut ₹150, Beard trim ₹80–100\nFacial ₹500, De-tan ₹500, Face clean-up ₹300\nHead massage ₹200, Body massage ₹350 (15 min)\nLadies and kids welcome. Book your chair online",
      offer_condition: "Share this offer with at least 20 people on Facebook, Instagram or WhatsApp."
    },
    services: [
      ["men", "Hair cut", 150], ["men", "Beard trim", 80, 100], ["men", "Clean shave", 60],
      ["men", "Hair colour", 300, 500], ["men", "Hair spa", 400], ["men", "Face clean-up", 300],
      ["men", "Facial", 500], ["men", "De-tan", 500], ["men", "Head massage", 200, null, "15 min"],
      ["men", "Body massage", 350, null, "15 min"],
      ["women", "Hair cut", 200, 400], ["women", "Hair wash and blow-dry", 250], ["women", "Hair spa", 600],
      ["women", "Hair colour", 1200, 2500], ["women", "Hair smoothening", 3000, 5000],
      ["women", "Eyebrow threading", 40], ["women", "Upper lip threading", 20], ["women", "Full arms waxing", 250],
      ["women", "Face clean-up", 350], ["women", "Facial", 600, 1200], ["women", "De-tan", 500],
      ["women", "Manicure", 400], ["women", "Pedicure", 500], ["women", "Party makeup", 1500, null, "", true],
      ["women", "Bridal makeup", 5000, null, "", true],
      ["kids", "Boys hair cut", 100], ["kids", "Girls hair cut", 150], ["kids", "Baby's first haircut", 150],
      ["kids", "Hair wash", 80], ["kids", "Braiding and styling", 100]
    ]
  }
};
