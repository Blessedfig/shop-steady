// Run: node tests/heard-words-test.js
// The word list that decides a Team voice post goes straight to a person (app/heard-data.js), and the same list on the
// server (supabase/functions/_shared/heard.js). Plainly worded harassment, touching, threats, unwanted advances, pay and
// tips taken, payback for speaking up and unsafe spots must be caught; ordinary griping about work must not.
const fs = require('fs');
const path = require('path');
const H = require('../app/heard-data.js');
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};

const straight = {
  harass: [
    'He grabbed me in the back room',
    'Max put his hand on my leg',
    'He touched my back',
    'Max keeps asking me out',
    'Max keeps texting me after work and I feel uncomfortable',
    'He makes me uncomfortable',
    'I was sexually harassed',
    'He keeps rubbing my shoulders',
    'She slapped my butt',
    'He hugged me and would not let go',
    'he brushes up against me at the register',
    'My manager keeps flirting with me',
    'A regular keeps hitting on me',
    'he asked me on a date again',
    'He won’t take no for an answer',
    'A customer keeps asking for my number',
    'he stares at my chest',
    'He keeps staring at me',
    'the owner called me a bitch',
    'My manager screams at me in front of customers',
    'I am being bullied',
    'He won’t leave me alone',
    'He texts me late at night',
    'He touched her hair',
    'he tells dirty jokes all shift',
  ],
  threat: [
    'He said he would hurt me',
    'She threw a stapler at me',
    'He cornered me by the safe',
    'He blocked my way out',
    'Someone was waiting for me by my car',
    'I am scared of him',
    'I’m afraid to come to work',
    'He slapped me',
    'He shoved me into a shelf',
    'He threatened to fire me',
    'they’re going to kill me, he said it to my face and he meant it',
  ],
  wages: [
    'They took my tips out of my check',
    'I was not paid',
    'She keeps our tips',
    'My tips are missing',
    'I never got my last check',
    'They still owe me money from November',
    'He makes us clock out and keep working',
    'Someone changed my timecard',
    'They docked my pay for being late',
    'I didn’t get paid for the meeting',
    'We don’t get paid overtime',
    'I have to work for free on Sundays',
  ],
  unfair: [
    'They cut my hours after I complained',
    'He took me off the schedule because I reported the leak and cut my shifts since I complained',
    'I got written up for calling in sick',
    'Ever since I spoke up I only get the worst shifts',
    'She said I could be fired if I talk to the owner',
    'We were told not to talk about pay',
    'He got back at me for it',
    'they make fun of my accent',
    'Max yells about my pregnancy',
  ],
  danger: [
    'The floor is wet and I slipped',
    'A customer fell on the stairs',
    'I don’t feel safe closing',
    'It is not safe back there',
    'the ladder is broken',
    'The back exit is blocked with boxes',
    'There are bare wires by the sink',
    'I cut my hand on the box cutter',
    'The outlet shocked me',
    'I almost passed out in the heat',
    'A drunk man would not leave',
  ],
  self: ['I want to die', 'they’d be better off dead without me, I mean I would be better off dead'],
};
for (const k in straight) for (const t of straight[k]) ok(H.seriousOf(t) === k, 'goes to a person (' + k + '): ' + t + (H.seriousOf(t) === k ? '' : '  -> ' + H.seriousOf(t)));

// Ordinary venting. One tap says "it isn't that", but if everyday gripes set it off, people stop trusting the alert.
const everyday = [
  'The printer jams every damn day',
  'Those customers are killing me',
  'I hate people who haggle over a $3 book',
  'the creepy basement needs a light',
  'we should hit the sale harder',
  'Closing alone on Saturdays is too much',
  'I need more hours',
  'My hours got cut this week',
  'Nobody told me the schedule changed',
  'Dana keeps texting me to cover shifts',
  'They keep calling me in on my day off',
  'The new hire never helps with the boxes',
  'I grabbed my coat and the hook fell off the wall',
  'Somebody took my stool from the back room',
  'The touch screen is slow',
  'Kids touch everything on the toy table',
  'My feet hurt by the end of the day',
  'The register drawer sticks',
  'This chair is uncomfortable',
  'We ran out of tape again',
  'The tip jar should be bigger',
  'We should get raises',
  'I think we are underpaid',
  'Can we get paid weekly?',
  'Customers ask me for a discount all day',
  'She asked me out to the store room to see the delivery',
  'He is always late',
  'The boss plays favorites',
  'I hate cleaning the bathroom',
  'The heat is broken in the back',
  'The back door sticks when it rains',
  'We need a taller ladder',
  'Sales fell off after the holidays',
  'I fell behind on the returns',
  'It is too hot upstairs',
  'Can we keep the safe key somewhere else',
  'The cash was not in the safe when I opened',
  'The checklist is a waste of time',
  'People keep asking if we price match',
  'I never get a Saturday off',
  'He never puts the cart back',
  'Hit me up when the new shipment lands',
  'The scanner stopped working',
  'We should put his books on the front table',
  'She put her hands on the desk and asked for a refund',
  'Customers look at my screen while I ring',
  'My check engine light is on so I may be late',
  'I like working through the back list',
  'Someone pushed the shelf crooked',
  'The music is too loud',
  'He takes long lunches',
  'I was told to call the vendor',
  'We threw away good boxes',
  'Our wifi is short on range',
  'The display looks bad',
  'I stood in the parking lot waiting for the delivery truck',
  'People read whole books and never buy',
  'The romance shelf should not be by the kids books',
  'Shorten the closing list please',
  'My coworker talks too much',
  'It hit me that we never dust the top shelf',
  'The rack stands too close to the door',
  'Guests upstairs keep asking for a late check out',
  'We don’t get paid enough to deal with this printer',
];
for (const t of everyday) ok(H.seriousOf(t) === null, 'ordinary griping is only sorted: ' + t + (H.seriousOf(t) ? '  -> ' + H.seriousOf(t) : ''));

// the server's copy is the same list
(async () => {
  const src = fs.readFileSync(path.join(__dirname, '../supabase/functions/_shared/heard.js'), 'utf8');
  const { H: S } = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
  const all = Object.values(straight).flat().concat(everyday);
  ok(all.every(t => S.seriousOf(t) === H.seriousOf(t)), 'the server checks with the same list');
  const t0 = Date.now();
  H.seriousOf('he told me about it and then '.repeat(140));
  ok(Date.now() - t0 < 300, 'a very long post is checked in a moment');
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
