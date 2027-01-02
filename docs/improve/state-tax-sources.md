# State sales tax base rates and tax-department links: sources

Checked on 2026-12-24 against each state's own tax/revenue site. These are the `BASE` and `DOR` tables in `app/facts.js`.
`BASE` is the statewide general rate on retail sales of goods (0 = no statewide sales tax). Local taxes often add to it.
Pages were read with an automated fetcher. Some show a cached copy from an earlier date in 2026.

| State | rate | official source URL | DOR link | status |
|---|---|---|---|---|
| AL | 4 | https://www.revenue.alabama.gov/sales-use/state-sales-use-tax-rates/ ("General: 4%") | https://www.revenue.alabama.gov | confirmed; DOR link added |
| AK | 0 | https://www.commerce.alaska.gov/web/dcra/OfficeoftheStateAssessor/AlaskaSalesTaxInformation.aspx ("The State of Alaska does NOT levy a sales tax. Several local municipalities ... do") | — | rate confirmed (state assessor page, Dept. of Commerce). No DOR link: tax.alaska.gov blocks automated reading (robots), so the page could not be opened |
| AZ | 5.6 | https://azdor.gov/sites/default/files/document/TPT_RATETABLE_07012026.pdf ("state's transaction privilege tax rate of 5.6%", tables effective July 1, 2026) | https://azdor.gov | confirmed (TPT, charged on the seller; county and city add to it) |
| AR | 6.5 | https://www.dfa.arkansas.gov/office/taxes/excise-tax-administration/sales-use-tax/sales-use-tax-rates/state-sales-use-tax-rates/ (6.500%) | https://www.dfa.arkansas.gov | confirmed; DOR link added |
| CA | 7.25 | https://cdtfa.ca.gov/taxes-and-fees/sut-rates-description.htm ("Total Statewide Base Sales and Use Tax Rate" 7.25%) | https://www.cdtfa.ca.gov | confirmed |
| CO | 2.9 | https://tax.colorado.gov/sites/default/files/documents/Sales_Tax_Guide_May_2026.pdf ("imposed at a rate of 2.9%") | https://tax.colorado.gov | confirmed |
| CT | 6.35 | https://portal.ct.gov/drs/sales-tax/tax-information ("general sales and use tax rate is 6.35%") | https://portal.ct.gov/drs | confirmed; DOR link added |
| DE | 0 | https://revenue.delaware.gov/business-tax-forms/doing-business-in-delaware/step-4-gross-receipts-taxes/ ("does not impose a state or local sales tax"; gross receipts tax on the seller instead) | https://revenue.delaware.gov | confirmed; DOR link added |
| DC | 6 | https://otr.cfo.dc.gov/release/notice-oct-1-2026-tax-changes ("will remain 6.0% through Sept. 30, 2027"; 7.0% from Oct. 1, 2027). Also the 2027 FR-800SE instructions | https://otr.cfo.dc.gov | confirmed; DOR link added. **Re-check before Oct 1, 2027** |
| FL | 6 | https://floridarevenue.com/taxes/taxesfees/Pages/sales_tax.aspx ("general state sales tax rate is 6%") | https://floridarevenue.com | confirmed |
| GA | 4 | https://dor.georgia.gov/taxes/business-taxes/sales-use-tax/tax-rates ("statewide rate of 4%") | https://dor.georgia.gov | confirmed |
| HI | — | https://tax.hawaii.gov/geninfo/countysurcharge/ | https://tax.hawaii.gov | left out of BASE: General Excise Tax is on the business, not a sales tax, and all four counties add a 0.5% surcharge, so the 4% state rate is never the total anywhere. DOR link added |
| ID | 6 | https://tax.idaho.gov/taxes/sales-use/online-guide/ ("Idaho's sales tax rate is 6%") | https://tax.idaho.gov | confirmed; DOR link added |
| IL | 6.25 | https://tax.illinois.gov/research/taxinformation/sales/rot/pio-101.html ("rate for general merchandise is 6.25%") | https://tax.illinois.gov | confirmed |
| IN | 7 | https://www.in.gov/dor/i-am-a/business-corp/sales-tax/ ("a seven percent sales tax") | https://www.in.gov/dor/ | confirmed |
| IA | 6 | https://revenue.iowa.gov/taxes/tax-guidance/general/iowa-taxfee-descriptions-and-rates ("Tax Rate: 6%") | https://revenue.iowa.gov | confirmed; **DOR link moved**: tax.iowa.gov now redirects (302) to revenue.iowa.gov |
| KS | 6.5 | https://www.ksrevenue.gov/bustaxtypessales.html ("6.5 percent ... state retailers' sales tax") | https://www.ksrevenue.gov | confirmed; DOR link added |
| KY | 6 | https://revenue.ky.gov/Business/Sales-Use-Tax/pages/default.aspx ("rate of 6 percent"; no local sales taxes) | https://revenue.ky.gov | confirmed |
| LA | 5 | https://revenue.louisiana.gov/tax-education-and-faqs/faqs/sales-tax-reform/what-is-the-state-sales-tax-rate/ (5% from Jan 1, 2025, "Until 12/31/2029"; was 4.45%) | https://revenue.louisiana.gov | **added** to BASE (one clear state rate); DOR link added. Re-check before 2030 |
| ME | 5.5 | https://www.maine.gov/revenue/taxes/sales-use-service-provider-tax/rates-due-dates ("General Sales 5.5%") | https://www.maine.gov/revenue | confirmed; DOR link added |
| MD | — | https://www.marylandcomptroller.gov/content/dam/mdcomp/tax/legal-publications/tips/business/bustip8.pdf ("rate is 6% on taxable sales", but revised Feb 1, 2022) | https://www.marylandcomptroller.gov | not in BASE before, and still left out: the only official page that could be read is from 2022, and the current sales-tax page loads by script and could not be read. DOR link added (marylandtaxes.gov now redirects to marylandcomptroller.gov) |
| MA | 6.25 | https://www.mass.gov/guides/sales-and-use-tax ("Massachusetts sales tax is 6.25%") | https://www.mass.gov/orgs/massachusetts-department-of-revenue | confirmed; DOR link added |
| MI | 6 | https://www.michigan.gov/taxes/business-taxes/sales-use-tax ("a 6% sales tax") | https://www.michigan.gov/taxes | confirmed (Department of Treasury) |
| MN | 6.875 | https://www.revenue.state.mn.us/guide/taxes-and-rates ("state general tax rate (6.875%)") | https://www.revenue.state.mn.us | confirmed |
| MS | 7 | https://www.dor.ms.gov/business/sales-use-tax/sales-tax-rates ("7% of the gross proceeds") | https://www.dor.ms.gov | confirmed; DOR link added |
| MO | 4.225 | https://dor.mo.gov/taxation/business/tax-types/sales-use/ ("The state sales tax rate is 4.225%") | https://dor.mo.gov | confirmed |
| MT | 0 | https://revenue.mt.gov/taxes/general-sales-tax ("Montana does not have a general-use sales tax") | https://revenue.mt.gov | confirmed; DOR link added. (mtrevenue.gov lists a "Local Resort Tax" type, but the page gave no detail) |
| NE | 5.5 | https://revenue.nebraska.gov/businesses/nebraska-sales-and-use-tax ("5.5% (.055)") | https://revenue.nebraska.gov | confirmed; DOR link added |
| NV | 6.85 | https://tax.nv.gov/tax-types/sales-tax-use-tax/ ("The base State Sales Tax rate in Nevada is 6.85%") | https://tax.nv.gov | confirmed; DOR link added (6.85% is the statewide minimum and includes required local parts) |
| NH | 0 | https://www.revenue.nh.gov/resource-center/frequently-asked-questions/general-information ("no general sales tax on goods") | https://www.revenue.nh.gov | confirmed; DOR link added |
| NJ | 6.625 | https://www.nj.gov/treasury/taxation/salestax.shtml (6.625% from Jan 1, 2018; page updated Apr 2025, no later change) | https://www.nj.gov/treasury/taxation/ | confirmed; DOR link added |
| NM | — | https://www.tax.newmexico.gov/businesses/gross-receipts-overview/ (rate "varies throughout the state"; GRT is on the business) | https://www.tax.newmexico.gov | left out of BASE: no single statewide rate on the official page. DOR link added |
| NY | 4 | https://www.tax.ny.gov/bus/st/rates.htm ("state rate (currently 4%)") | https://www.tax.ny.gov | confirmed |
| NC | 4.75 | https://www.ncdor.gov/taxes-forms/sales-and-use-tax/sales-and-use-tax-rates/historical-total-general-state-local-and-transit-sales-and-use-tax-rates (4.75%, "7/1/2011 – Current") | https://www.ncdor.gov | confirmed |
| ND | 5 | https://www.tax.nd.gov/sales-and-use-tax ("5% for most retail sales") | https://www.tax.nd.gov | confirmed; DOR link added |
| OH | 5.75 | https://dam.assets.ohio.gov/image/upload/tax.ohio.gov/tax_analysis/tax_data_series/sales_and_use/Salestaxmap.pdf (Ohio Department of Taxation map, rates as of Oct 1, 2026: "The current state rate is 5.75%") | https://tax.ohio.gov | rate confirmed. tax.ohio.gov refused the automated fetcher. The address is the department's own, printed on that publication as "Tax.Ohio.gov", so the link is kept |
| OK | 4.5 | https://oklahoma.gov/tax/businesses/sales-use-tax.html ("levied at 4.5%") | https://oklahoma.gov/tax.html | confirmed; DOR link added |
| OR | 0 | https://www.oregon.gov/dor/programs/businesses/pages/sales-tax.aspx ("doesn't have a general sales or use/transaction tax") | https://www.oregon.gov/dor | confirmed; DOR link added |
| PA | 6 | https://www.pa.gov/agencies/revenue/resources/tax-types-and-information/sales-use-and-hotel-occupancy-tax ("rate is 6 percent"; +1% Allegheny, +2% Philadelphia) | https://www.pa.gov/agencies/revenue | confirmed; **DOR link moved**: www.revenue.pa.gov now redirects (302) to pa.gov/agencies/revenue |
| RI | 7 | https://tax.ri.gov/tax-sections/sales-excise-taxes/sales-use-tax ("rate of 7%") | https://tax.ri.gov | confirmed; DOR link added |
| SC | 6 | https://dor.sc.gov/sales-use-tax-index/sales-tax ("statewide Sales & Use Tax rate is 6%") | https://dor.sc.gov | confirmed; DOR link added |
| SD | 4.2 | https://dor.sd.gov/businesses/taxes/sales-use-tax/ ("The state sales and use tax rate is 4.2%") | https://dor.sd.gov | **added** to BASE (one clear state rate); DOR link added. The page read did not mention an end date for 4.2%, so re-check in mid-2027 |
| TN | 7 | https://www.tn.gov/revenue/taxes/sales-and-use-tax/due-dates-and-tax-rates.html ("general sale tax rate ... is 7%") | https://www.tn.gov/revenue | confirmed |
| TX | 6.25 | https://comptroller.texas.gov/taxes/sales/ ("6.25 percent state sales and use tax") | https://comptroller.texas.gov | confirmed |
| UT | — | https://files.tax.utah.gov/tax/salestax/rate/26q4combined.pdf (state part 4.85%, but the lowest combined rate is 6.35% and no single statewide rate is given) | https://tax.utah.gov | left out of BASE: the state part alone is never the rate charged. DOR link added |
| VT | 6 | https://tax.vermont.gov/business/sales-and-use-tax ("The sales tax rate is 6%") | https://tax.vermont.gov | confirmed; DOR link added |
| VA | — | https://www.tax.virginia.gov/retail-sales-and-use-tax (5.3% "everywhere else", 6% / 6.3% / 7% in named regions) | https://www.tax.virginia.gov | left out of BASE: regional rates, not one statewide rate. DOR link confirmed |
| WA | 6.5 | https://dor.wa.gov/taxes-rates/retail-sales-tax ("The state tax rate is 6.5%") | https://dor.wa.gov | confirmed |
| WV | 6 | https://tax.wv.gov/Documents/TSD/tsd369.pdf (rev. Aug 2024: "a 6% tax"). Also the Jan 2025 tax expenditure study | https://tax.wv.gov | confirmed; DOR link added |
| WI | 5 | https://revenue.wi.gov/Pages/FAQS/pcs-county.aspx ("State sales and use tax (5%)") | https://www.revenue.wi.gov | confirmed |
| WY | 4 | https://excise-tax-div.wyo.gov/general-administrative/excise-tax-faqs ("mandatory statewide 4% rate") | https://revenue.wyo.gov | confirmed; DOR link added (its Excise Tax Division runs sales tax) |

