# Barcode scanners and the camera

Downtown Stube works with any Bluetooth or USB barcode scanner that acts as a keyboard ("HID" mode),
and with the camera on the store tablet, phones and laptops. There is nothing to set up inside the app:
pair the scanner with the device once, then scan on any screen.

The same guide, with a live test box, is in the app under **Settings > Scanners and camera**
(`#/scanner`).

## Pair a Bluetooth scanner with the store tablet

The scanner pairs like a keyboard, so it works in Downtown Stube, Shopify POS and every other app on
that tablet, whichever is on screen. It pairs with one device at a time.

**iPad**

1. Put the scanner in pairing mode. On most scanners you hold the trigger for a few seconds, or scan the
   "Bluetooth HID" (keyboard) barcode in the quick-start guide that came in the box.
2. Settings > Bluetooth > tap the scanner under **Other Devices**.
3. Open Downtown Stube and scan anything. Settings > Scanners and camera shows "Scanner works".
4. The on-screen keyboard hides while a scanner is connected. Most scanners bring it back with a double
   press of the trigger (or a "toggle keyboard" barcode in the guide).

**Android tablet**

1. Put the scanner in pairing mode (HID or keyboard mode).
2. Settings > Connected devices > **Pair new device** > the scanner.
3. If the on-screen keyboard disappears: Settings > System > Languages & input > Physical keyboard >
   turn on **Use on-screen keyboard**.

**Windows or Mac:** pair it like any Bluetooth keyboard. A USB scanner needs no pairing.

### If a scan doesn't work

- Scan into the test box on the Scanners screen.
- Wrong or extra characters: set the scanner's keyboard language to **US English** and its suffix to
  **Enter** (CR). Both are barcodes in its guide.
- "Came in like typing": turn on **Slow scanner** on that screen (some budget Bluetooth scanners send
  characters slower).
- Paired to another device already: unpair it there first.
- Socket Mobile scanners for Shopify POS: keep them in **Basic (HID) mode**, so both apps can read them.

## Scanners that work

Any 1D (linear) scanner reads book barcodes (EAN-13 / ISBN, including the 5-digit price add-on, which the
app drops). A 2D scanner also reads QR codes. Known good:

| Scanner | Connection | Notes |
| --- | --- | --- |
| Socket Mobile S700 / S740 | Bluetooth | Sold by Shopify for POS. Use Basic (HID) mode. S740 reads QR too. |
| Zebra DS2278, CS6080 | Bluetooth | Durable, cradle charging. HID by default. |
| Honeywell Voyager 1472g, 1602g | Bluetooth | 1602g is pocket-sized for shelf counts. |
| Inateck BCST-70 / BCST-73, Tera HW0002, NETUM C750 | Bluetooth | Budget ($30 to $60). Fine for counts and check-in. |
| Zebra DS2208, Honeywell Voyager 1250g (or any USB scanner) | USB | Computer, or a tablet with a USB-C adapter. |

Not supported: scanners that only talk to their maker's own app ("SPP" or "SDK" mode only). Switch them
to HID mode.

## Where a scan goes

| Screen | What a scan does |
| --- | --- |
| Stock count | Counts one copy. |
| Check in a delivery, Receiving | Checks in one copy; flags special orders for the hold shelf. On the delivery list, opens the delivery that has that item. |
| A customer wants…, Special order, We're out of… | Fills in the title and ISBN (looked up in your inventory, the Shopify list and Title search). |
| Title search | Searches every vendor for it. |
| Anywhere else | A panel shows the title and how many you have, with buttons: check in, customer wants it, out or low, special order, count it, who has it. |

The box doesn't need to be tapped first. A scan typed into some other box (a note, a search) is taken
back out of it, so nothing gets garbled.

## Camera

- **Scan with camera** buttons are on every screen above. Chrome on Android uses its built-in barcode
  reader; iPhone, iPad and others use the reader bundled with the app (about 1 MB, loaded the first time).
- Photos open the camera on a phone or tablet (the photo picker on a computer): checklist proof and
  "not done" reports, receipts and write-offs, damaged items at check-in (kept for the vendor claim),
  and the paper packing slip (read into lines by Receiving).
- The first time, the browser asks to use the camera. If it was refused: iPad Settings > Safari > Camera,
  or in Chrome tap the icon left of the address > Permissions > Camera.
- The Android test app (APK) asks for the camera too; rebuild it after this change.

## Receipt printer and cash drawer

These stay with Shopify POS, which already prints receipts on its supported Star Micronics and Epson
printers and opens a cash drawer plugged into the printer. Nothing to set up in Downtown Stube.

## Used-book stickers (Price used books, #/usedin)
The app draws its own Code 128 barcodes, so used-book stickers need no label app. Sheets: Avery 5160 or the removable
Avery 6460 (30 per sheet), Avery 5167 (80 per sheet, price and barcode only), or any 2¼" × 1¼" thermal label printer
(print from the browser with the printer's label size). Sticker codes: `U` + ISBN + condition letter (L, V, G, F, R) for
a tracked used copy, `UT` + price in cents (UT0400 = $4) for price-tier stickers on books with no ISBN. Shopify POS
rings up whatever it scans, so the sticker code is also the product's SKU and barcode.
If your scanner can read the 5-digit price add-on next to a book's ISBN, turn it on in the scanner's settings: the app
then fills in the new price for you.

## One-off item tags (Add a one-off item, #/oneoff)
Same sheets and thermal size as the used-book stickers. Tag code `Q` + YYMMDD + 4 digits, also the item's SKU and barcode
in Shopify. Printing from a phone or tablet needs an AirPrint (iPhone/iPad) or Mopria (Android) printer: Rollo Wireless and
Brother QL-820NWB both do AirPrint. See docs/ONE-OFF-ITEMS.md.
