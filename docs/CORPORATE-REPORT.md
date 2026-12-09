# Corporate engagement report: what is built, and what Nico's side needs

Decided 9 Dec 2026: **Nico can host the counting** (the zScanner site itself is static and has nowhere to count).
This page is the brief for his PrestaShop module. Nothing here is switched on for recipients: `app/hooks-config.js`
has `corporate: false` and empty addresses.

## What the scanner already does (built, switched off)
When a recipient opens the scanner from a QR card that carries an order code, each first scan of a chocolate sends one
small message to the address in `endpoints.scan`:

    { "o": "<order code from the QR link>", "device": "d-ab12cd34", "choc": "17" }

- `o` is the code printed in that order's QR link. It names the corporate order, never a person.
- `device` is a random label the phone makes up for itself on first visit and keeps on that phone only. It lets the
  report say "23 recipients scanned" without knowing who anyone is. It is not tied to a name, an email or an account.
- `choc` is the chocolate recognised (`0`-`24`, `zdark`, `zmilk`, `zwhite`).
- Sent as plain text with JSON inside, so the browser sends it without a pre-check; the module should answer `204`.
- A "Say thank you" button (from the third scan, once per order) sends `{ "o", "device" }` to `endpoints.thanks`.

## What the module needs to store
One row per message: order code, device label, chocolate, the time it arrived. **No IP address, no name, no email,
no location.** Keep rows only as long as the report needs them (suggest 12 months).

## What the report shows (one page per corporate order, for the account manager to share)
- How many gifts were sent (from the order) and how many different recipients scanned at least once.
- Scans per day since delivery.
- Which chocolates were scanned most, and how many chocolates a recipient scanned on average.
- How many said thank you.
- Never a list of people. If fewer than 5 recipients scanned, show totals only, so nobody can be guessed.

## What is still to do
1. Nico: the two addresses (`scan`, `thanks`), the table, and the order code added to each corporate order's QR link.
2. zScanner: fill in the addresses in `app/hooks-config.js`, a privacy line on the client page, then the report page
   itself (a page on zchocolat.com fed by the module, or an admin-page prototype from an export).
3. Lorcan's go before `corporate: true`: it changes the client page.
