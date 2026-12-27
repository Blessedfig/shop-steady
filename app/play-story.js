// Story notes for the hand-over playthrough of Opening Day (play.js, route 'takeover'), used when the player picks
// "Practice with Augustus's old shop" or the store has nothing written down yet. ALL MADE UP, for practice only:
// the game labels them as story notes so nobody takes one for a rule of their own store.
// Christian (Dec 27 2026): the second playthrough is a hand-off game; the cast picks up a business Augustus started
// long ago, he wants it to survive the hand-over, and what's left behind comes from him unless the player brings
// their own. Backstory (memory augustus-backstory, not yet confirmed for the app, so it lives here, easy to change):
// his first shop (1957) closed in 11 months; partner Vera wrote everything down, and store two fell apart after she
// left. This is a later store that lasted, because after store two he made sure it was all written down.
(function(){
  window.SSPlayStory = {
    shop:'Harlan\'s on Main',
    intro:'This was my third store, 1969. Store two fell apart the year Vera left, because everything lived in her head and her notebooks walked out with her. So here, I wrote it all down. Walt is taking it on now, and he brought you in. Let\'s see what I left you, and where I left holes.',
    routines:[
      {t:'Opening the shop', steps:['Lights, then the till. Count the drawer to the opening sheet before the door unlocks.', 'Walk the floor once: anything on the floor, anything out of place, anything wet.', 'Flip the sign at ten sharp, not five past. Regulars set their watches by it.'],
        why:'People forgive a lot, but not a locked door at the hour on the sign.'},
      {t:'Holding a book for a customer', steps:['Write their name and the day on a slip and tuck it in the front cover.', 'Shelf behind the counter, oldest on the left.', 'Call on day three. On day seven it goes back out, and you tell them so kindly.'],
        why:'A hold with no end date is a book you can\'t sell and a customer you forgot.'},
      {t:'Closing the drawer', steps:['Count it twice, two different ways: by bills, then by total.', 'Leave the same float every night. The rest goes in the bag, the bag goes in the drop safe.', 'Write the number down before you go home, even when it\'s wrong. Especially when it\'s wrong.'],
        why:'A short drawer you wrote down is a question. One you didn\'t is a mystery.'}],
    contacts:[
      {role:'Landlord', name:'The Kowalczyk family, upstairs'},
      {role:'Plumber or handyman', name:'Ed, the one with the blue truck'},
      {role:'Snow removal', name:'Nobody. You shovel. Before eight.'}],
    // Holes in the notes. In story mode the player taps one and Augustus answers it.
    gaps:[
      {q:'Where are the spare keys, and who has a set?', a:'Walt has one, the landlord has one, and the third is in the coffee can on the top shelf of the back room. Move it. Everybody knows about the coffee can.'},
      {q:'What breaks most often, and how do you fix it?', a:'The back door sticks in January. Shoulder, then lift. Don\'t call anybody, it\'s been sticking since Nixon.'},
      {q:'Which customers expect something special?', a:'Mrs. Lund gets a call the day the new mystery comes in, not the day after. I never wrote that down because I never forgot. Now you won\'t either.'},
      {q:'What would you tell a new person on their first day?', a:'Learn three regulars\' names by Friday. The rest of the job you can look up. That part you can\'t.'}]
  };
})();
