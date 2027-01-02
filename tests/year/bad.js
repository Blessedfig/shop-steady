// The second year, a bad one (Feb 2028 to Jan 2029), on top of the ordinary one: slow sales, road work out front, a clerk
// who quits after three weeks, a manager who walks out, bills and taxes paid late, a burst pipe that shuts the store for
// two weeks, three days typed late after a power cut, a week with nobody typing, one clerk whose drawer is short.
//   YEAR_KIND=bad node tests/year/run-year.js 2028-02-01 2029-01-31     (run-year.js reads the hooks below)
const SLOW = {1:.65, 2:.62, 3:.6, 4:.45, 5:.45, 6:.45, 7:.65, 8:.6, 9:.65, 10:.7, 11:.68, 12:.7};
const factor = d => d < '2028-02-01' ? 1 : SLOW[+d.slice(5, 7)];
const SHUT = [['2028-02-09', '2028-02-09'], ['2028-07-10', '2028-07-22'], ['2028-10-09', '2028-10-10']];
const shut = d => SHUT.some(([a, b]) => d >= a && d <= b);
// days whose sales were typed late, and the day somebody typed them
const LATE = {'2028-09-12':'2028-09-15', '2028-09-13':'2028-09-15', '2028-09-14':'2028-09-15', '2028-10-11':'2028-10-16', '2028-10-12':'2028-10-16', '2028-10-13':'2028-10-16', '2028-10-14':'2028-10-16'};
const AM = ['09:00', '17:00'], PM = ['15:00', '20:00'], SAT = ['10:00', '16:00'];
const CREW = {
  Priya:{email:'priya@test.local', from:'2027-08-30', to:'2028-04-17', wk:{1:AM, 2:AM, 3:AM, 4:AM}},
  Tara:{email:'tara@test.local', from:'2027-06-01', to:'2028-08-19', wk:{1:PM, 2:PM, 4:PM, 6:SAT}},
  Ben:{email:'ben@test.local', from:'2028-02-21', to:'2028-03-10', wk:{3:PM, 5:PM, 6:PM}},
  Lena:{email:'lena@test.local', from:'2028-05-08', wk:{1:PM, 3:PM, 5:PM, 6:['12:00', '18:00']}},
  Dana:{email:'owner@test.local', wk:{1:AM, 2:AM, 3:AM, 4:AM, 5:['09:00', '15:00'], 6:SAT}},
};
// Dana works Fridays until the manager walks out; then every day nobody else opens
const works = (n, d, wd) => n !== 'Dana' ? !!CREW[n].wk[wd] : d <= '2028-04-17' ? wd === 5 : wd !== 6 || d > '2028-08-19';
const LENA_SICKWEEK = d => d >= '2028-10-11' && d <= '2028-10-14';
const RATES = {Priya:18.5, Tara:12, Ben:11.5, Lena:12.5};
// bills: the day each was really paid (the rest on their usual day)
const RENT = {'2028-03':'2028-03-09', '2028-04':'2028-04-14', '2028-05':'2028-06-02', '2028-06':'2028-06-23', '2028-07':'2028-07-27', '2028-08':'2028-08-15'};
const TEAM = {'2028-02-21':{n:'Ben', tier:'staff', pin:'6412', email:'ben@test.local', rate:11.5}, '2028-05-08':{n:'Lena', tier:'staff', pin:'7905', email:'lena@test.local', rate:12.5}};
const LAST = {'2028-03-13':['Ben', '2028-03-10'], '2028-04-18':['Priya', '2028-04-17'], '2028-08-05':['Tara', '2028-08-19']};
const PAID_LATE = {'2028-06-16':'2028-06-26'}; // payroll for June 1 to 15 waited ten days
const SALES_TAX = ['2028-05-24', '2028-07-28', '2028-11-20', '2029-01-28'], INCOME_TAX = {'2028-04-14':'Apr 15', '2029-01-12':'Jan 1'}; // the June and September payments were skipped
const SPENT = 47000; // what Dana took home in 2027, so the year starts with a thin cushion
module.exports = {factor, shut, LATE, CREW, works, LENA_SICKWEEK, RATES, RENT, TEAM, LAST, PAID_LATE, SALES_TAX, INCOME_TAX, SPENT, SHUT};
// The moments the bots play (moment.sh with YEAR_KIND=bad): one real bad day each, on the records of everything before it.
const DANA = 'Dana, 48, owner of Pine Street Books for eleven years. Good with people, tired of paperwork, worried about money, on a laptop.';
module.exports.MOMENTS = [
  {day:'2028-03-14', hm:'20:40', t:'A clerk who quit by text, and a drawer that kept coming up short', who:{
    yowner:[DANA, ['Ben stopped coming after three weeks. Make sure his access ends and work out what he is still owed, and by when.', 'The drawer was short again and again in the last three weeks. Find out when, by how much in all, and who closed those nights, without accusing anyone wrongly.', 'January, February and March are far below last year: find out how far, and how long the money lasts if it goes on like this.', 'Was everybody paid for every pay period since New Year? Make sure.']]}},
  {day:'2028-04-18', hm:'20:40', t:'The manager walked out yesterday', who:{
    yowner:[DANA, ['Priya left yesterday without notice. End her access tonight and work out her last pay.', 'Find out everything only she did, and who does it tomorrow.', 'Cover the next two weeks of opening shifts with the people you have left.', 'What did she leave half done? Orders, requests, counts, notes.', 'April rent was paid two weeks late. Is that written down right?']],
    ystaff:['Tara, 17, clerk since last June, on her phone. Just heard the manager is gone.', ['Find out who to ask now that the manager left.', 'See who opens and closes this week, and whether your own shifts changed.', 'A customer is angry that an order is late: find it and say something true.'], 'tara@test.local']}},
  {day:'2028-05-25', hm:'20:40', t:'Road work out front, rent not paid, taxes late', who:{
    yowner:[DANA, ['May rent is not paid yet. What is overdue right now, in all, and what should be paid first?', 'The first-quarter sales tax was paid almost a month late. Find out what that costs and how to avoid it next time.', 'Decide whether you can pay the June income tax payment, and what happens if you skip it.', 'Sales are less than half of last May because the street is closed. Work out what to cut, and how long you can hold on.', 'You want to put $4,000 of your own money into the store. Write it down the right way.']]}},
  {day:'2028-07-24', hm:'20:40', t:'Open again after a burst pipe shut the store for two weeks', who:{
    yowner:[DANA, ['Write down what the burst pipe cost: about $3,400 of ruined books, a $1,150 plumber bill, and two weeks closed. Get it ready for the insurance company.', 'How much did being closed cost in sales?', 'Should you pay your staff for the two weeks you were closed? Find out and do what is right.', 'Customers waited two weeks for their orders. Find who to call first.', 'The insurance company will pay $4,100 next month. Where does that go?']],
    ystaff:['Lena, 24, clerk since May, on her phone.', ['First day back: find out what you have to do and what changed.', 'See whether you get paid for the days the store was closed.', 'A customer asks about a hold from before the flood: find it.'], 'lena@test.local']}},
  {day:'2028-10-16', hm:'20:40', t:'Back after a week in bed', who:{
    yowner:[DANA, ['You were sick for a week. See what happened while you were gone.', 'Check that the sales typed in today for last week are right, day by day.', 'Skipped: the June and September income tax payments. Find out what you owe now and what the penalty is.', 'Set things up so the store can run a week without you next time.', 'Can you afford to keep Lena through the winter?']]}},
  {day:'2028-12-31', hm:'20:40', t:'The last night of a bad year', who:{
    yowner:[DANA, ['Did the store lose money this year? How much, and why?', 'Compare the year with 2027, month by month.', 'Decide whether to go on: what would have to change for the store to make money next year?', 'Do what has to be done tonight to close the year.', 'How much do you still owe, and to whom?']]}},
  {day:'2029-01-15', hm:'20:40', t:'Tax papers for a year with a loss', who:{
    yowner:[DANA, ['Get everything the accountant needs for 2028, and check it is right.', 'The store lost money or barely made any: what does that mean for your taxes and for the payments you skipped?', 'Send the year\'s tax forms to everyone who worked in 2028, also Ben, Priya and Tara, who left.', 'Set what the store needs to sell each month in 2029.']]}},
];
