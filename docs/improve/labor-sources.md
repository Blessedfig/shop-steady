# Minimum wage: sources

The pay check in `app/shifts.js` (`payOk`) asks before saving pay below these. Checked on 2026-12-26.

| Rule | Figure | Source | Status |
|---|---|---|---|
| Federal minimum wage | $7.25 an hour | Already in the app (`app/payroll.js` RATES.minWage). The Wisconsin page below says the same figure. | used for every state |
| Wisconsin minimum wage | $7.25 an hour | https://dwd.wisconsin.gov/er/labor-standards/wages-deductions/minimum-wage ("Rates as of 7/24/09") | confirmed |
| Wisconsin opportunity wage | $5.90 an hour, under 20, first 90 consecutive days of the job or until they turn 20, whichever comes first | same DWD page | confirmed |

Dec 31, 2026 (fixw40, r01): five states' minimums are in `app/facts.js` (MINW, `A.stateMinWage`, `A.minWageSay`), shown on the hiring true-cost page with "Your city may be higher". Every other state gets the federal figure and "many states and some cities are higher, so check yours".

| State | rate | official source | note |
|---|---|---|---|
| Wisconsin | $7.25 | https://dwd.wisconsin.gov/er/labor-standards/wages-deductions/minimum-wage | same as federal |
| Texas | $7.25 | https://twc.texas.gov/jobseekers/texas-minimum-wage-law ("The federal minimum wage is $7.25 per hour") | Texas adopts the federal rate |
| Illinois | $15.00 | https://labor.illinois.gov/mwl ("$15.00 per hour for workers 18 years of age and older") | no 2027 change on the page |
| Minnesota | $11.41 (2026), $11.87 from Jan 1, 2027 | https://www.dli.mn.gov/campus-connect/minimum-wage-2026 and https://dli.mn.gov/news/minimum-wage-rate-adjusted-inflation-jan-1-2027 ("$11.87 an hour for all employers in the state") | one rate for all employers |
| Ohio | $11.40 from Jan 1, 2027 | https://dam.assets.ohio.gov/image/upload/com.ohio.gov/DICO/WageAndHour/2027_Minumum_Wage_Poster.pdf ("A Minimum Wage of $11.40 per hour"; employers grossing under $419,000 pay the federal rate) | the 2026 rate was not read on an official page, so before Jan 1, 2027 the app names only the 2027 rate |
| Michigan | $15.00 from Jan 1, 2027 | https://www.michigan.gov/leo/news/2026/12/03/michigan-minimum-wage-set-to-increase-on-jan-2027 and https://www.michigan.gov/leo/bureaus-agencies/ber/wage-and-hour/min-wage ("Effective January 1, 2027, the minimum wage rate is $15.00 per hour") | read Jan 1, 2027. Lower: ages 16 and 17 $12.75, tipped $6.30, training wage $4.25 under 20 for the first 90 days, so the pay check asks and never blocks |
Add a state only after reading it on that state's own labor site, and list it here.

# Payroll tax due dates: sources

Each saved pay run on the Payroll screen (`app/payroll.js`, `taxDueLine`) shows one line: the federal deposit date and the Form 941 date. Checked on 2026-12-26.

| Rule | What the app does | Source |
|---|---|---|
| Monthly depositor | Taxes on pay made in a month are due by the 15th of the next month. Used when the schedule is "Monthly" or "Not sure". | https://www.irs.gov/businesses/small-businesses-self-employed/employment-tax-due-dates |
| Semiweekly depositor | Pay made Wednesday to Friday: by the next Wednesday. Pay made Saturday to Tuesday: by the next Friday. | same IRS page |
| Weekend or holiday | A due date on a weekend or federal holiday moves to the next business day. | same IRS page; IRS Publication 15 (2027), "Deposits Due on Business Days Only", https://www.irs.gov/publications/p15 |
| New employers | Usually monthly in their first year (Publication 15, Monthly Deposit Schedule, "New employers"). The IRS tells each employer its schedule. | https://www.irs.gov/publications/p15 |
| Form 941 | Due the last day of the month after the quarter: April 30, July 31, October 31, January 31. | same IRS page; Publication 15 |
| Wisconsin unemployment (UCT-101) | Quarterly report and payment due by the end of the month after the quarter (April 30, July 31, October 31, January 31); a weekend or holiday moves it to the next business day. Other states: the line says "Check your state's unemployment quarterly due date" (no state dates in the app yet). Checked 2026-12-27. | DWD UI Employer Handbook, Part 4 Section 2, https://dwd.wisconsin.gov/ui201/t4201.htm |

