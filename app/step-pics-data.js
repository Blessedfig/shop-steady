// Example pictures for lesson steps (Christian, Dec 29 2026: "Just having the checkboxes isn't good enough. We need to
// have representations of things."). Shown under the step by basics.js stepPics.
//
// Kept apart from the lesson text on purpose: each picture is tied to the first words of its step. If somebody rewrites the
// step, the picture disappears instead of showing the wrong thing, and tests/step-pics-test.js says which one to fix.
//   lesson id: [[first words of the step, {src, alt, cap, key, from, says}], ...]
//   - src: a drawing in art/steps (tools/draw-step-pics.mjs), or a file name with .webp for a picture of our own screen
//     (tools/shoot-step-pics.mjs).
//   - key: one line per numbered dot, as real text people can read at any size.
//   - from + says: for a picture of a screen, the file it comes from and words on it. If the screen's words change, the
//     test says so, and the picture needs a new shot.
(function(){
  const PICS = {
    checkin:[
      ['Pick the delivery', {src:'checkin-slip', cap:'A packing slip', alt:'A made-up packing slip with the sender and order number boxed, above a list of three books and how many of each.',
        key:['Who it is from and the order number. Match these to the delivery in the app.', 'What should be in the box, and how many of each.']}],
      ['Pick the delivery', {src:'checkin-pick.webp', cap:'The same delivery in the app', alt:'The Check in a delivery screen with one delivery, Harbor and Pine Books, order HP-2291.', from:'frontdesk.js', says:['Pick the shipment that matches the box'],
        key:['Same name and same number as the slip. Tap it.']}],
      ['Scan every item', {src:'checkin-ok.webp', cap:'All good', alt:'The big line reads: check mark, The Lake Road, 1 of 2.', from:'frontdesk.js', says:["'✓ '", "' of '"],
        key:['It is on the slip. This is the first of two copies.']}],
      ['Scan every item', {src:'checkin-extra.webp', cap:'One too many', alt:'The big line turns orange and reads: Extra, The Lake Road, 3 of 2.', from:'frontdesk.js', says:['⚠ Extra: '],
        key:['The slip says 2 and this is number 3. Keep it with the box.']}],
      ['Scan every item', {src:'checkin-notslip.webp', cap:'Not on the slip', alt:'The big line turns orange and reads: Not on the slip, Garden Year, 1.', from:'frontdesk.js', says:['⚠ Not on the slip: '],
        key:['They sent something you did not order. Set it aside for a lead.']}],
      ['Damaged?', {src:'checkin-bad.webp', cap:'Mark it in the app', alt:'The line for Winter Birds after tapping plus damaged. It says 1 copy, damaged, and shows a Photo of damage button.', from:'frontdesk.js', says:['+ damaged', '📸 Photo of damage'],
        key:['Tap this once for each damaged copy.', 'Then take a photo. It helps get the money back.']}],
      ['Damaged?', {src:'checkin-damaged', cap:'Then set the book aside', alt:'A book with a torn corner, next to a box marked Damaged, don\'t shelve.',
        key:['Show the damage up close in the photo.', 'Keep it in the back, away from books for sale.']}],
      ['Special order?', {src:'checkin-hold', cap:'The hold shelf', alt:'Three books on a hold shelf. The middle one has a slip with a customer name, the date, and 1 of 1.',
        key:['The customer\'s name sticks out where you can read it. The date it came in and the count help too.']}],
      ['Tap Done', {src:'checkin-done.webp', cap:'The last button', alt:'The end of the check-in screen with the Done checking in button.', from:'frontdesk.js', says:['Done checking in'],
        key:['Tap it when the box is empty and every item is scanned.']}]
    ],
    drawer:[
      ['Say the total', {src:'drawer-say', cap:'Say it, or point to it', alt:'A speech bubble says: That\'s $14.50 out of twenty. Next to it a register screen shows total $14.50 and cash $20.00.',
        key:['Say both numbers before you open the drawer.', 'No words needed: point to the total, then to the cash.']}],
      ['Leave their bill', {src:'drawer-ontop', cap:'The open drawer from above', alt:'An open cash drawer. The customer\'s $20 lies across the top of the bills, not in the slot for twenties.',
        key:['Their $20 stays here, where you can both see it.', 'It goes in the $20 slot only after they have their change.']}],
      ['Count the change', {src:'drawer-countup', cap:'$14.50 out of $20', alt:'Starting at $14.50, two quarters make fifteen, and a five dollar bill makes twenty.',
        key:['Start from the total.', 'Hand over two quarters: that makes fifteen.', 'Hand over a five: that makes twenty.']}],
      ['Big bills', {src:'drawer-bill', cap:'Where to look (a sketch, not a real bill)', alt:'Sketches of the front of a $100 and a $50 with five spots marked: the paper, the number in the lower right corner, the blue ribbon on the $100, the faint face on the right, and the thread.',
        key:['Feel: the paper is slightly rough, not smooth.', 'Tilt: this number changes from copper to green.', 'Tilt a $100: the bells in the blue ribbon change to 100s. A $50 has no ribbon.', 'Light: a faint face shows in the blank space.', 'Light: a thin thread runs top to bottom. It is left of the face on a $100 and right of it on a $50.']}],
      ['Someone wants change', {src:'drawer-stop', cap:'What to say', alt:'A customer says: Wait, give me that ten back and I\'ll give you. The answer is: One thing at a time. Let me finish this first. The drawer is closed.',
        key:['What it can sound like in the middle of your count.', 'A calm answer you can use word for word.', 'The drawer is shut before you talk about anything else.']}]
    ],
    sweep:[
      ['Pick up anything', {src:'sweep-pickup', cap:'Before the broom', alt:'Paper, a clip and a receipt on the floor, and a small rug being moved off.',
        key:['Pick these up by hand.', 'Move the rug off the floor you are about to sweep.']}],
      ['Start in the corner', {src:'sweep-corner', cap:'Where to start', alt:'A small map of a room with a dot in the corner across from the door, and a broom standing flat against the baseboard.',
        key:['The corner farthest from the door.', 'The bristles sit flat against the baseboard.']}],
      ['Use short strokes', {src:'sweep-strokes', cap:'The room from above', alt:'A room from above. Short arrows run along the walls. One arrow is marked 2 to 4 feet.',
        key:['Each arrow is one stroke. Do the walls and corners before the middle.']}],
      ['Sweep the open floor', {src:'sweep-lanes', cap:'Lanes, from above', alt:'Three side by side lanes that overlap, leading to one pile of dirt near the door.',
        key:['Lanes overlap a little, so no strip gets missed.', 'Everything ends in one pile near the door.']}],
      ['Keep the broom low', {src:'sweep-low', cap:'Push, don\'t flick', alt:'Two brooms. One stays on the floor and pushes dirt along. The other is lifted at the end and throws up dust.',
        key:['The bristles stay on the floor.', 'Lifting at the end throws dust into the air.']}],
      ['Sweep the pile', {src:'sweep-pan', cap:'Catch the last line', alt:'A broom pushes dirt into a dustpan. Then the pan is pulled back, showing a thin line of dirt left on the floor.',
        key:['Short strokes into the pan.', 'Pull the pan back an inch. Sweep in the line it leaves.']}],
      ['Reach under', {src:'sweep-under', cap:'Under a bookshelf', alt:'A flat dust mop slides under a bookshelf, toward dust that has collected there.',
        key:['The dust you can\'t see when you stand up.']}]
    ],
    mop:[
      ['Sweep or dust mop', {src:'mop-first', cap:'Broom, then mop', alt:'A broom sweeping up grit, then an arrow to a mop on a clean floor.',
        key:['Grit comes up dry.', 'Then the wet mop.']}],
      ['Put the wet floor', {src:'mop-sign', cap:'By the way in', alt:'A yellow wet floor sign standing just inside the door, before the wet part of the floor.',
        key:['People see the sign as they walk in.', 'The wet floor comes after it.']}],
      ['Wring the mop', {src:'mop-wring', cap:'Damp, not dripping', alt:'Two mops. One is damp and leaves a thin film. The other drips and leaves a puddle.',
        key:['Lift it: nothing drips. It leaves a thin film that dries fast.', 'It drips and leaves a puddle. Wring it again.']}],
      ['Start in the far', {src:'mop-edges', cap:'The room from above', alt:'A room from above. Lines start in the corner across from the door and follow the walls.',
        key:['Start in this corner.', 'Follow the baseboards, close but not bumping.']}],
      ['Mop the open floor', {src:'mop-eight', cap:'Figure 8s, from above', alt:'Two squares of floor side by side, each filled with overlapping figure 8 strokes.',
        key:['One figure 8, side to side.', 'The next one overlaps the last.', 'One square is about a parking space. Finish it, then start the next.']}],
      ['Turn the mop head', {src:'mop-turn', cap:'Clean side, other side, rinse', alt:'A mop, then the same mop turned over, then the mop in a bucket.',
        key:['Use one side for 4 to 6 strokes.', 'Turn it over and use the other side.', 'Rinse and wring before the next square.']}],
      ['Back toward', {src:'mop-back', cap:'Where you stand', alt:'A room from above. The far part is wet. Footprints stand on the dry part, next to the door, and an arrow points toward the door.',
        key:['Already mopped. Nobody walks here.', 'You stand on the dry side and step back toward the door.']}],
      ['Change the water', {src:'mop-water', cap:'Look in the bucket', alt:'A bucket of clear water, a bucket of cloudy brown water, and a wet floor sign.',
        key:['Clear: keep going.', 'Cloudy: dump it and refill.', 'The sign stays until the floor is dry.']}]
    ],
    dust:[
      ['Start at the highest', {src:'dust-high', cap:'Look up first', alt:'Dust on top of a hanging light, on top of a tall bookshelf, and on a wall vent.',
        key:['Light fixtures.', 'The tops of tall shelves.', 'Vents.']}],
      ['Work down', {src:'dust-down', cap:'Top to bottom', alt:'A bookshelf and a counter with four numbered spots, from the top of the shelf down to the base.',
        key:['Shelf tops.', 'Shelf fronts.', 'Counters.', 'The base, down by the floor.']}],
      ['Fold the cloth', {src:'dust-fold', cap:'One cloth, many clean sides', alt:'A flat cloth with fold lines, the same cloth folded small, and a folded cloth with a gray side being turned over.',
        key:['Fold it in half, then in half again.', 'Now it has several clean sides.', 'This side is gray. Turn to a clean one.']}],
      ['Wipe in one direction', {src:'dust-oneway', cap:'Wipe, don\'t shake', alt:'A cloth wiping along a shelf in one direction, next to a shaken cloth with dust flying off it.',
        key:['One way, so the dust stays on the cloth.', 'Shaking puts it back in the air.']}],
      ['Do the floors last', {src:'dust-floor', cap:'Why the floor is last', alt:'Dust falling from a bookshelf to the floor, and a broom beside it.',
        key:['Dust you miss up high falls.', 'Then you sweep it all up once.']}]
    ],
    glass:[
      ['Spray lightly', {src:'glass-light', cap:'How much to spray', alt:'Two windows. One has a light mist. The other is so wet that drips run down.',
        key:['A light mist that stays put.', 'Too much: it runs and leaves streaks.']}],
      ['Near a sign', {src:'glass-cloth', cap:'Spray the cloth', alt:'A bottle sprays a cloth, and the cloth goes to a window that has an Open sign on it.',
        key:['Spray here.', 'Then wipe around the sign, so the paper stays dry.']}],
      ['Wipe from the top', {src:'glass-s', cap:'The S pattern', alt:'A window with one line that goes side to side from the top to the bottom.',
        key:['Start in a top corner.', 'Side to side, a little lower each time.']}],
      ['Buff with the dry', {src:'glass-buff', cap:'Before and after', alt:'A streaky window, a dry cloth, and a clear window.',
        key:['Streaks left from the wet wipe.', 'A second cloth, dry.', 'Look from the side: no streaks.']}],
      ['Do the door handle', {src:'glass-door', cap:'The two spots', alt:'A door with a pull handle and a door with a push plate, both ringed.',
        key:['The handle.', 'The push plate, on the other side.']}]
    ],
    restroom:[
      ['Put on gloves', {src:'rest-stock', cap:'Get these first', alt:'A glove, a soap bottle, a paper towel holder and a roll of toilet paper.',
        key:['Gloves on.', 'Soap.', 'Paper towels.', 'Toilet paper.']}],
      ['Empty the trash', {src:'rest-trash', cap:'Full bag out, new bag in', alt:'A full trash can with the bag being lifted out, and the same can with a new bag folded over the rim.',
        key:['Lift the full bag out.', 'Fold the new bag over the rim, so it doesn\'t slip in.']}],
      ['Spray the mirror', {src:'rest-sink', cap:'Five spots, one cloth', alt:'A restroom with five numbered spots: mirror, sink, faucet, door handle and light switch. A yellow cloth is labeled sink cloth.',
        key:['Mirror.', 'Sink.', 'Faucet.', 'Door handle.', 'Light switch.']}],
      ['Toilet last', {src:'rest-toilet', cap:'Spray, wait, scrub', alt:'A bottle sprays a toilet. A label says how many minutes to leave it wet. A bowl cut open shows a brush on the water line.',
        key:['Spray the seat and the outside.', 'Find the minutes on your bottle\'s label. It has to stay wet that long to kill germs.', 'Scrub where the water meets the bowl. That is where the ring forms.']}],
      ['Wipe the toilet', {src:'rest-wipe', cap:'Top to bottom', alt:'A toilet with four numbered spots from the handle down to the base. A red cloth is labeled toilet cloth.',
        key:['Handle.', 'Lid.', 'Seat.', 'Base. This cloth never touches the sink.']}],
      ['Sweep, then mop', {src:'rest-floor', cap:'The way out, from above', alt:'A small restroom from above. A line goes back and forth from the far wall to the door.',
        key:['Start at the far wall.', 'Finish at the door, so you don\'t step on wet floor.']}],
      ['Wash your hands', {src:'rest-hands', cap:'The last thing', alt:'A glove dropping into the trash, then running water with soap bubbles.',
        key:['Gloves off and in the trash.', 'Soap and running water, even though you wore gloves.']}]
    ]
  };
  // the pictures for one step of one lesson: those tied to its first words, plus any the step carries itself
  const of = (lesson, step) => { const t = typeof step === 'string' ? step : step.t;
    return [...(step.pics || []), ...(PICS[lesson] || []).filter(p => t.startsWith(p[0])).map(p => p[1])]; };
  window.SSStepPics = {PICS, of, file:p => 'art/steps/'+(/\.\w+$/.test(p.src) ? p.src : p.src+'.svg')};
})();
