// Extras for a tutorial (learnkit.js reads this). Keyed 'lesson:<id>' or 'guide:<id>'. Everything here is optional:
// nothing shows until the person taps it, and a tutorial without an entry looks the same as before.
//   exec    the executive summary: 3 to 5 lines a busy owner reads in 20 seconds (shown at the end, and first in Simple steps)
//   simple  "Simple steps": plain, literal wording. One action per step. No jokes, no figures of speech, no pictures.
//           Each is {t, act?}. act names one of the step actions below, so the same button shows in both views.
//   acts    the step actions, keyed by the full tutorial's step key (s0, s1...). Each is a list, shown under that step as
//           "Do it here": {fill:'insurance'|'loan'|'permit'|'vendor', ...} types the answer in place and saves it to the
//           real screen; {connect:'shopify'} opens the app's own connect screen; {show:[{href, sel, say, open?}]} dims the
//           real screen and points at each box in turn; {site:url, helper:true} opens the vendor's page, where the
//           browser helper can fill the boxes.
// The first three tutorials (Dec 4 trial, Christian): Insurance, Loans, Faire. Add more by copying an entry.
window.SSLearnData = (function(){
  const RECORDS_SHOW = [
    {href:'#/records', sel:'#rec-addbtn', say:'This is the Business records screen. Tap "Add one by hand".'},
    {sel:'#rec-add [name=kind]', open:'#rec-addbtn', say:'Pick "Insurance" here.'},
    {sel:'#rec-add [name=title]', open:'#rec-addbtn', say:'Type the kind of policy, for example "Business owner\'s policy".'},
    {sel:'#rec-add [name=party]', open:'#rec-addbtn', say:'Type the insurance company or your agent.'},
    {sel:'#rec-add [name=renews_on]', open:'#rec-addbtn', say:'Type the renewal date. The app reminds you on Home 60 days before.'},
    {sel:'#rec-add button[type=submit]', open:'#rec-addbtn', say:'Tap Add. That is all.'}];
  const LOANS_SHOW = [
    {href:'#/loans', sel:'#loan-add [name=kind]', say:'This is the Loans screen. Pick what kind it is: a bank loan, an advance like Shopify Capital, a line of credit, a credit card, or your own money.'},
    {sel:'#loan-add [name=lender]', say:'Type who lent it, for example the bank\'s name.'},
    {sel:'#loan-add [name=started]', say:'Type the date you got the money.'},
    {sel:'#loan-add [name=amount]', say:'Type how much you got.'},
    {sel:'#loan-add [name=rate]', say:'Bank loan or card: type the yearly rate. Advance: type the fixed fee in the box to the left instead.'},
    {sel:'#loan-add button[type=submit]', say:'Tap Add. Do this once for each loan, advance and card.'}];
  const PERMIT_SHOW = [
    {href:'#/bizinfo', sel:'#bizinfo [name=seller_permit]', say:'Type your Wisconsin seller\'s permit number here. Faire calls it a "resale tax ID".'},
    {sel:'#bizinfo button[type=submit]', say:'Tap Save. The browser helper can then type it into Faire for you.'}];

  // cues-data.js (loaded earlier) adds the body-language lessons' extras as window.SSCuesLearn
  return Object.assign({
    'lesson:insurance': {
      exec:['A Business Owner\'s Policy (BOP) covers your stock and fixtures, injuries to customers, and your bills while you are closed after a covered disaster.',
        'What you get back depends on three things: the limit, the deductible, and replacement cost versus actual cash value.',
        'Insure your stock at its holiday peak, at cost. Too little coverage cuts every claim.',
        'Premiums are a full write-off. Review the policy with an independent agent every year at renewal.'],
      simple:[
        {t:'Find your insurance policy. It is a paper or a PDF from your insurance company.'},
        {t:'Type the company name, the yearly price, and the renewal date into the app.', act:'s0'},
        {t:'Add up what your stock is worth in November at what you paid for it. Add your shelves and computers.'},
        {t:'Look on the policy for the "contents" limit. It should be the same as your total or more.'},
        {t:'Call your insurance agent. Ask: "Is my policy replacement cost?"'},
        {t:'Ask: "Is employee theft covered? Is flood covered? Is business income covered, and for how long?"'},
        {t:'Write down each answer.'},
        {t:'Save the yearly price as an Insurance expense.', act:'s4'}],
      acts:{
        s0:[{fill:'insurance'}, {show:RECORDS_SHOW}],
        s4:[{fill:'insurance'}, {show:RECORDS_SHOW}]}},

    'lesson:loans': {
      exec:['Compare loans by the yearly rate (APR), not the monthly payment. A "small fixed fee" paid back in months can cost 30% a year.',
        'Only the interest or fee is a write-off. Paying back the amount you borrowed is not.',
        'Pay off the most expensive loan first, once your cash cushion is built.',
        'Before you sign: look for a personal guarantee, collateral and a prepayment penalty. The SBDC checks offers for free.'],
      simple:[
        {t:'Get every loan paper, advance offer and credit card statement for the business.'},
        {t:'Type each one into the app: who lent it, how much, the date, and the rate or fee.', act:'s0'},
        {t:'Look at the yearly rate the app works out for each one.'},
        {t:'Find the one with the highest yearly rate. Pay that one off first, after you have one month of bills saved.'},
        {t:'Before you sign a new loan, ask: "Am I signing for it personally? What do you take if I can\'t pay? Is there a fee to pay it off early?"'},
        {t:'Before you take an advance, call the SBDC. It is free. Ask if a microloan would cost less.'}],
      acts:{
        s0:[{fill:'loan'}, {show:LOANS_SHOW}]}},

    'guide:faire': {
      exec:['Faire is one wholesale website with thousands of small brands. You buy from many makers with one checkout.',
        'You need a real store, your seller\'s permit number (Faire calls it a resale tax ID) and a store photo.',
        'Each brand sets its own minimum. This store pays on Net 60 terms.',
        'The Faire app in Shopify brings products in. Check costs with the Product fixer afterward.'],
      simple:[
        {t:'Go to faire.com. Tap "Sign up" at the top right.', act:'s0'},
        {t:'Fill in the form with your store name, address and yearly sales. Tap the button to finish.'},
        {t:'Find your seller\'s permit number. Save it in the app.', act:'s1'},
        {t:'On Faire, go to Settings, then Profile, then Resale credentials. Tick "I am reselling products". Type the permit number. Tap Save.'},
        {t:'Place your first order. Faire checks your store after this order.'},
        {t:'In the app, mark Faire as a vendor you use.', act:'s2'},
        {t:'In Shopify, add the app "Faire: Buy Wholesale". Tap "Connect Faire account".', act:'s3'}],
      acts:{
        s0:[{site:'https://www.faire.com/', helper:true, t:'Open Faire\'s sign-up'}],
        s1:[{fill:'permit'}, {show:PERMIT_SHOW}, {site:'https://www.faire.com/', helper:true, t:'Open Faire'}],
        s2:[{fill:'vendor', name:'Faire', terms:'Net 60'}],
        s3:[{connect:'shopify'}]}}
  }, window.SSCuesLearn || {}, window.SSCounterLearn || {}, window.SSBackroomLearn || {}, window.SSShiftLearn || {}, window.SSStockLearn || {}, window.SSUpkeepLearn || {}, window.SSStaySafeLearn || {});
  }, window.SSCuesLearn || {}, window.SSCounterLearn || {}, window.SSBackroomLearn || {}, window.SSShiftLearn || {}, window.SSSecurityLearn || {});
})();