Totals: 46 entries in BASE (45 states + DC), all confirmed on official sites. No value changed. LA and SD were added. HI, NM, UT, VA and MD are still left out.
DOR has 50 links (every state but AK, plus DC). Two existing links moved (IA, PA), 29 were added and none were removed.

## Sales tax due day (wave 10, `DUE` in `app/facts.js`)

Checked on 2026-12-25 on each state's own site. Only these states get a due day without the owner picking one; every other state says "confirm with your state" until the owner picks the day on Owner duties.
The day is the day of the month after the filing period (monthly, quarterly or yearly). A weekend moves it to the next working day.

| State | day | official source URL | what it says |
|---|---|---|---|
| WI | last day | https://www.revenue.wi.gov/Pages/FAQS/pcs-sales.aspx | returns due by the last day of the month after the period; early monthly filers by the 20th (guidance dated Mar 11, 2026) |
| TX | 20th | https://comptroller.texas.gov/taxes/sales/ | "For monthly filers, reports are due on the 20th of the month following the reporting month"; quarterly Apr 20, Jul 20, Oct 20, Jan 20; yearly Jan 20 |
| TN | 20th | https://www.tn.gov/revenue/taxes/sales-and-use-tax/due-dates-and-tax-rates.html | "20th day of the month following the end of the reporting period"; quarterly Jan 20, Apr 20, Jul 20, Oct 20; annually Jan 20 |
| ME | 15th | https://www.maine.gov/revenue/taxes/sales-use-service-provider-tax/rates-due-dates | "Returns are due no later than the 15th of the month" after the period |
| MN | 20th (yearly: Feb 5) | https://www.revenue.state.mn.us/sales-tax-return-filing-due-dates | table of due dates: "December 2026 (monthly and quarterly)" due January 20, 2027; "Annual (calendar year 2026)" due February 5, 2027; "May 2026" due June 22, 2026 (a weekend moves it). Checked 2026-12-31 (fixw40, r01) |
| IL | 20th | https://tax.illinois.gov/research/taxinformation/sales/rot.html | "A monthly return is due the 20th day of the month following the month"; "A quarterly return is due the 20th day of the month following the quarter"; "An annual return is due January 20th of the year following". Checked 2026-12-31 (fixw40, r03) |
| IA | last day | https://www.legis.iowa.gov/docs/iac/chapter/12-13-2023.701.202.pdf (Iowa Administrative Code rule 701-202.1, the Department of Revenue's rule) | monthly: "on or before the last day of the month following the end of the month in which the tax was collected"; yearly: "on or before January 31 for the prior calendar year"; monthly when "$1,200 or more in sales or use tax per calendar year" is owed, else at least yearly. No quarterly filing in the rule. Checked 2027-01-01. The department's own page (revenue.iowa.gov, Filing Frequency & Return Due Dates) opened without its dates; re-check there |
| MI | 20th (yearly: Feb 28) | https://www.michigan.gov/taxes/business-taxes/sales-use-tax | monthly "20th of the following month"; quarterly "20th of the month after the quarter ends"; yearly "February 28, the following calendar year". Checked 2027-01-01 |
| OH | 23rd | https://codes.ohio.gov/oac/5703-9-13 (Ohio Administrative Code rule 5703-9-13, the Department of Taxation's rule; PDF dated May 5, 2022) | returns "must be filed on or before the twenty-third day of the month following the end of the reporting period"; quarterly and semiannual periods use the same day. Checked 2026-12-26 (tax.ohio.gov could not be reached from here; re-check there) |

