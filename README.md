# The Loft Family Salon – website

Static site (HTML, CSS, JS) hosted on GitHub Pages. No server, no database.

## What it does
- Price board from the men's offer flyer. Tap a price to add the service.
- Booking in four steps: services, day, time, name and phone.
  The booking opens in WhatsApp, already written, addressed to the salon.
- Add-to-calendar file after booking.
- Share buttons for the offer (WhatsApp, Facebook, copy link, phone share sheet).
- Call, WhatsApp and Google Maps directions.
- Installable on phones (Add to Home Screen).

## Change numbers, address, hours or prices
Edit **`config.js`** only. Everything on the page is built from it.

| Setting | Example |
|---|---|
| `phone`, `whatsapp` | `"919876543210"` (country code + number, digits only) |
| `address` | `"Main Road, Bilasipara, Dhubri, Assam"` |
| `mapQuery` | `"The Loft Family Salon Bilasipara"` |
| `hours` | `{ open: "09:00", close: "21:00" }` |
| `closedDays` | `[2]` for closed on Tuesday (0 = Sunday) |
| `services` | name, `min` price, optional `max` price |

Commit the change and the live site updates in about a minute.
