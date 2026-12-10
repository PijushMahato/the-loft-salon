# The Loft Family Salon – website

Unisex salon site for men, women and kids, hosted on GitHub Pages, with a Supabase database.

- **Website:** `index.html`, which shows the price list (Men / Women / Kids), the offer banner, online booking and the map.
- **Admin panel:** `admin.html`, linked as "Staff login" at the bottom of the site.

## What the admin can do
- **Bookings:** see new requests as they arrive (with sound), confirm or decline them, message the customer on WhatsApp, mark bookings done, and add phone or walk-in bookings.
  Once a booking is confirmed, that time shows as **Booked** on the website. Gents (men and boys) and ladies (women and girls) are counted separately, according to how many chairs each side has.
- **Services:** add, edit, hide, delete and reorder services, and set prices (single price, range, or "from" price).
- **Settings:** WhatsApp and phone numbers, address and map, opening hours, weekly closed days, booking time gap, how far ahead customers can book, number of gents and ladies chairs, the moving offer banner (on/off and its text) and the offer condition.
- **Account:** change password, sign out.

## How booking works
1. The customer picks who it's for (man, woman, boy or girl), the services, a day and a free time, and enters their name and mobile number.
2. The request is saved as **waiting** and appears straight away in the admin panel.
3. The admin confirms it, and the time then shows as booked for that section.
   The server refuses a time that is already fully booked, already past, or outside opening hours.

## Tech
- Static HTML, CSS and JS (no build step). The fonts and the Supabase client are bundled in `fonts/` and `vendor/`.
- Supabase project `the-loft-salon` (Mumbai region): tables `settings`, `services`, `bookings` and `admins`, with row-level security.
  The public can only read active services and settings, and can only create bookings through the `create_booking` function.
- `config.js` holds the Supabase URL and the publishable key. These are safe to be public.
