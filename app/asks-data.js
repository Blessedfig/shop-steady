// Paper asks (Dec 22 2026). Christian: have the characters ask for the forms the app needs, "they're helping you, you're in
// the business with them, you're doing it together." One ask = one form or a few details, asked by one of the cast, filled
// in right there (asks.js, #/asks). The facts about each paper (why vendors ask, where to get it) stay in papers-data.js;
// this file only holds who asks and what they say.
//   id      a paper id from papers-data.js, or 'd-...' for a few boxes of Business details
//   who     walt | sam | june | margot | augustus | roscoe      mood: emote mood while asking
//   set     the painted room behind them (art/sets/set-<set>.webp)
//   hi      the ask, one or two short sentences         why   what it's for, from your side
//   fields  [Business details key, label, example, attrs] typed here and saved to Business details
//   skip    the counter-rule: when it's fine NOT to do this one
//   thanks  {mood, text} once you hand it over
// Rules (tests/asks-test.js): every ask has a skip line, no blame words, never a box for a bank, card or Social Security number.
// Christian is the final editor of every line.
(function(root){
  'use strict';
  const ASKS = [
    {id:'d-name', t:'Your business name', who:'margot', mood:'happy', set:'margot-A',
      hi:'Let\'s start your file together. What is the business called on its official papers?',
      why:'Every form opens with this. When the name matches your state and IRS papers letter for letter, applications don\'t bounce.',
      fields:[['legal_name','Legal business name','Main Street Books LLC',{autocomplete:'organization'}],['entity_type','Kind of business on paper','LLC, sole proprietor, corporation…']],
      skip:'Haven\'t formed the business yet? Skip this one. A name you\'re still deciding on doesn\'t belong on a form.',
      thanks:{mood:'proud', text:'Good. That\'s line one of every form we\'ll ever fill in, and you\'ve typed it once.'}},
    {id:'d-contact', t:'Who they should call', who:'june', mood:'happy', set:'shop-C',
      hi:'My turn! When a vendor has a question, who do they call?',
      why:'I drop these into vendor forms for you when you click, so you never type your phone number forty times again.',
      fields:[['contact_name','Your name','First and last',{autocomplete:'name'}],['phone','Business phone','(555) 555-0100',{type:'tel', autocomplete:'tel'}],['email','Business email','you@yourstore.com',{type:'email', autocomplete:'email'}]],
      skip:'Don\'t want your own cell on forms? Wait until you have a store number. Vendors keep whatever you give them.',
      thanks:{mood:'celebrating', text:'Saved. Your thumbs can thank me later.'}},
    {id:'d-address', t:'Where the store is', who:'walt', mood:'happy', set:'shop-C',
      hi:'Where do the boxes go? Give me the address the delivery driver would use.',
      why:'Vendors ship here, and they check it against your other papers. Same address everywhere means fewer lost boxes.',
      fields:[['street','Street','100 Main St',{autocomplete:'street-address'}],['city','City','Anytown',{autocomplete:'address-level2'}],['state','State','WI',{maxlength:'40', autocomplete:'address-level1'}],['zip','ZIP','54409',{inputmode:'numeric', maxlength:'10', autocomplete:'postal-code'}]],
      skip:'Still looking for a building? Leave it. Come back when you have the keys.',
      thanks:{mood:'proud', text:'Got it. I\'ll keep an eye out for the truck.'}},
    {id:'articles', who:'roscoe', mood:'happy', set:'roscoe-A',
      hi:'Paperwork buddy! Got the filing that made your business official? Articles of organization, if you\'re an LLC.',
      why:'It proves the business exists and who owns it. Banks ask for it, some publishers ask for it, and one day a buyer will.',
      skip:'Sole proprietor? There\'s usually nothing like this to file, so tap "Don\'t need it" and we move on.',
      thanks:{mood:'proud', text:'Look at that. You exist, legally speaking. I\'ve had clients who couldn\'t say the same.'}},
    {id:'ein', who:'margot', mood:'happy', set:'margot-A',
      hi:'Could you find me the IRS letter with your EIN on it? It\'s a one-page notice, usually called CP 575.',
      why:'It shows vendors and banks the exact name and number the IRS has for you. One look, and they stop asking.',
      fields:[['ein','Your EIN','12-3456789',{inputmode:'numeric', maxlength:'10', autocomplete:'off'}]],
      skip:'No EIN yet? It\'s free on IRS.gov, so never pay a website for one. Come back when you have it.',
      thanks:{mood:'proud', text:'Perfect. I\'ll keep it with your name, so the two always match.'}},
    {id:'permit', who:'margot', mood:'thinking', set:'margot-A',
      hi:'Next, your seller\'s permit. May I have the number, and a copy if it\'s handy?',
      why:'It\'s the state saying you may sell and collect sales tax. It also goes on the certificate that lets you buy stock without paying tax on it.',
      fields:[['seller_permit','Seller\'s permit number','On the permit itself',{autocomplete:'off', maxlength:'40'}]],
      skip:'Only skip it if nothing you sell is taxable. If you\'re not sure, ask your state\'s revenue department first.',
      thanks:{mood:'happy', text:'Thank you. That\'s the one vendors look for first.'}},
    {id:'s211', who:'roscoe', mood:'thinking', set:'roscoe-A',
      hi:'Here\'s one people forget: the resale certificate. Pick one vendor you buy from. Have you signed one for them?',
      why:'No certificate, and the vendor has to charge you sales tax on things you\'re only going to resell. That\'s your margin walking out the door.',
      skip:'It\'s only for things you resell. A desk or a vacuum for the store? You pay the tax on those. I\'d love to tell you otherwise.',
      thanks:{mood:'celebrating', text:'Beautiful. One vendor down. Do the same for each new one.'}},
    {id:'storefront', who:'june', mood:'celebrating', set:'shop-E',
      hi:'Photo time! Can you grab the sign, the front door with your hours, and a full shelf?',
      why:'Wholesale vendors only sell to real stores. Three pictures settle it, and I can reuse them for your posts.',
      skip:'Not open yet? Wait for the sign and full shelves. An empty room makes a weak case.',
      thanks:{mood:'happy', text:'Oh, that\'s a good-looking store. Vendors are going to believe you now.'}},
    {id:'signature', who:'walt', mood:'thinking', set:'shop-C',
      hi:'Sign here for me? Just the once, then it\'s ready for the paper forms.',
      why:'A form with no signature comes right back, and you wait all over again. This way it\'s there when you need it.',
      skip:'Some vendors only take real ink. For those, print it and sign by hand. And never sign a form you haven\'t read.',
      thanks:{mood:'happy', text:'Better than mine. Mine looks like a chicken crossed the page.'}},
    {id:'lease', who:'roscoe', mood:'happy', set:'roscoe-A',
      hi:'Do you rent or own the place? I\'d like the first page and signature page of the lease, or the deed.',
      why:'It proves you\'re really at that address. I also like knowing the day a lease ends before the landlord brings it up.',
      skip:'Working from home, with nobody asking? Leave it until somebody does. You can black out the rent either way.',
      thanks:{mood:'proud', text:'Filed. Put the end date in too, and nobody gets to surprise you.'}},
    {id:'w9', who:'margot', mood:'happy', set:'margot-A',
      hi:'Would you fill in a W-9 for me? It\'s one page, and you\'ll send the same copy every time.',
      why:'Anyone who pays your business, for an event or a refund by check, needs it for their own taxes.',
      skip:'It can wait until someone who\'s going to pay you asks. Use your EIN on it, not your Social Security number.',
      thanks:{mood:'proud', text:'Lovely. The next time someone asks, your answer takes ten seconds.'}},
    {id:'coi', who:'augustus', mood:'thinking', set:'den-A',
      hi:'Ask your insurance agent for a certificate. One page. They print it, and they get to feel useful.',
      why:'Landlords, schools and event halls want to see it before they let you in the door. Having it means you can say yes that day.',
      skip:'If nobody has asked, it can wait. The insurance itself is the part that shouldn\'t.',
      thanks:{mood:'proud', text:'Good. I\'ve needed one of these twice in sixty years. Both times, that morning.'}},
    {id:'san', who:'sam', mood:'thinking', set:'shop-D',
      hi:'Um, do we have a SAN? It\'s like a street address, but for the book business.',
      why:'Some publishers use it to know which store an order is for. If we have it, I can stop guessing.',
      fields:[['san','SAN','123-4567',{autocomplete:'off', maxlength:'12'}]],
      skip:'Lots of forms call it optional. Don\'t buy one until a vendor really needs it.',
      thanks:{mood:'celebrating', text:'We have a number! That feels very official.'}},
    {id:'refs', who:'augustus', mood:'happy', set:'den-A',
      hi:'You want to pay later. So, who can say you\'ve paid before? Three vendors and your bank will do.',
      why:'Credit is somebody else\'s trust, written down. They will call these people, so ask them first.',
      skip:'If you pay up front, nobody needs this. Paying up front is a fine way to sleep.',
      thanks:{mood:'proud', text:'Good names. Keep them happy. They\'re worth more than the furniture.'}},
    {id:'financials', who:'augustus', mood:'thinking', set:'den-A',
      hi:'One page with last year\'s sales on it. Not the whole tax return. Nobody deserves that.',
      why:'It helps a vendor decide how much credit to give you, and keeps the rest of your business your own.',
      skip:'First year? There\'s nothing to show yet. Pay up front until there is.',
      thanks:{mood:'happy', text:'There it is. The number is the number. We build from there.'}}
  ];
  if (typeof module !== 'undefined' && module.exports) module.exports = ASKS;
  else root.SSAsks = ASKS;
})(typeof window !== 'undefined' ? window : this);
