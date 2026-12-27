# Minimum wage: sources

The pay check in `app/shifts.js` (`payOk`) asks before saving pay below these. Checked on 2026-12-26.

| Rule | Figure | Source | Status |
|---|---|---|---|
| Federal minimum wage | $7.25 an hour | Already in the app (`app/payroll.js` RATES.minWage). The Wisconsin page below says the same figure. | used for every state |
| Wisconsin minimum wage | $7.25 an hour | https://dwd.wisconsin.gov/er/labor-standards/wages-deductions/minimum-wage ("Rates as of 7/24/09") | confirmed |
| Wisconsin opportunity wage | $5.90 an hour, under 20, first 90 consecutive days of the job or until they turn 20, whichever comes first | same DWD page | confirmed |

No other state's minimum is in the app yet. Other states get the federal figure and "many states set a higher one".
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

Not in the line: the $100,000 next-day rule, and the Wisconsin WT-6 deposit schedule (the DOR assigns it). The payroll service handles both.
The date used is the day the pay left the bank ("Day it left the bank" on Mark as paid), or the payday before it is paid.