Dec 27 (anchor 16, a01): a playtest read "Jan 25" for Ohio's Jul–Dec 2026 return as wrong. The day is right: the 23rd (same source, rule 5703-9-13) is Saturday Jan 23, 2027, and the app moves a weekend due day to the Monday. Money now says so: "due Jan 25, 2027 (Jan 23 is a Saturday)". The source line is never printed without the state's name.

Dec 27 (anchor 15, a01): "Twice a year" (Jan–Jun, Jul–Dec) is a filing choice. Only OH has a checked day for it (`half` in `DUE`: rule 5703-9-13 uses the same 23rd for semiannual periods). Any other state filing twice a year says "check <state>'s site" until the owner picks the day.

Dec 26 (w13, a04): Texas was already here; the store saw "confirm with your state" because it typed "Texas", not "TX". A state typed out in full now counts as its two letters (`taxState` in `app/facts.js`). TX re-checked 2026-12-26 on comptroller.texas.gov (same words).
Not added on Dec 26: Michigan (https://www.michigan.gov/taxes/business-taxes/sales-use-tax says monthly and quarterly by the 20th, but yearly by Feb 28, which one day of the month can't show). Florida, Georgia, Illinois and Kentucky pages that were read give no due day.

## States with no local sales tax (Jan 1 2027, `NO_LOCAL` in `app/facts.js`)

CT, IN, KY, ME, MD, MA, MI, NJ, RI: Quick start says "No city or county adds to it". Every other state with a sales tax says many cities and counties add to it.
- All nine: the Streamlined Sales Tax Governing Board's state table, https://www.streamlinedsalestax.org/state-tables : its "Has Local Jurisdiction Taxes" column lists 36 states with local taxes, and none of these nine.
- MI: https://www.michigan.gov/taxes/business-taxes/sales-use-tax : "Michigan does not allow city or local units to impose sales tax."
- CT: https://portal.ct.gov/drs/sales-tax/tax-information : "There are no additional sales taxes imposed by local jurisdictions in Connecticut."
- KY: https://revenue.ky.gov/Business/Sales-Use-Tax/pages/default.aspx : "There are no local sales and use taxes in Kentucky."
- No state sales tax at all: DE ("does not impose a state or local sales tax", in the table above), MT, NH, OR. AK has none, but many cities and boroughs do (same table).
Some of these states tax a few things, like meals or hotel rooms, at their own rates. Checked 2027-01-01 with an automated fetcher (stored copies from that week).

## States with no state income tax (wave 10, `NO_INCOME` in `app/facts.js`)

AK, FL, NH, NV, SD, TN, TX, WA, WY. Estimated tax lines say "federal only (<State> has no state income tax)".
- IRS Tax Tip 2023-20, https://www.irs.gov/newsroom/many-taxpayers-may-be-able-to-file-their-state-tax-return-using-irs-free-file : "Alaska, Florida, New Hampshire, Nevada, South Dakota, Tennessee, Texas, Washington and Wyoming don't have a state income tax" (checked 2026-12-25).
- New Hampshire: https://www.revenue.nh.gov/news-and-media/repeal-nh-interest-and-dividends-tax-now-effect : House Bill 2 "repealed the Interest and Dividends Tax, effective January 1, 2025" (posted Jan 23, 2025). So NH taxes neither wages nor interest and dividends now.
- Washington taxes some capital gains, not wages. Re-check this list each December.

## Sales tax filing frequency guess (fixw30, Dec 27)

No state's size limits for monthly / quarterly / yearly filing are checked here yet. Until the owner picks, the app guesses quarterly and says so ("Quarterly (our guess)? Yes · Change"); due dates show "(guess)" until confirmed. When a state's published thresholds are read on its own site, add them in a table here before the app uses them. (Dec 28: TX, WI and OH now have theirs: see "Monthly filing lines" below.)

## Dec 28 (anchor 19): due days and filing choices re-read from this doc

- a01 read Ohio's Q4 date "Jan 25, 2027 (guess)" as wrong (Ohio returns are due the 23rd). Checked against the table above: every state in `DUE` (WI, TX, TN, ME, OH) has an official source recorded, so none needed the "check your vendor's license letter" fallback. Ohio's 23rd is from rule 5703-9-13 (codes.ohio.gov); Jan 23, 2027 is a Saturday, so the app's Jan 25 is right. "(guess)" was about the filing schedule (not picked yet), not the day. Money now says why with a guessed schedule too: "by Jan 25 (guess), since Jan 23 is a Saturday", and the table row shows "(Jan 23 is a Saturday)". tax.ohio.gov and comptroller.texas.gov were not reachable from here (403), so nothing was re-read online today.
- a04 (Texas) was offered "Twice a year". The Texas row above records monthly, quarterly and yearly filers only, so Texas now offers just those three (`freqs` in `DUE`, `A.salesFreqOk`). Every other state keeps all four choices until its own site's list of filing schedules is recorded here. A choice already saved is still shown.

## Monthly filing lines (fixw33, Dec 28, `monQ` in `DUE`, `app/facts.js`)

Until the owner picks how often they file, the app guesses. It guesses **monthly** when the store's typed sales put a quarter's sales tax at or over the state's line below (the pace of the last 90 days of typed sales, at least a week; else the last 12 months typed on Tax year), and says why ("We guessed monthly: at your pace, about $3,250 sales tax a quarter; Texas has you file monthly from $1,500 a quarter."). Otherwise it guesses quarterly, as before. The permit letter question ("Your permit letter says: Monthly / Quarterly / Yearly") stays on Money until answered. States not listed here keep the quarterly guess.

| State | monthly from (sales tax a quarter) | official source | what it says |
|---|---|---|---|
| TX | $1,500 | 34 Tex. Admin. Code § 3.94 (the Comptroller's rule), read at https://www.law.cornell.edu/regulations/texas/34-Tex-Admin-Code-SS-3-94 | "Returns must be filed on a monthly basis unless a taxpayer qualifies as a quarterly filer"; "A taxpayer who owes less than $1,500 in tax for any calendar quarter" files quarterly; "If the taxpayer owes more than $1,500 in a calendar quarter, the taxpayer will be regarded as a monthly filer." Yearly filing is assigned by the Comptroller (not in this rule), so the app never guesses yearly. comptroller.texas.gov/taxes/sales/faq/report-pay.php was read too: it names monthly and quarterly filers but gives no line |
| WI | $1,201 | https://www.revenue.wi.gov/Pages/Businesses/Filing-Frequency-Changes.aspx | Based on the 12 months ending Oct 31: Early Monthly "$3,601 or more/quarter", Monthly "$1,201 - $3,600/quarter", Quarterly "$601 - $1,200/quarter", Annual "$600/year or less" |
| OH | $600 ($200 a month) | Ohio Adm. Code 5703-9-13, https://codes.ohio.gov/ohio-administrative-code/rule-5703-9-13 | Vendors may file semiannually if "average monthly tax liability collections are less than two hundred dollars"; monthly is the default for everyone else. fixw34 (Dec 28, re-read on codes.ohio.gov, rule 5703-9-13(A)): vendors file monthly, or semiannually under $200 a month (not with a liquor permit); quarterly is only for direct pay permit holders and some consumers, not vendors. So Ohio offers only Monthly and Twice a year (`freqs` in `DUE`), and below the line the app guesses twice a year |

Not added: Tennessee (https://revenue.support.tn.gov/hc/en-us/articles/360058589911 lists monthly, quarterly and annual due dates but no dollar lines) and Maine (www.maine.gov could not be reached from here). Checked 2026-12-28. Pages were read with an automated fetcher; some show a stored copy from earlier in December 2026.

Dec 31 (fixw40, r01): a state with no day here now says "see your permit letter" on Weekly and on Money's table, never an end-of-month guess (Weekly said "due Feb 1" for a Minnesota store while Money said nothing).

## Are services taxed? (Quick start, Jan 1 2027, `svcSay` in `app/start.js`)

Quick start used to say "Usually no" and "Not sure? Pick No". It is each state's own rule, so now it says so and links the state's tax department. Only Texas was read:

- Cleaning: https://comptroller.texas.gov/taxes/publications/94-111.php : "Tax is due on the charge to clean a home, office, warehouse, garage, restaurant, or any other building, or a swimming pool." A self-employed person doing traditional household services such as housekeeping is not taxed, if hired by the household and not through a third party such as a maid service.
- The list of taxable services: https://comptroller.texas.gov/taxes/publications/96-259.php
