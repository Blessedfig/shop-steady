# Minimum wage: sources

The pay check in `app/shifts.js` (`payOk`) asks before saving pay below these. Checked on 2026-12-26.

| Rule | Figure | Source | Status |
|---|---|---|---|
| Federal minimum wage | $7.25 an hour | Already in the app (`app/payroll.js` RATES.minWage). The Wisconsin page below says the same figure. | used for every state |
| Wisconsin minimum wage | $7.25 an hour | https://dwd.wisconsin.gov/er/labor-standards/wages-deductions/minimum-wage ("Rates as of 7/24/09") | confirmed |
| Wisconsin opportunity wage | $5.90 an hour, under 20, first 90 consecutive days of the job or until they turn 20, whichever comes first | same DWD page | confirmed |

No other state's minimum is in the app yet. Other states get the federal figure and "many states set a higher one".
Add a state only after reading it on that state's own labor site, and list it here.
