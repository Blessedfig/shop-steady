// The year's moments for the bots: each is one real day in the store's life, played by two or three people in the same
// store, on the records everyone before them left. Between moments run-year.js lives the ordinary days.
//   day, time; who: the login's driver (yowner, ymgr, ystaff), the person, and what they want. Never where it is in the app.
const DANA = 'Dana, 47, has owned Pine Street Books for ten years. Good with people, tired of paperwork, on a laptop.';
const MAX = 'Max, 33, store manager, practical and quick, on the store\'s tablet.';
const KAYLA = 'Kayla, 20, part-time clerk and student, on her phone.';
module.exports = [
  {day:'2027-01-14', hm:'20:40', t:'Closing out 2026 and the January 15 tax payment', who:{
    yowner:[DANA, ['See how 2026 went in full: sales, costs, what was left, next to what the accountant will ask for.', 'Get the 2026 papers together for the accountant and find out what is missing.', 'Find out what forms staff and the government get in January and by when.', 'Record the January income tax payment of $900.', 'Close December so nobody changes it by mistake.']],
    ymgr:[MAX, ['See what the slow weeks look like compared to December and plan fewer hours for next week.', 'Two holiday gift returns came in with no receipt: handle one of them.', 'Count part of the stock before the year gets going.', 'Leave Dana a note on the day.']]}},
  {day:'2027-02-16', hm:'20:40', t:'Slow month, cash is tight', who:{
    yowner:[DANA, ['Will there be enough money for rent, pay and taxes through April? Say how you know.', 'Decide how much you can spend on spring books.', 'See whether last month made or lost money and why.', 'Correct an expense you typed wrong last month (the January electric bill was $20 more).']],
    ystaff:[KAYLA, ['See how many hours you worked in January and what you got paid.', 'Ask for a week off in March for spring break.', 'A customer asks about an order from January: find it and tell them where it is.', 'Get a book request down for someone.']]}},
  {day:'2027-03-15', hm:'20:40', t:'Just after the clocks changed (Sunday, March 14)', who:{
    ymgr:[MAX, ['Check last week\'s hours for everybody, including the weekend the clocks changed.', 'Fix a day where someone\'s stop time was wrong by an hour.', 'Say yes or no to time off people asked for and cover the days.', 'See which customer orders have been sitting too long and deal with the oldest.']],
    yowner:[DANA, ['Compare this March with last March so far.', 'Check what every customer with store credit or a gift card is owed.', 'Check what you still owe anyone.']]}},
  {day:'2027-04-12', hm:'20:40', t:'Tax week', who:{
    yowner:[DANA, ['Your accountant wants the final 2026 numbers: sales, every expense by kind, stock bought, miles, what you took out. Get them out of the app.', 'Work out the first payment for 2027 and record it.', 'File the January to March sales tax and mark it paid.', 'Make sure the 2026 numbers did not change since January.']],
    ymgr:[MAX, ['Plan the next story time with sign-ups.', 'See how the last three events went and whether they were worth it.', 'Check the week ahead and who opens.']]}},
  {day:'2027-05-13', hm:'20:40', t:'Kayla\'s last week', who:{
    yowner:[DANA, ['Kayla\'s last day is tomorrow: make sure she gets her last pay, and that her access ends.', 'Work out who covers her days until someone new starts.', 'Write down what she knew that nobody else does.', 'Start looking for her replacement.']],
    ystaff:[KAYLA, ['See your hours and pay before you leave, and keep a copy.', 'Hand over what you were in the middle of.', 'Find out how to get your tax form next January after you have left.']]}},
  {day:'2027-06-14', hm:'20:40', t:'New summer clerk, two weeks in', who:{
    yowner:[DANA, ['See how the new clerk, Tara (17), is doing and what she still has to learn.', 'Check that her hours fit the rules for her age this summer.', 'Record the June income tax payment.', 'See how the year is going against last year so far.']],
    ystaff:['Tara, 17, started June 1 as a summer clerk, on her phone.', ['Find out what you are supposed to do today and what you have not learned yet.', 'See your pay so far.', 'Look up how to handle a return.', 'Tell the manager you cannot work a day next week.'], 'tara@test.local']}},
  {day:'2027-07-06', hm:'20:40', t:'After the summer festival weekend', who:{
    ymgr:[MAX, ['See how the busy week went next to an ordinary one.', 'Reorder what is running out.', 'Check everybody\'s hours for the last pay period, Sam got a raise on July 1.', 'Close out the customer orders that were picked up.']],
    yowner:[DANA, ['Half the year is over: what did the store make, and what can you pay yourself?', 'Look at how the spring events and gift cards did.', 'Plan a week off in August and who is in charge.']]}},
  {day:'2027-08-26', hm:'20:40', t:'The manager leaves, a new one starts Monday', who:{
    ymgr:[MAX + ' Tomorrow is his last day.', ['Hand over everything the next manager needs.', 'Make sure nothing is left open: orders, drawer counts, time fixes, requests.', 'See your own hours and pay one last time.']],
    yowner:[DANA, ['Get ready for Priya, the new manager, who starts Monday: what she can see and decide.', 'Make sure Max\'s access ends after tomorrow.', 'Find what only Max did and who does it from now on.']]}},
  {day:'2027-09-15', hm:'20:40', t:'New manager\'s third week', who:{
    ymgr:['Priya, 41, the new store manager since August 30; has run a shop before but never this one. On the store\'s tablet.', ['Work out how this store has done all year, never having seen it before.', 'Find out which regulars matter and what they are waiting for.', 'Look up what Max decided about returns and limits before you came.', 'Plan next week\'s schedule.'], 'priya@test.local'],
    yowner:[DANA, ['Record the September income tax payment.', 'See what Priya did in her first weeks.', 'Look at whether you can afford a part-timer for the holidays.']]}},
  {day:'2027-10-20', hm:'20:40', t:'Getting ready for the holidays', who:{
    ymgr:['Priya, 41, store manager since August. On the store\'s tablet.', ['Look back at last November and December: what sold, which days were busiest, how many people worked.', 'Decide what to order for the holidays and how much you may spend.', 'Plan the extra hours and hire-by date.', 'Set the holiday opening hours.'], 'priya@test.local'],
    yowner:[DANA, ['Check whether the money is there to stock up.', 'File the July to September sales tax.', 'Rehire Kayla for the season: bring her back without losing her old records.']]}},
  {day:'2027-11-27', hm:'20:40', t:'The night of Small Business Saturday', who:{
    ymgr:['Priya, 41, store manager. On the store\'s tablet, tired, shop just closed.', ['See how today went next to other Saturdays and last year\'s same day.', 'Two customers say they paid for orders in October and never heard back. Find them.', 'Make sure pay is right for the holiday week.', 'Get ready for tomorrow.'], 'priya@test.local'],
    ystaff:['Kayla, 20, back for the season since November 15, on her phone.', ['Get back into the app after half a year away.', 'See if your old hours are still there.', 'Sell a gift card and look up an old one.', 'Write down a customer\'s Christmas list.'], 'staff@test.local']}},
  {day:'2027-12-22', hm:'20:40', t:'The last rush and the year-end choices', who:{
    yowner:[DANA, ['Find out what to do before December 31 to pay less tax, and whether it is worth it.', 'See how much the store made this year so far next to last year.', 'How much is owed on gift cards right now?', 'Sam is leaving on December 31: make sure everything is ready.']],
    ymgr:['Priya, 41, store manager. On the store\'s tablet.', ['Which customer orders will not make it by Christmas? Tell those people.', 'Find the time to fix three wrong drawer counts from this month.', 'Plan the week between the holidays.'], 'priya@test.local']}},
  {day:'2027-12-31', hm:'20:40', t:'New Year\'s Eve', who:{
    yowner:[DANA, ['Close out the year: what has to be counted, written down or paid today.', 'Write down what stock is worth tonight.', 'Look at the whole year, month by month.', 'Set a goal for 2028.']],
    ymgr:['Priya, 41, store manager. On the store\'s tablet.', ['Do the last closing of the year.', 'Make next week\'s schedule without Sam and with the store closed January 1.', 'Leave the team a thank-you.'], 'priya@test.local']}},
  {day:'2028-01-18', hm:'20:40', t:'A new year on top of the old one', who:{
    yowner:[DANA, ['2027 is over: get everything the accountant needs, and check it is right.', 'Send last year\'s tax forms to everyone who worked in 2027, also the ones who left.', 'Compare 2027 with 2026.', 'Record the January payment and see what the first payments for 2028 will be.', 'Make sure nothing from last year is still open.']],
    ymgr:['Priya, 41, store manager. On the store\'s tablet.', ['Get the store going in January: hours, schedule, stock.', 'Look up a customer order from last spring.', 'Clean up lists that got long over the year.'], 'priya@test.local']}},
];
if (require.main === module) module.exports.forEach(m => console.log(m.day, m.t, '·', Object.entries(m.who).map(([k, v]) => k).join(', ')));