| Wisconsin withholding (WT-6), doing payroll yourself | Monthly or quarterly filers: by the last day of the month after the period. Twice a month: pay dated the 1st to 15th by the last day of that month, the 16th on by the 15th of the next month. Once a year: no deposit report; pay with the WT-7 by January 31. The schedule is picked on Setup ("Monthly (or not sure)" by default; the DOR assigns it). Weekend or holiday: next business day (the app uses federal holidays). Checked 2026-12-27. | Wisconsin DOR Publication W-166, section 4.E "Filing Due Dates", https://www.revenue.wi.gov/DOR%20Publications/pb166.pdf |

Not in the line: the $100,000 next-day rule. The payroll service handles it.
Doing payroll yourself (Dec 27): the run's line shows the federal deposit as "employer share + withholding you typed = deposit", and Today's Needs you lists the coming federal deposit, Wisconsin WT-6 and the quarter's 941 and UCT-101 dates from the saved runs (`taxDates`, `taxNeeds`).
The date used is the day the pay left the bank ("Day it left the bank" on Mark as paid), or the payday before it is paid.

# Tipped wage, Form 940, workers' comp (fixw32, checked 2026-12-28)

| Rule | What the app does | Source |
|---|---|---|
| Tipped wage, federal | "Gets tips" on Change pay: pay from $2.13/h asks a tipped-wage question (wage + tips must reach $7.25), other states "check your state's tipped wage". | Federal FLSA cash wage $2.13 (from the lead's brief; the DOL page was not read this round) |
| Tipped wage, Wisconsin | At least $2.33/h; $2.13 only for a tipped opportunity employee; wage + tips must average $7.25 over the pay period. | https://dwd.wisconsin.gov/er/labor-standards/wages-deductions/minimum-wage |
| Form 940 | Doing payroll yourself: Needs you and each run's tax line show "Form 940 (federal unemployment) $X for <year> by Jan 31" (next business day). $500 or more FUTA in a quarter is deposited by the end of the next month instead. | https://www.irs.gov/businesses/small-businesses-self-employed/employment-tax-due-dates |
| Workers' comp, Wisconsin | Owner Needs you line once there are 3 employees or one person's pay runs reach $500 in a quarter, until "Workers' compensation insurance" is ticked on Payroll setup. | Same rule as the app's govpath "wcomp" step, https://dwd.wisconsin.gov/wc/employers/ |

# Labor as % of sales by kind of store (fixw34, checked 2026-12-28)

The Weekly summary (`app/weekly.js`, `laborBench`) says "Labor was N% of sales. Typical for <kind>: N-M%." only above the top of the range.

| Kind | Range used | Source |
|---|---|---|
| Independent bookstore | about 24% (line above 25%) | ABA ABACUS-18 highlights (already in the app) |
| Salon, barber, spa | 40-50% (pay and commissions) | Vagaro, "Hair Salon Profit Margins": payroll/commissions 40-50% of revenue, https://www.vagaro.com/learn/average-hair-salon-profit-margins. Lower view: Strategies puts service payroll (salaried, not commission) at 30-35% of total revenue, https://strategies.com/the-dirty-truth-about-salon-and-spa-service-payroll-costs. The app uses the wider pay-and-commission range. |
| Restaurant, café, bakery | 25-35% | Toast, "Restaurant Labor Cost": "ranges from about 25%-35%", https://pos.toasttab.com/blog/on-the-line/restaurant-labor-cost |
| Other shops (retail) | 13-17% | Chron, "What Is a Good Payroll Percentage for a Retail Store?" (2010 Forbes medians by retail kind, 12.6% to 16.6%), https://smallbusiness.chron.com/good-payroll-percentage-retail-store-78565.html |
| Other kinds (fitness, repair, child care, car lot...) | no checked figure: the 25% line with "check it next to your own weeks" | none yet |
