# Add a one-off item (#/oneoff)

## Goal
Anything that used to go on a handwritten sheet (an antique, a used lamp, one gift, a box from an estate sale) is on the
Shopify register, counted, and wearing a price tag with a barcode **in under 30 seconds per item**, from the phone or
tablet in your hand. No Shopify Add product page, no label app subscription.

How we know it works:
- One item: photo, a few words, price, Add and print tag. Under 30 seconds, one press.
- A box of 20: the kind stays picked and Enter adds the next, so about 10 minutes for the box.
- Scanning the tag at Shopify POS rings the item up, and Shopify's count drops when it sells.
- Nothing lives only on paper: the paper batch list and blank intake sheet are copies, not the record.

## What it does
1. **New item**: photo (optional), *What is it?*, price, how many, kind (Antique, Vintage, Collectible, Used, Gift,
   Decor, Other; the owner edits the list). *More* holds what we paid (shows the margin), details for the listing, and
   "also sell on the website".
2. **Add and print tag**: the tag prints at once. For a manager or the owner the item goes into Shopify in the same press:
   one product, SKU and barcode = the tag code, vendor *One-off items*, product type = the kind, count set at the store,
   Point of Sale (and Online Store if ticked), photo attached. Staff items wait in today's batch; a manager sends them.
3. **Today's batch**: reprint a tag, print every tag not printed yet, print a **paper batch list** (photo, price, paid,
   barcode, in Shopify or not), download a Shopify import file when Shopify isn't connected, clear what's sent.
4. **No tablet handy?** A blank intake sheet to write on, typed in later.

Tag code: `Q` + date + 4 digits (`Q2612170423`). Made on the device, so a tag can print before Shopify hears of it; if
Shopify already has the code, the app makes a new one and asks for a reprint. Old store numbers (0000000001-0000003101)
are left alone.

## Fill in from the photo (Dec 19 2026)

Christian: Shopify's add-product screen asks for weight and everything else; "most of the time, that can be inferred from a
picture and populated." So after the photo is taken, the app sends it to the photo reader (Edge Function `doc-import`, mode
`newitem`, counted under the `shelf` daily limit of 250) and fills only the boxes the person left empty:

- **Name** (most telling words first; says "style"/"about" unless a mark proves age or maker)
- **Kind** (only one of the store's own kinds)
- **Details** (material, marks it can read, rough size, visible condition; never value or rarity)
- **Weight in pounds** (a guess, labelled so, with what it is based on; goes to Shopify as the inventory item's weight so
  shipping rates can work, and into the import file as Variant Grams)

It never guesses a price. The card under the photo links to eBay sold listings and Etsy for the item's name, lists up to
three things to check by hand, and the cursor goes to Price. Settings has a switch to turn the automatic fill off; the
"Fill in from photo" button still works. Turn on: redeploy `doc-import` and `shopify-sync` after merge.

## Printing: what to buy
Shopify's own route (Retail Barcode Labels app + DYMO LabelWriter 550 or Zebra ZD220/ZD421) needs a **computer**: Shopify
says the label app can't print from the iPad app, and DYMO Wireless doesn't work with it on iOS or Android
([Shopify help](https://help.shopify.com/en/manual/sell-in-person/hardware/barcode-printer),
[supported printers](https://help.shopify.com/en/manual/sell-in-person/hardware/supported-hardware/label-printers)).
Downtown Stube draws its own barcodes and prints through the browser's normal print button, so any printer the phone or
tablet can print to works:

| Route | Cost | From a phone/tablet | Best for |
|---|---|---|---|
| Plain printer + Avery 5160 / removable 6460 sheets | label sheets only | Yes, any AirPrint/Mopria printer | Start today, batches |
| **Rollo Wireless** thermal, 2¼" × 1¼" labels | $279.99 | Yes, AirPrint ([Rollo](https://www.rollo.com/product/rollo-wireless-printer/)) | One tag per item, at the counter |
| Brother QL-820NWB, 62 mm labels | $239.99 | Yes, AirPrint ([Brother](https://brother-usa.com/products/QL820NWB)) | Also does address labels |
| DYMO / Zebra (Shopify's list) | $100-$400 | Only through a computer | Stores already on Shopify's label app |

Recommendation: start with Avery 6460 sheets on the printer you have; add a Rollo Wireless if single tags at the counter
become daily. Either way the paid Shopify barcode app can go.

## Plan / next
- Built: screen, tags, batch list, blank sheet, Shopify import file, `shopify-sync` action `oneoff-add`.
- After merge: redeploy `shopify-sync`. First live item needs the owner's OK; then check one tag scans at POS.
- Later, if wanted: hang-tag (string tag) size; "sold, mark it" from the batch list; consignment owner per item.
