// "What each job needs": background checks, health screenings, shots, licenses and training, by industry and by the
// kind of worker (Christian, Dec 22 2026: "why you need those specific certifications for employees of different
// calibers doing different tasks. Different industries are different."). Data only; jobreqs.js draws it.
//
// Rules for this file:
//   - Every fact was read on the page in SRC on CHECKED. Wisconsin and federal rules only; other states differ and the
//     screen says so. Re-check every few months, and each January.
//   - Strength is honest: 'law' = a rule makes you do it; 'offer' = the law makes you OFFER it, the worker may say no;
//     'some' = the law applies in some setups (the line says which); 'smart' = no law, but worth it. Never call advice law.
//   - A job with nothing special says so. Not needing something is useful to know: it saves the owner money.
//   - Vaccines: say what is recommended and by whom. Never tell an owner to make a shot a condition of the job.
//
// REQ: id -> {t name, k kind, what, when, every (months until it is due again), cost, note, src [ids], priv (health:
//   tracked only as "handled", never with results)}
// INDUSTRIES: {id, t, ic, rare, kinds (business kinds from biztypes-data.js), line, levels:[{id, t, does, needs:[
//   [req id, strength, why this job needs it, optional timing for this job]]}]}
(function () {
  const CHECKED = '2026-12-22';
  const LII = 'https://www.law.cornell.edu/regulations/wisconsin/Wis-Admin-Code-SS-';
  const ECFR = 'https://www.ecfr.gov/current/';
  const DSPS = 'https://dsps.wi.gov/a-z-professions-list/';

  const SRC = {
    cg: { t: 'Wisconsin DHS: caregiver background checks', u: 'https://www.dhs.wisconsin.gov/misconduct/employee.htm' },
    ccbg: {
      t: 'Wisconsin DCF: child care background check questions',
      u: 'https://dcf.wisconsin.gov/ccregulation/backgroundcheckfaq',
    },
    gcc: {
      t: 'Wisconsin DCF: group child care rule book (staff, DCF 251.05)',
      u: 'https://dcf.wisconsin.gov/files/publications/pdf/4024.pdf',
    },
    dpibg: {
      t: 'Wisconsin DPI: background check for a license',
      u: 'https://dpi.wi.gov/licensing/background-check',
    },
    dpiaide: {
      t: 'Wisconsin DPI: special education program aide license',
      u: 'https://dpi.wi.gov/licensing/apply-educator-license/special-ed-aide',
    },
    dpisub: {
      t: 'Wisconsin DPI: substitute licenses and permits',
      u: 'https://dpi.wi.gov/licensing/apply-educator-license/substitute',
    },
    school: {
      t: 'Wisconsin DPI: school employee exams (Wis. Stat. 118.25)',
      u: 'https://dpi.wi.gov/sites/default/files/imce/sspw/pdf/2025_Guidance_on_School_Employee_Examinations_under_Wis._Stat._sec._118.25.pdf',
    },
    school2: {
      t: 'Wis. Stat. 118.25 (text)',
      u: 'https://law.justia.com/codes/wisconsin/chapter-118/section-118-25/',
    },
    nh: { t: 'Nursing homes: DHS 132.42', u: LII + 'DHS-132-42' },
    cbrf: { t: 'Assisted living (CBRF): DHS 83.17', u: LII + 'DHS-83-17' },
    hha: { t: 'Home health agencies: DHS 133.06', u: LII + 'DHS-133-06' },
    pcw: { t: 'Personal care agencies: DHS 105.17', u: LII + 'DHS-105-17' },
    tb: {
      t: 'Wisconsin DHS: TB screening for health workers',
      u: 'https://www.dhs.wisconsin.gov/publications/p02382.pdf',
    },
    ltcvax: {
      t: 'Federal nursing home rule on vaccines (42 CFR 483.80)',
      u: ECFR + 'title-42/section-483.80',
    },
    bbp: {
      t: 'OSHA bloodborne pathogens rule (1910.1030)',
      u: 'https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.1030',
    },
    hcpvax: {
      t: 'Immunize.org: vaccines for health care workers (CDC advice, Oct 2025)',
      u: 'https://www.immunize.org/clinical/a-z/healthcare-personnel-vaccination-recommendations/',
    },
    adultvax: {
      t: 'CDC: vaccines for adults',
      u: 'https://www.cdc.gov/vaccines-adults/recommended-vaccines/index.html',
    },
    tetanus: {
      t: 'CDC: tetanus vaccine advice',
      u: 'https://www.cdc.gov/tetanus/hcp/vaccine-recommendations/index.html',
    },
    rabies: {
      t: 'CDC: rabies vaccine before exposure',
      u: 'https://www.cdc.gov/rabies/hcp/clinical-care/pre-exposure-prophylaxis.html',
    },
    cna: {
      t: 'Wisconsin DHS: becoming a CNA',
      u: 'https://www.dhs.wisconsin.gov/caregiver/nurse-aide/nurse-aide.htm',
    },
    hipaa: { t: 'Patient privacy training (45 CFR 164.530)', u: ECFR + 'title-45/section-164.530' },
    food: {
      t: 'Wisconsin DATCP: certified food manager',
      u: 'https://datcp.wi.gov/Pages/Programs_Services/foodmanager.aspx',
    },
    foodcode: { t: 'FDA Food Code 2022 (part 2-201)', u: 'https://www.fda.gov/media/184685/download' },
    alcohol: {
      t: 'Wisconsin DOR: operator licenses (Feb 2026)',
      u: 'https://www.revenue.wi.gov/DOR%20Publications/3104OperatorsLicensesAndPermits.pdf',
    },
    tobacco: { t: 'Wisconsin DHS: Tobacco 21', u: 'https://www.dhs.wisconsin.gov/tobacco/tobacco21.htm' },
    minors: {
      t: 'U.S. Labor: Fact Sheet 43, jobs off limits under 18',
      u: 'https://www.dol.gov/agencies/whd/fact-sheets/43-child-labor-non-agriculture',
    },
    fork: {
      t: 'OSHA forklift rule (1910.178)',
      u: 'https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.178',
    },
    haz: { t: 'OSHA chemical training rule (1910.1200)', u: ECFR + 'title-29/section-1910.1200' },
    resp: { t: 'OSHA respirator rule (1910.134)', u: ECFR + 'title-29/section-1910.134' },
    crane: { t: 'OSHA crane operator rule (1926.1427)', u: ECFR + 'title-29/section-1926.1427' },
    cos: {
      t: 'Wis. Stat. ch. 454: barbering and cosmetology',
      u: 'https://docs.legis.wisconsin.gov/statutes/statutes/454.pdf',
    },
    fit: {
      t: 'Wisconsin DHS: fitness center staff training',
      u: 'https://www.dhs.wisconsin.gov/node/2692',
    },
    fit2: { t: 'Fitness centers: DHS 174.04', u: LII + 'DHS-174-04' },
    e609: {
      t: 'EPA: car air conditioning (Section 609)',
      u: 'https://www.epa.gov/mvac/section-609-technician-training-and-certification-programs',
    },
    e608: {
      t: 'EPA: refrigerant technicians (Section 608)',
      u: 'https://www.epa.gov/section608/section-608-technician-certification-requirements',
    },
    elec: { t: 'Electrical work: SPS 305.40', u: LII + 'SPS-305-40' },
    plumb: { t: 'Plumbing work: SPS 305.90', u: LII + 'SPS-305-90' },
    hvac: { t: 'HVAC contractors: SPS 305.70', u: LII + 'SPS-305-70' },
    dwell: { t: 'Home building permits: SPS 305.31', u: LII + 'SPS-305-31' },
    lead: {
      t: 'Wisconsin DHS: lead-safe renovator',
      u: 'https://www.dhs.wisconsin.gov/regulations/lead/renovator.htm',
    },
    asb: { t: 'Wisconsin DHS: asbestos worker', u: 'https://www.dhs.wisconsin.gov/regulations/asbestos/worker.htm' },
    asbs: {
      t: 'Wisconsin DHS: asbestos supervisor',
      u: 'https://www.dhs.wisconsin.gov/regulations/asbestos/supervisor.htm',
    },
    blast: { t: 'Blasters: SPS 305.20', u: LII + 'SPS-305-20' },
    atf: { t: 'ATF explosives checks (27 CFR 555.33)', u: ECFR + 'title-27/section-555.33' },
    pest: { t: 'Pesticide license: ATCP 29.25', u: LII + 'ATCP-29-25' },
    pest2: { t: 'Pesticide certification: ATCP 29.26', u: LII + 'ATCP-29-26' },
    vet: {
      t: 'Wisconsin Veterinary Examining Board: becoming a vet tech (2025)',
      u: 'https://datcp.wi.gov/Documents2/VEBTrainingCVTs.pdf',
    },
    vet2: {
      t: 'Wisconsin Veterinary Examining Board: what can be delegated',
      u: 'https://datcp.wi.gov/Documents2/VEBDelegationVMS.pdf',
    },
    dea: { t: 'DEA: staff near controlled drugs (21 CFR 1301.76)', u: ECFR + 'title-21/section-1301.76' },
    dqf: { t: 'FMCSA: driver qualification file (49 CFR 391.51)', u: ECFR + 'title-49/section-391.51' },
    dq: { t: 'FMCSA: who may drive (49 CFR 391.11)', u: ECFR + 'title-49/section-391.11' },
    dmed: { t: 'FMCSA: medical exam (49 CFR 391.45)', u: ECFR + 'title-49/section-391.45' },
    ddrug: { t: 'FMCSA: drug test before driving (49 CFR 382.301)', u: ECFR + 'title-49/section-382.301' },
    dclear: { t: 'FMCSA: Clearinghouse check (49 CFR 382.701)', u: ECFR + 'title-49/section-382.701' },
    bus: {
      t: 'Wisconsin DMV: school bus drivers',
      u: 'https://wisconsindot.gov/Pages/dmv/com-drv-vehs/cdl-how-aply/schoolbus.aspx',
    },
    carsale: {
      t: 'Wisconsin DMV: vehicle salesperson license',
      u: 'https://wisconsindot.gov/Pages/dmv/dlr-agents/busns-lcnse/salespersonlicense.aspx',
    },
    guard: { t: 'Private security permits: SPS 31.02', u: LII + 'SPS-31-02' },
    guard2: {
      t: 'Wisconsin DSPS: private security person',
      u: 'https://dsps.wi.gov/Pages/Professions/PSP/Default.aspx',
    },
    gun: { t: 'Armed guards: SPS 34.01', u: LII + 'SPS-34-01' },
    gun2: { t: 'Firearm certificates: SPS 34.02', u: LII + 'SPS-34-02' },
    tattoo: {
      t: 'Wisconsin DSPS: tattooist and body piercer',
      u: 'https://dsps.wi.gov/Pages/Professions/TattooistBodyPiercer/Default.aspx',
    },
    tattoo2: {
      t: 'Tattoo and piercing rules: SPS 221',
      u: 'https://docs.legis.wisconsin.gov/code/register/2024/827B/insert/sps221',
    },
    massage: {
      t: 'Wisconsin DSPS: massage therapist',
      u: DSPS + 'massage-therapist-or-bodywork-therapist/initial-licensure/',
    },
    massage2: {
      t: 'Wis. Stat. ch. 460: massage therapy',
      u: 'https://docs.legis.wisconsin.gov/statutes/statutes/460.pdf',
    },
    guardq: { t: 'Lifeguards: ATCP 76.22', u: LII + 'ATCP-76-22' },
    guardn: { t: 'How many lifeguards: ATCP 76.23', u: LII + 'ATCP-76-23' },
    poolop: { t: 'Pool operators: ATCP 76.20', u: LII + 'ATCP-76-20' },
    funeral: {
      t: 'Wisconsin DSPS: funeral director apprentice',
      u: DSPS + 'funeral-director/funeral-director-apprenticeship/',
    },
    pharm: { t: 'Wisconsin DSPS: pharmacy technician', u: DSPS + 'pharmacy-technician/registration/' },
    dental: {
      t: 'Wis. Stat. ch. 447: dentistry',
      u: 'https://docs.legis.wisconsin.gov/statutes/statutes/447.pdf',
    },
    dsps: { t: 'Wisconsin DSPS: every licensed profession', u: DSPS },
    drone: {
      t: 'FAA: become a drone pilot',
      u: 'https://www.faa.gov/uas/commercial_operators/become_a_drone_pilot',
    },
    drone2: { t: 'FAA drone rules (14 CFR 107.61)', u: ECFR + 'title-14/section-107.61' },
    drone3: { t: 'FAA drone training every 24 months (14 CFR 107.65)', u: ECFR + 'title-14/section-107.65' },
    eeoc: {
      t: 'EEOC: medical questions before and after an offer',
      u: 'https://www.eeoc.gov/pre-employment-inquiries-and-disability',
    },
    eeocv: {
      t: 'EEOC: vaccines, disability and religion at work',
      u: 'https://www.eeoc.gov/wysk/what-you-should-know-about-covid-19-and-ada-rehabilitation-act-and-other-eeo-laws',
    },
    pay: {
      t: 'Wis. Stat. 103.37: who pays for a required exam',
      u: 'https://law.justia.com/codes/wisconsin/chapter-103/section-103-37/',
    },
  };

  const KINDS = {
    check: ['🔎', 'Background check'],
    health: ['🩺', 'Health screening'],
    shot: ['💉', 'Shots'],
    cert: ['📜', 'License or certificate'],
    train: ['🎓', 'Training'],
    age: ['🎂', 'Age rule'],
  };
  const STRENGTH = {
    law: ['Required', 'A Wisconsin or federal rule makes you do this.'],
    offer: ['Must offer', 'The law makes you offer it, free. The worker can say no.'],
    some: ['Sometimes required', 'Required in some setups. The line says which.'],
    smart: ['Worth doing', 'No law we found requires it for this job. Good owners do it anyway.'],
  };

  const REQ = {
    // ---------- background checks ----------
    cgcheck: {
      t: 'Caregiver background check',
      k: 'check',
      every: 48,
      cost: '$15 online',
      when: 'At hire',
      src: ['cg'],
      what: 'The person fills in the state disclosure form (BID, F-82064). You send it to the Wisconsin DOJ record check, choosing "caregiver". Again at least every 4 years, and any time something changes, like an arrest.',
    },
    ccbg: {
      t: 'Child care fingerprint check',
      k: 'check',
      every: 60,
      cost: 'about $41, plus $10 a year',
      when: 'Before they work with or near children',
      src: ['ccbg'],
      what: 'The state (DCF) runs it, not you. Start it in the Child Care Provider Portal. They can do orientation while they wait, then work supervised once the first OK arrives (usually 5 to 7 days after the prints). A name check runs each year.',
    },
    dpicheck: {
      t: 'State education license check',
      k: 'check',
      when: 'Comes with the DPI license',
      src: ['dpibg'],
      what: 'The state checks the person when they apply for the license. Some people also give fingerprints. Look the license up yourself before day one.',
    },
    bgcheck: {
      t: 'Regular background check',
      k: 'check',
      when: 'After you want to hire them, before day one',
      src: [],
      what: 'A Wisconsin record check, or a screening company. Follow the steps in "Hire someone you can trust": notice first, and a record only counts when it fits the job.',
      link: ['The legal steps', '#/hire'],
    },
    drivecheck: {
      t: 'Driving record check',
      k: 'check',
      every: 12,
      when: 'Before they drive for you',
      src: ['dqf'],
      what: 'Look at the license itself, then the driving record from the DMV. For trucks under federal rules it is required at hire and every year.',
    },
    atfcheck: {
      t: 'Federal explosives clearance',
      k: 'check',
      when: 'Before they can hold explosives',
      src: ['atf'],
      what: 'You send ATF the names of everyone allowed to handle explosives. ATF checks each one and sends back a clearance letter.',
    },
    deacheck: {
      t: 'No drug record near controlled drugs',
      k: 'check',
      when: 'Before they can reach controlled drugs',
      src: ['dea'],
      what: 'If your business holds a DEA registration, you may not give access to controlled drugs to someone with a drug felony, or who lost or was denied a DEA registration for cause.',
    },
    guardpermit: {
      t: 'Private security permit',
      k: 'check',
      when: 'Before they work as a guard for a security company',
      src: ['guard', 'guard2'],
      what: 'The state checks their record. A felony with no pardon means no permit, with no exceptions. If you only want your own employee watching your own door, ask the state (DSPS) whether the permit applies.',
    },

    // ---------- health ----------
    carehealth: {
      t: 'Health and TB screening',
      k: 'health',
      priv: true,
      when: 'Within the 90 days before they start with clients',
      src: ['nh', 'cbrf', 'hha', 'pcw'],
      what: 'A doctor, physician assistant or nurse signs that they were screened for tuberculosis and other illness that spreads. Who may sign varies a little by type of agency.',
    },
    clinictb: {
      t: 'TB baseline',
      k: 'health',
      priv: true,
      when: 'At hire',
      src: ['tb'],
      what: 'A short risk questionnaire and a TB test for anyone who has never had TB. Later testing is mostly only after a known exposure.',
    },
    schoolexam: {
      t: 'School employee health exam',
      k: 'health',
      priv: true,
      when: 'As a condition of the job',
      cost: 'the school board pays',
      src: ['school', 'school2'],
      what: 'A physical that includes a TB questionnaire. A TB test or chest X-ray is only needed when the answers point to a risk. There is a religious exemption by affidavit.',
    },
    ccexam: {
      t: 'Child care physical',
      k: 'health',
      priv: true,
      when: 'From 12 months before, up to 30 days after, hiring',
      src: ['gcc'],
      what: 'One time only. It says they have no illness that could harm children, including TB, and are able to work with young children. There is a religious exemption.',
    },
    dotmed: {
      t: 'DOT medical card',
      k: 'health',
      priv: true,
      every: 24,
      when: 'Before driving a commercial vehicle',
      src: ['dmed', 'dqf'],
      what: 'An exam by a federally listed medical examiner. Good for up to 24 months; some conditions need it every 12.',
    },
    drugtest: {
      t: 'Drug test and Clearinghouse check',
      k: 'health',
      priv: true,
      when: 'Before the first drive',
      src: ['ddrug', 'dclear'],
      what: 'You need a negative test in hand, and a search of the federal Clearinghouse for past drug or alcohol violations. This is for jobs that need a commercial license (CDL).',
    },
    respfit: {
      t: 'Respirator medical OK and fit test',
      k: 'health',
      priv: true,
      every: 12,
      cost: 'you pay',
      when: 'Before they wear one',
      src: ['resp'],
      what: 'A medical questionnaire or exam to be sure breathing through it is safe, then a fit test with the exact mask. The fit test repeats every year.',
    },
    foodill: {
      t: 'Sick-worker agreement',
      k: 'health',
      when: 'Before the first shift with food',
      cost: 'free',
      src: ['foodcode'],
      what: 'They agree to tell you about vomiting, diarrhea, yellow skin or eyes, sore throat with fever, or an infected cut, and to stay away from food until it is safe. The rule is that they must report it; a signed page is the easy proof. It is not a medical exam.',
    },

    // ---------- shots ----------
    hepb: {
      t: 'Hepatitis B shots, offered free',
      k: 'shot',
      priv: true,
      cost: 'free to the worker, you pay',
      when: 'Within 10 working days of starting that work, after the training',
      src: ['bbp', 'hcpvax'],
      what: 'Two or three doses, depending on the brand. If they say no, they sign the OSHA form, and they can change their mind later at no cost.',
    },
    flu: {
      t: 'Flu shot',
      k: 'shot',
      priv: true,
      every: 12,
      when: 'Every fall',
      src: ['hcpvax'],
      what: 'Recommended every year for everyone who works in a health care setting, including students and volunteers.',
    },
    mmr: {
      t: 'Measles, mumps, rubella (MMR)',
      k: 'shot',
      priv: true,
      when: 'Around hiring',
      src: ['hcpvax', 'adultvax'],
      what: 'Proof of two doses, or a blood test showing they are immune.',
    },
    varicella: {
      t: 'Chickenpox (varicella)',
      k: 'shot',
      priv: true,
      when: 'Around hiring',
      src: ['hcpvax'],
      what: 'Proof of two doses, a blood test, or a past case confirmed by a doctor.',
    },
    tdap: {
      t: 'Whooping cough and tetanus (Tdap)',
      k: 'shot',
      priv: true,
      every: 120,
      when: 'As soon as it is easy to do',
      src: ['hcpvax', 'adultvax'],
      what: 'One Tdap, then a booster (Td or Tdap) every 10 years. CDC recommends it for every adult.',
    },
    tetanus: {
      t: 'Tetanus booster',
      k: 'shot',
      priv: true,
      every: 120,
      when: 'Before the busy season',
      src: ['tetanus'],
      what: 'CDC recommends a booster every 10 years for all adults.',
    },
    covidoffer: {
      t: 'Covid shot, offered',
      k: 'shot',
      priv: true,
      when: 'When it is available to the home',
      src: ['ltcvax'],
      what: 'Nursing homes under federal rules must offer it to each staff member, with information on benefits and risks.',
    },
    rabies: {
      t: 'Rabies shots before exposure',
      k: 'shot',
      priv: true,
      when: 'Before hands-on work with animals that could be rabid',
      src: ['rabies'],
      what: 'Two doses, a week apart. Then one blood test in years 1 to 3, or one booster, for longer protection.',
    },

    // ---------- licenses and certificates ----------
    prolic: {
      t: 'Their professional license',
      k: 'cert',
      when: 'Before day one',
      src: ['dsps'],
      what: 'Look it up on the state site yourself: active, right name, no limits on it. Write down when it runs out.',
    },
    cna: {
      t: 'Nurse aide (CNA) registry',
      k: 'cert',
      when: 'Before they work as a nurse aide',
      src: ['cna'],
      what: 'A state-approved course of at least 75 hours, then a written and skills test. Look them up on the Wisconsin Nurse Aide Registry, which also shows findings of abuse or theft.',
    },
    ccentry: {
      t: 'First child care course',
      k: 'cert',
      when: 'Within 6 months of taking the job',
      src: ['gcc'],
      what: 'One approved course, such as Introduction to the Child Care Profession, or 2 college credits in early childhood.',
    },
    cclead: {
      t: 'Lead teacher qualifications',
      k: 'cert',
      when: 'Before they lead a group',
      src: ['gcc'],
      what: 'At least 18, high school or equal, at least 240 hours of approved experience, plus early childhood courses. The Wisconsin Registry certificate shows they meet it.',
    },
    ccdirector: {
      t: 'Director qualifications',
      k: 'cert',
      when: 'Before they run the center',
      src: ['gcc'],
      what: 'More experience and more courses than a teacher, and the needs change with the size of the center. The Wisconsin Registry certificate shows they meet it.',
    },
    dpilic: {
      t: 'Teaching license',
      k: 'cert',
      when: 'Before they teach in a public school',
      src: ['dpibg'],
      what: 'The right DPI license for the grade and subject. Look it up by name.',
    },
    subpermit: {
      t: 'Substitute license or permit',
      k: 'cert',
      when: 'Before their first class',
      src: ['dpisub'],
      what: 'A trained teacher can hold a 5-year license. Someone with an associate degree or higher plus an approved substitute course can get a 3-year permit, for up to 45 days in one assignment.',
    },
    aidelic: {
      t: 'Special education aide license',
      k: 'cert',
      every: 60,
      when: 'Before they work as an aide',
      src: ['dpiaide'],
      what: 'Required for special education program aides in Wisconsin public schools. Good for 5 years.',
    },
    foodmgr: {
      t: 'Certified food manager',
      k: 'cert',
      every: 60,
      when: 'Within 90 days of opening or a new operator',
      src: ['food'],
      what: 'At least one manager passes an approved exam, again every 5 years. Post the certificate where people can see it. Some places, like shops selling only sealed food, are exempt.',
    },
    barlic: {
      t: 'Operator (bartender) license',
      k: 'cert',
      when: 'Before they are the one in charge of alcohol',
      src: ['alcohol'],
      what: 'At least 18, a server course, and a record check by the city, village or town. A city license lasts 1 or 2 years and works only there; a state permit works anywhere in Wisconsin.',
      note: 'Not everyone needs one. One licensed person must be there and close enough to watch the others.',
    },
    coslic: {
      t: 'Cosmetology license',
      k: 'cert',
      when: "Before they touch a client's hair, skin or nails",
      src: ['cos'],
      what: '1,550 hours of school or a finished apprenticeship, then state exams.',
    },
    nailic: {
      t: 'Manicurist license',
      k: 'cert',
      when: 'Before they do nails',
      src: ['cos'],
      what: '300 hours of training, then the state license. A cosmetology license also covers nails.',
    },
    skinlic: {
      t: 'Aesthetician license',
      k: 'cert',
      when: 'Before facials, waxing or skin care',
      src: ['cos'],
      what: '450 hours of training, then the state license. A cosmetology license also covers it. Threading brows is exempt.',
    },
    barberlic: {
      t: 'Barber license',
      k: 'cert',
      when: 'Before they cut or shave',
      src: ['cos'],
      what: '1,000 hours of school or a finished apprenticeship. A licensed cosmetologist can also do it.',
    },
    salonmgr: {
      t: 'A licensed full-time manager',
      k: 'cert',
      when: 'Before the salon opens',
      src: ['cos'],
      what: 'A cosmetology shop needs at least one full-time manager with a cosmetology license. A barbershop can use a licensed barber or cosmetologist. An owner without a license may own the shop but not do the services.',
    },
    ac609: {
      t: 'Car A/C certificate (EPA 609)',
      k: 'cert',
      when: 'Before they service car air conditioning for pay',
      src: ['e609'],
      what: 'A short EPA-approved course and test.',
    },
    ac608: {
      t: 'Refrigerant certificate (EPA 608)',
      k: 'cert',
      when: 'Before they open a cooling system',
      src: ['e608'],
      what: 'An EPA-approved test for the type of equipment they work on.',
    },
    eleclic: {
      t: 'Electrician license or registration',
      k: 'cert',
      when: 'Before they install, repair or maintain wiring',
      src: ['elec'],
      what: 'Every person doing wiring needs one: master, journeyman, registered electrician or registered apprentice. There are a few exceptions in the law.',
    },
    plumblic: {
      t: 'Plumbing license or registration',
      k: 'cert',
      when: 'Before they install plumbing',
      src: ['plumb'],
      what: "Master or journeyman, or a registered apprentice. A journeyman works under a master's general supervision.",
    },
    hvacreg: {
      t: 'HVAC contractor registration',
      k: 'cert',
      when: 'Before the business offers HVAC work',
      src: ['hvac'],
      what: 'This one belongs to the business, not each worker.',
    },
    dwellq: {
      t: 'Dwelling contractor certificates',
      k: 'cert',
      when: 'Before you pull a permit on a one- or two-family home',
      src: ['dwell'],
      what: 'The business holds a dwelling contractor certificate, and one person (you or an employee) holds the "qualifier" certificate.',
    },
    leadsafe: {
      t: 'Lead-safe renovator',
      k: 'cert',
      every: 48,
      cost: '$75 for 2 years or $150 for 4',
      when: 'Before disturbing paint in a home built before 1978',
      src: ['lead'],
      what: 'At least 18, a one-day course, then the state certificate. They must work under a certified lead company. A 4-hour refresher every 4 years.',
    },
    asbworker: {
      t: 'Asbestos worker certificate',
      k: 'cert',
      every: 12,
      cost: '$75 a year',
      when: 'Before any asbestos job',
      src: ['asb'],
      what: 'At least 18 and a 4-day course. A one-day refresher every year. A certified supervisor must oversee them.',
    },
    asbsup: {
      t: 'Asbestos supervisor certificate',
      k: 'cert',
      every: 12,
      when: 'Before they oversee an asbestos job',
      src: ['asbs'],
      what: 'At least 18 and a 5-day course. A one-day refresher every year.',
    },
    pestlic: {
      t: 'Pesticide license and certification',
      k: 'cert',
      every: 12,
      when: 'Before they spray for hire, even weed killer',
      src: ['pest', 'pest2'],
      what: 'They pass a state exam in their category (certification lasts 5 years) and hold a yearly license. The business needs its own license too.',
    },
    vettech: {
      t: 'Certified veterinary technician',
      k: 'cert',
      when: 'Before they do tasks only a CVT may do',
      src: ['vet', 'vet2'],
      what: 'At least 18, a 2-year program (or 2 years working for a vet), and a state exam.',
    },
    carlic: {
      t: 'Vehicle salesperson license',
      k: 'cert',
      when: 'Before they sell to the public',
      src: ['carsale'],
      what: 'At least 18, a state exam, and a background check by the state. It is tied to one dealership at a time.',
    },
    truckfile: {
      t: 'Driver file and road test',
      k: 'cert',
      when: 'Before they drive a commercial vehicle',
      src: ['dqf', 'dq'],
      what: 'Application, license, driving record and a road test (or a license that counts as one). For trips that cross state lines the driver must be at least 21.',
    },
    cdl: {
      t: 'Commercial license (CDL)',
      k: 'cert',
      when: 'Before they drive a vehicle that needs one',
      src: ['dq'],
      what: 'Check the class and endorsements against the exact vehicle.',
    },
    busendorse: {
      t: 'School bus (S) endorsement',
      k: 'cert',
      every: 48,
      when: 'Before they drive children on a school bus',
      src: ['bus'],
      what: 'A record check at the start, at each renewal and at the 4-year midpoint, plus a physical. Fingerprints too if they lived outside Wisconsin in the last 2 years. The driver must tell you about a disqualifying crash or conviction within 10 days.',
    },
    guncert: {
      t: 'Firearm certificate',
      k: 'cert',
      every: 12,
      when: 'Before they carry a gun on duty',
      src: ['gun', 'gun2'],
      what: 'A 36-hour course with a state-approved trainer, then a 6-hour refresher every year. The client must agree in writing, and the company needs liability insurance and its own permit.',
    },
    tattoolic: {
      t: 'Tattooist or body piercer license',
      k: 'cert',
      every: 12,
      cost: '$60 renewal',
      when: 'Before they work on anyone',
      src: ['tattoo', 'tattoo2'],
      what: 'A state license, renewed by June 30 every year. Someone with an open rash, sore or boil may not work on clients.',
    },
    massagelic: {
      t: 'Massage therapist license',
      k: 'cert',
      every: 24,
      when: 'Before their first client',
      src: ['massage', 'massage2'],
      what: 'At least 18, a 600-hour program, a national exam and a state law exam, current CPR/AED, and $1 million of malpractice insurance.',
    },
    lifeguard: {
      t: 'Lifeguard, first aid and CPR/AED',
      k: 'cert',
      when: 'Before they guard a pool',
      src: ['guardq', 'guardn'],
      what: 'All three must be current, with copies kept at the pool. Pools of 2,000 square feet or more need guards whenever they are open, and so do some smaller ones, like wave or activity pools.',
    },
    poolop: {
      t: 'Certified pool operator',
      k: 'cert',
      when: 'Within 90 days of a new license',
      src: ['poolop'],
      what: 'Water attractions need at least one certified operator. A plain pool needs someone named as the operator, and a certified one after repeated failed inspections.',
    },
    funeralapp: {
      t: 'Funeral director apprentice permit',
      k: 'cert',
      when: 'After you hire them, before they start the work',
      src: ['funeral'],
      what: 'A 16-hour course with a test score of at least 75%, and a job with a licensed Wisconsin funeral home. Lasts up to 4 years.',
    },
    pharmtech: {
      t: 'Pharmacy technician registration',
      k: 'cert',
      when: 'Before they work as a technician',
      src: ['pharm'],
      what: 'Every technician must register with the state. At least 18 with high school or equal, or in a youth apprenticeship.',
    },
    hyglic: {
      t: 'Dental hygienist license',
      k: 'cert',
      when: 'Before they clean teeth',
      src: ['dental'],
      what: 'An accredited program, national and clinical exams, a state law exam, and current CPR/AED.',
    },
    crane: {
      t: 'Crane operator certification',
      k: 'cert',
      every: 60,
      when: 'Before they run it alone',
      src: ['crane'],
      what: 'Certified by a testing group for that type of crane, and also evaluated by you. Good for 5 years. Some small lifts are exempt.',
    },
    blaster: {
      t: 'Blaster license',
      k: 'cert',
      when: 'Before they prepare or set off charges',
      src: ['blast'],
      what: "Seven classes, each limited to certain work and distances. Someone without one may only work under a licensed blaster's direct supervision.",
    },
    dronelic: {
      t: 'FAA drone pilot certificate',
      k: 'cert',
      every: 24,
      when: 'Before any flight for the business',
      src: ['drone', 'drone2', 'drone3'],
      what: 'At least 16, and pass the FAA knowledge test. Refresher training every 24 months.',
    },

    // ---------- training ----------
    bbp: {
      t: 'Blood safety training',
      k: 'train',
      every: 12,
      cost: 'free to the worker, on paid time',
      when: 'Before the first task that could touch blood, then every year',
      src: ['bbp'],
      what: 'How germs in blood spread, gloves, needles and sharp waste, and what to do after a cut or splash.',
    },
    privacy: {
      t: 'Patient privacy (HIPAA) training',
      k: 'train',
      when: 'Soon after they start',
      src: ['hipaa'],
      what: 'Your own privacy rules, matched to what their job can see. Keep a note that it was done.',
    },
    aht: {
      t: 'Shaken baby (head trauma) prevention',
      k: 'train',
      cost: 'free online from DCF',
      when: 'Before they work with children under 5',
      src: ['gcc'],
      what: 'How to cope with a crying child and why shaking causes brain injury. Keep the certificate in their file.',
    },
    cccpr: {
      t: 'Infant and child CPR/AED',
      k: 'train',
      when: 'Within 3 months of starting with children',
      src: ['gcc'],
      what: 'From a state-approved provider, and kept current. If the card shows no end date, renew it every year.',
    },
    fitcpr: {
      t: 'CPR and first aid',
      k: 'train',
      when: 'Within 90 days of hire, or always have a trained person on site',
      src: ['fit', 'fit2'],
      what: 'Adult CPR (about 4 hours) and standard first aid (at least 5 hours). You choose: one trained person there whenever you are open, or everyone trained within 90 days.',
    },
    cpr: {
      t: 'CPR and first aid',
      k: 'train',
      when: 'In the first few months',
      src: [],
      what: 'A half-day class from the Red Cross, Heart Association or your fire department.',
    },
    tobaccotrain: {
      t: 'Tobacco sales training',
      k: 'train',
      cost: 'free online',
      when: 'Before they sell it',
      src: ['tobacco'],
      what: "WI Tobacco Check is the state's free course on checking ID. No sales to anyone under 21, no matter what.",
    },
    haz: {
      t: 'Chemical safety training',
      k: 'train',
      when: 'On their first day with the chemicals, and when a new one arrives',
      src: ['haz'],
      what: 'How to read the label and safety sheet, what never to mix, and what to do after a splash.',
    },
    fork: {
      t: 'Forklift training and check',
      k: 'train',
      every: 36,
      when: 'Before they drive it alone',
      src: ['fork', 'minors'],
      what: 'Lessons, practice, and someone qualified watching them drive. You sign and date it. Check them again at least every 3 years. Must be 18.',
    },
    under18: {
      t: 'Machines off limits under 18',
      k: 'age',
      when: 'Before you set their tasks',
      src: ['minors'],
      what: 'No forklifts or lifts, no meat slicers, no running trash compactors or balers, and almost no driving. Workers under 16 have tighter hours and tasks and may need a work permit.',
    },
    aide16: {
      t: 'At least 16 years old',
      k: 'age',
      when: 'At hire',
      src: ['gcc'],
      what: 'A program aide can be 16. An assistant teacher must be 18.',
    },
    fallwork: {
      t: 'Job site safety basics',
      k: 'train',
      when: 'First day on site',
      src: [],
      what: "Ladders, falls, power tools, eye protection, and who to call. OSHA's 10-hour course is the common way to do it.",
    },
    abuse: {
      t: 'Child abuse and neglect reporting',
      k: 'train',
      every: 24,
      when: 'Within one week of starting, then every 2 years',
      src: ['gcc'],
      what: 'The law, the signs, and how to report right away to the county or police.',
    },
    boundaries: {
      t: 'Safe-with-kids rules',
      k: 'train',
      when: 'Before the first session',
      src: [],
      what: 'Doors open or a window in the door, never alone out of sight, no private messages with a child, and who to tell if something seems wrong.',
    },
  };

  // Shared bundles, so the same rule reads the same everywhere.
  const hepb = why => ['hepb', 'offer', why];
  const bbp = why => ['bbp', 'law', why];
  const CLINIC_SHOTS = [
    ['flu', 'smart', 'They stand close to people who are already sick, all day, every winter.'],
    [
      'mmr',
      'smart',
      'One person with measles can expose a full waiting room, including babies too young for the shot.',
    ],
    ['varicella', 'smart', 'Chickenpox is dangerous for pregnant, newborn and very ill patients.'],
    ['tdap', 'smart', 'Whooping cough feels like a cold to an adult and can kill a baby.'],
  ];

  const INDUSTRIES = [
    // ---------- common ----------
    {
      id: 'shop',
      t: 'Shops and stores',
      ic: '🛍️',
      kinds: ['bookstore', 'gift', 'boutique', 'hardware', 'thrift', 'florist', 'games', 'retail'],
      line: 'Most shop jobs need nothing special by law. It changes with alcohol, tobacco, forklifts and teenagers.',
      levels: [
        {
          id: 'clerk',
          t: 'Cashier or stocker',
          does: 'Rings up, stocks shelves, helps customers.',
          plain: "No license, health test or shots are required for this job. Don't pay for ones you don't need.",
          needs: [
            [
              'bgcheck',
              'smart',
              'Skip it for basic floor work with someone vouched for. It earns its cost once they are alone with cash.',
            ],
          ],
        },
        {
          id: 'keys',
          t: 'Keyholder or shift lead',
          does: 'Opens and closes alone, handles the deposit.',
          needs: [
            [
              'bgcheck',
              'smart',
              'They have your keys, alarm and cash with nobody watching. A theft record can fairly count here.',
            ],
            ['cpr', 'smart', 'They are the one in charge when a customer collapses.'],
          ],
        },
        {
          id: 'age',
          t: 'Sells beer, wine or tobacco',
          does: 'Checks ID and says no.',
          needs: [
            [
              'barlic',
              'some',
              "Beer or wine: one licensed person must be there and able to watch every sale. One sale to a teenager can cost you the store's license.",
            ],
            [
              'tobaccotrain',
              'smart',
              'State checks use real young buyers. A trained clerk is the difference between a no and a fine.',
            ],
          ],
        },
        {
          id: 'stock',
          t: 'Stockroom with a forklift',
          does: 'Unloads trucks, runs the lift.',
          needs: [
            [
              'fork',
              'law',
              'A forklift weighs more than a car and tips easily. An untrained driver can crush someone.',
            ],
            ['haz', 'some', 'Needed if they handle cleaners, paint, propane or other hazardous products.'],
          ],
        },
        {
          id: 'teen',
          t: 'Worker under 18',
          does: 'After-school and weekend help.',
          needs: [
            [
              'under18',
              'law',
              "Teenagers get hurt by machines more often because they are new and won't say they are unsure.",
            ],
          ],
        },
      ],
    },
    {
      id: 'food',
      t: 'Restaurants, cafés and bars',
      ic: '🍳',
      kinds: ['cafe', 'bakery', 'diner'],
      line: 'One person holds the food certificate and one holds the alcohol license. Everyone agrees to stay home sick.',
      levels: [
        {
          id: 'server',
          t: 'Counter, server or dishwasher',
          does: 'Takes orders, carries food, washes up.',
          needs: [['foodill', 'law', 'One sick worker touching plates can make dozens of customers ill.']],
        },
        {
          id: 'cook',
          t: 'Cook, baker or barista',
          does: 'Makes the food.',
          needs: [
            ['foodill', 'law', 'They touch food that nobody cooks again before it is eaten.'],
            [
              'haz',
              'some',
              'Needed when they use degreaser, sanitizer or oven cleaner. Mixing bleach with some of them makes poison gas.',
            ],
            ['tetanus', 'smart', 'Kitchens mean knives and cuts.'],
          ],
        },
        {
          id: 'bar',
          t: 'Bartender',
          does: 'Serves alcohol.',
          needs: [
            [
              'barlic',
              'law',
              'If they run the bar alone, they need it. The course teaches when to stop serving, which protects lives and your license.',
            ],
            ['foodill', 'law', 'Ice and garnishes are food too.'],
          ],
        },
        {
          id: 'mgr',
          t: 'Kitchen or shift manager',
          does: 'Runs the kitchen, meets the inspector.',
          needs: [
            ['foodmgr', 'law', 'Someone has to know safe temperatures well enough to stop the line when it is wrong.'],
            ['foodill', 'law', 'They decide who goes home sick, so they need to know the rule best.'],
            ['barlic', 'some', 'If you serve alcohol, a licensed manager can cover any shift.'],
            ['bgcheck', 'smart', 'They handle deposits, keys and payroll cash.'],
          ],
        },
        {
          id: 'teen',
          t: 'Worker under 18',
          does: 'Busing, counter, dishes.',
          needs: [
            [
              'under18',
              'law',
              'Slicers and big mixers take fingers. The law keeps minors off them, even to clean them.',
            ],
            ['foodill', 'law', "Teens come to work sick because they fear losing the shift. Tell them they won't."],
          ],
        },
      ],
    },
    {
      id: 'cleaning',
      t: 'Home and office cleaning',
      ic: '🧽',
      kinds: ['cleaning'],
      line: 'Trust matters most in homes. Blood and strong chemicals matter most in clinics and after accidents.',
      levels: [
        {
          id: 'home',
          t: 'Home or office cleaner',
          does: "Works inside clients' homes or after hours.",
          needs: [
            ['bgcheck', 'smart', "They are alone with people's things. Clients ask, and a bond company may too."],
            [
              'haz',
              'law',
              'They carry chemicals all day. Bleach and ammonia together make a gas that puts people in the hospital.',
            ],
          ],
        },
        {
          id: 'lead',
          t: 'Crew lead',
          does: 'Holds keys and door codes, drives the crew.',
          needs: [
            ['bgcheck', 'smart', "They hold every client's key."],
            ['drivecheck', 'smart', 'One crash in your van with the crew inside is your claim.'],
            ['haz', 'law', 'They mix, label and teach the rest.'],
          ],
        },
        {
          id: 'clinic',
          t: 'Cleans clinics or care homes',
          does: 'Patient rooms, bathrooms, sharps bins nearby.',
          needs: [
            [
              'cgcheck',
              'some',
              "Care homes must check anyone, including a contractor's staff, with regular direct contact with residents. Ask the site.",
            ],
            bbp('Used needles turn up in trash bags.'),
            hepb('Hepatitis B can live on a surface for days, and one needle stick can pass it on.'),
            ['haz', 'law', 'Hospital disinfectants are stronger than store ones.'],
            ['flu', 'smart', 'They go room to room, so they can carry flu between patients.'],
          ],
        },
        {
          id: 'trauma',
          t: 'Crime or accident cleanup',
          does: 'Blood and body fluids.',
          needs: [
            bbp('Blood is the job, not a surprise.'),
            hepb('This is the highest blood contact of any cleaning work.'),
            ['respfit', 'some', 'Needed when the job calls for a respirator, such as for fumes or decay.'],
            ['haz', 'law', 'Heavy disinfectants in closed rooms.'],
            ['bgcheck', 'smart', "They walk into a family's worst day with nobody watching the valuables."],
          ],
        },
      ],
    },
    {
      id: 'care',
      t: 'Home care and care homes',
      ic: '🏡',
      kinds: [],
      line: "The people served can't always protect themselves, so the state checks everyone who gets close to them.",
      levels: [
        {
          id: 'pcw',
          t: 'Personal care worker',
          does: 'Bathing, dressing, meals, company.',
          needs: [
            ['cgcheck', 'law', 'They are alone with someone who may not be able to say what happened.'],
            ['carehealth', 'law', 'TB spreads through shared air, and older people get much sicker from it.'],
            bbp('Shaving, cuts and toileting can mean blood.'),
            hepb('The same contact with blood that calls for the training.'),
            ['flu', 'smart', 'Flu that is a bad week for you can kill a frail client.'],
            ['tdap', 'smart', 'Protects clients with weak lungs.'],
            ['cpr', 'smart', 'They may be the only one in the house.'],
          ],
        },
        {
          id: 'cna',
          t: 'Nurse aide (CNA)',
          does: 'Lifting, vital signs, hands-on care.',
          needs: [
            ['cna', 'law', 'Moving a person wrong breaks bones. The course has them practice before a real patient.'],
            ['cgcheck', 'law', 'Close, private care of people who depend on them.'],
            ['carehealth', 'law', 'They work within breathing distance of many residents.'],
            bbp('Needles, wounds and body fluids are daily work.'),
            hepb('Daily contact with blood and needles.'),
            ['covidoffer', 'some', 'Applies to nursing homes under federal rules.'],
            ...CLINIC_SHOTS,
          ],
        },
        {
          id: 'nurse',
          t: 'Nurse',
          does: 'Medicine, assessment, supervises aides.',
          needs: [
            ['prolic', 'law', 'They make medical decisions. A lapsed or limited license is your liability.'],
            ['cgcheck', 'law', 'A license does not replace the caregiver check.'],
            ['carehealth', 'law', 'Same air, same residents.'],
            bbp('They give the shots and draw the blood.'),
            hepb('Highest needle risk in the building.'),
            ['deacheck', 'some', 'Applies when your business holds a DEA registration.'],
            ...CLINIC_SHOTS,
          ],
        },
        {
          id: 'office',
          t: 'Office, kitchen or housekeeping',
          does: 'No hands-on care.',
          needs: [
            [
              'cgcheck',
              'some',
              'Required if the work brings them into regular direct contact with residents, which it usually does in a care home.',
            ],
            [
              'carehealth',
              'some',
              'Nursing homes and assisted living must screen every employee, not just caregivers.',
            ],
            ['privacy', 'law', 'They see names, rooms and records.'],
            ['foodill', 'some', 'For anyone in the kitchen. Residents get far sicker from bad food.'],
            ['flu', 'smart', 'They share the same halls.'],
          ],
        },
      ],
    },
    {
      id: 'clinic',
      t: 'Medical and dental offices',
      ic: '🩺',
      kinds: [],
      line: 'It splits by touch: who sees records, who touches patients, who handles needles.',
      levels: [
        {
          id: 'desk',
          t: 'Front desk or billing',
          does: 'Phones, records, payments. No patient care.',
          needs: [
            [
              'privacy',
              'law',
              "One careless word about a neighbor's visit is a privacy violation, and in a small town people notice.",
            ],
            [
              'clinictb',
              'smart',
              'They share the waiting room air. The state advises a baseline for health care staff.',
            ],
            ...CLINIC_SHOTS,
          ],
        },
        {
          id: 'ma',
          t: 'Medical assistant',
          does: 'Vitals, shots, blood draws.',
          needs: [
            bbp('Needles every hour.'),
            hepb('A needle stick is a matter of when, not if.'),
            ['privacy', 'law', 'They read the chart.'],
            ['clinictb', 'smart', 'Close to coughing patients all day.'],
            [
              'cgcheck',
              'some',
              'Required in the kinds of places the state licenses for care, like hospitals and home health. Ask DHS if yours counts.',
            ],
            ...CLINIC_SHOTS,
            ['cpr', 'smart', 'Patients faint after shots.'],
          ],
        },
        {
          id: 'da',
          t: 'Dental assistant',
          does: 'Helps chairside, cleans tools.',
          needs: [
            bbp('Spray from the drill carries blood and saliva.'),
            hepb('Mouth work means blood, and used tools cut through gloves.'),
            ['privacy', 'law', 'They see health histories.'],
            ['clinictb', 'smart', 'They work inches from open mouths.'],
            ...CLINIC_SHOTS,
          ],
        },
        {
          id: 'hyg',
          t: 'Dental hygienist',
          does: 'Cleans teeth on their own.',
          needs: [
            ['hyglic', 'law', "They work below the gum line without the dentist's hands there."],
            bbp('Bleeding gums are routine.'),
            hepb('Sharp tools and blood at every visit.'),
            ['clinictb', 'smart', 'They work inches from open mouths.'],
            ['privacy', 'law', "They keep the patient's chart."],
            ...CLINIC_SHOTS,
          ],
        },
        {
          id: 'pro',
          t: 'Nurse, therapist, doctor or dentist',
          does: 'Treats patients.',
          needs: [
            ['prolic', 'law', 'The license is what makes the work legal. Check it yourself, every time.'],
            bbp('They do the procedures.'),
            hepb('Highest exposure in the office.'),
            ['privacy', 'law', 'They set the example for everyone else.'],
            ['deacheck', 'some', 'Applies to anyone who can reach controlled drugs.'],
            ['clinictb', 'smart', 'A baseline makes it clear later whether an exposure happened at work.'],
            ...CLINIC_SHOTS,
          ],
        },
      ],
    },
    {
      id: 'childcare',
      t: 'Child care centers',
      ic: '🧸',
      kinds: ['daycare'],
      line: 'These are the rules for licensed group centers. Everyone in the building gets the fingerprint check, even the cook.',
      levels: [
        {
          id: 'aide',
          t: 'Program aide (16 or older)',
          does: 'Helps, never in charge of a group.',
          needs: [
            ['aide16', 'law', 'Old enough to help, not old enough to be the one responsible.'],
            ['ccbg', 'law', "Small children can't tell you if something is wrong."],
            ['ccexam', 'law', 'Illness runs through a room of toddlers in days.'],
            [
              'aht',
              'law',
              'A tired teenager with a screaming baby is exactly who this training protects.',
              'Before working with children under 5',
            ],
            ['abuse', 'law', 'They may be the one who notices a bruise. They need to know who to call.'],
            ['cccpr', 'law', 'Choking takes minutes, not the time it takes to find someone.'],
            ['ccentry', 'law', 'They need the basics of how children grow and behave.'],
          ],
        },
        {
          id: 'asst',
          t: 'Assistant teacher',
          does: 'Works with a group under a teacher.',
          needs: [
            ['ccbg', 'law', 'They change diapers and are sometimes the only adult in reach.'],
            ['ccexam', 'law', 'Shows they are free of TB and able to lift and chase children.'],
            ['aht', 'law', 'It only takes seconds of shaking to cause brain damage.'],
            ['abuse', 'law', 'They see each child up close every day, so they see changes first.'],
            ['cccpr', 'law', 'They are counted as one of the adults keeping children safe.'],
            ['ccentry', 'law', 'It teaches safe sleep, behavior and what is normal at each age.'],
            [
              'mmr',
              'smart',
              'Babies under 1 are usually too young for the measles shot, so the adults are their shield.',
            ],
            ['tdap', 'smart', 'Whooping cough is most dangerous to babies.'],
            ['flu', 'smart', 'Keeps staff on shift, so you keep your ratios.'],
          ],
        },
        {
          id: 'lead',
          t: 'Lead teacher',
          does: 'Plans the day and runs the group.',
          needs: [
            ['cclead', 'law', 'They make the call when no one else is in the room.'],
            ['ccbg', 'law', "The same check as everyone. A title doesn't replace it."],
            ['ccexam', 'law', 'They are with the children all day.'],
            ['aht', 'law', 'They show the rest of the room how to stay calm.'],
            ['abuse', 'law', 'The rest of the room will ask them what to do.'],
            ['cccpr', 'law', 'They lead in an emergency.'],
            ['mmr', 'smart', 'Protects babies too young for their shots.'],
            ['tdap', 'smart', 'Whooping cough is most dangerous to babies.'],
          ],
        },
        {
          id: 'other',
          t: 'Cook, driver or office',
          does: 'Not caring for children.',
          needs: [
            ['ccbg', 'law', 'Anyone who can walk the halls unescorted can reach a child.'],
            ['abuse', 'some', 'Required for anyone who comes in contact with the children.'],
            ['cccpr', 'some', 'Required if they are in regular contact with the children, like a driver.'],
            ['foodill', 'some', 'For the cook. Little ones get sicker from bad food.'],
            ['drivecheck', 'smart', 'For anyone driving children.'],
          ],
        },
        {
          id: 'director',
          t: 'Director',
          does: 'Runs the center, hires, answers to the state.',
          needs: [
            ['ccdirector', 'law', 'They are responsible for every room at once.'],
            ['ccbg', 'law', 'The top job gets the same check.'],
            ['ccexam', 'law', 'They cover classrooms when someone is out.'],
            ['aht', 'law', 'Named in the rule, even if they are mostly in the office.'],
            ['abuse', 'law', "Reports often start at their desk, and they can't wait."],
            ['cccpr', 'law', 'They step in when a teacher needs help.'],
          ],
        },
      ],
    },
    {
      id: 'school',
      t: 'Schools and tutoring',
      ic: '🏫',
      kinds: [],
      line: 'Public schools have strict rules. A private tutoring or music business has almost none, so set your own.',
      levels: [
        {
          id: 'teacher',
          t: 'Teacher (public school)',
          does: 'Leads the class.',
          needs: [
            ['dpilic', 'law', 'It shows they are trained for that age and subject.'],
            ['dpicheck', 'law', 'They are trusted alone with children every day.'],
            ['schoolexam', 'law', 'A TB case in a school means testing hundreds of families.'],
            ['mmr', 'smart', "In an outbreak, staff who can't show they are immune may have to stay home."],
            ['tdap', 'smart', 'Whooping cough still goes around schools.'],
          ],
        },
        {
          id: 'sub',
          t: 'Substitute',
          does: 'Covers a class for days or weeks.',
          needs: [
            ['subpermit', 'law', 'It is a lighter license because the assignment is short.'],
            ['dpicheck', 'law', 'A stranger to the children, alone with them on day one.'],
            ['schoolexam', 'law', 'They are school employees too.'],
          ],
        },
        {
          id: 'aide',
          t: 'Special education aide',
          does: 'One-to-one help, sometimes personal care.',
          needs: [
            ['aidelic', 'law', 'They help students who may not be able to report a problem.'],
            ['dpicheck', 'law', 'Comes with the license.'],
            ['schoolexam', 'law', 'Close contact all day.'],
            ['bbp', 'some', 'Needed if the job includes toileting, feeding tubes or bites.'],
            ['hepb', 'some', 'Must be offered free when the job includes that contact.'],
          ],
        },
        {
          id: 'support',
          t: 'Cook, custodian or office',
          does: 'In the building, not teaching.',
          needs: [
            ['schoolexam', 'law', 'The health exam rule covers every school employee, not only teachers.'],
            ['bgcheck', 'smart', "No state license means no state check. The district's own check fills that gap."],
            ['foodill', 'some', 'For the kitchen.'],
            ['haz', 'some', 'For custodians using cleaners and floor chemicals.'],
          ],
        },
        {
          id: 'tutor',
          t: 'Tutor, coach or music teacher (your own business)',
          does: 'Works with children, often one-to-one.',
          plain:
            'We found no Wisconsin license for private tutoring or lessons. Parents will still ask how you check people.',
          needs: [
            [
              'bgcheck',
              'smart',
              'One-to-one with children, with no state check behind it. Do it for everyone, every time.',
            ],
            ['boundaries', 'smart', 'Clear rules protect the child, and protect a good tutor from a false claim.'],
            ['cpr', 'smart', 'Parents have left them in charge.'],
          ],
        },
      ],
    },
    {
      id: 'salon',
      t: 'Salons and barbershops',
      ic: '💇',
      kinds: ['salon'],
      line: "Almost anyone who touches a client needs a state license. The front desk doesn't.",
      levels: [
        {
          id: 'desk',
          t: 'Front desk or cleanup',
          does: 'Books, sells, sweeps, washes towels.',
          plain:
            'No license needed, as long as they never do services. If you want them to shampoo or prep clients, ask the state (DSPS) first.',
          needs: [['haz', 'some', 'Needed if they mix or put away color, bleach or disinfectant.']],
        },
        {
          id: 'stylist',
          t: 'Hair stylist',
          does: 'Cuts, color, chemical services.',
          needs: [
            ['coslic', 'law', 'Color and relaxers can burn skin and eyes. School teaches what never to combine.'],
            ['haz', 'law', 'They breathe and touch strong chemicals all day.'],
            ['bbp', 'some', 'Needed if cuts and blood are a normal part of the job, like shaving.'],
          ],
        },
        {
          id: 'nails',
          t: 'Nail technician',
          does: 'Manicures, pedicures, acrylics.',
          needs: [
            ['nailic', 'law', 'Dirty tools and foot baths spread infection.'],
            ['haz', 'law', 'Acrylic dust and fumes harm lungs over the years.'],
          ],
        },
        {
          id: 'skin',
          t: 'Facials and waxing',
          does: 'Skin care and hair removal.',
          needs: [
            ['skinlic', 'law', 'Hot wax and peels can take skin off.'],
            ['haz', 'law', 'Peels and disinfectants are strong.'],
          ],
        },
        {
          id: 'barber',
          t: 'Barber',
          does: 'Cuts and straight-razor shaves.',
          needs: [
            ['barberlic', 'law', "A razor at someone's throat is a trained skill."],
            ['bbp', 'some', 'Needed when shaving is part of the job, because nicks bleed.'],
            ['hepb', 'some', 'Must be offered free when blood contact is expected.'],
          ],
        },
        {
          id: 'mgr',
          t: 'Salon manager',
          does: 'Runs the floor, answers to the inspector.',
          needs: [
            ['salonmgr', 'law', 'Someone on site has to know when a service is unsafe.'],
            ['bgcheck', 'smart', 'Handles the cash and the client list.'],
          ],
        },
      ],
    },
    {
      id: 'fitness',
      t: 'Gyms and studios',
      ic: '🏋️',
      kinds: ['fitness'],
      line: 'The rule that surprises owners: someone trained in CPR and first aid has to be covered.',
      levels: [
        {
          id: 'desk',
          t: 'Front desk',
          does: 'Check-in, sales, alone at 5 AM.',
          needs: [
            ['fitcpr', 'law', 'If they are the only one there, they must be the trained one.'],
            ['haz', 'some', 'Needed if they clean with more than ordinary sprays.'],
          ],
        },
        {
          id: 'trainer',
          t: 'Trainer or instructor',
          does: 'Coaches people through hard exercise.',
          needs: [
            ['fitcpr', 'law', 'Hearts stop during hard workouts. The first few minutes decide it.'],
            ['bgcheck', 'smart', 'One-to-one, hands-on, sometimes with teenagers.'],
          ],
        },
        {
          id: 'pool',
          t: 'Lifeguard',
          does: 'Watches the pool.',
          needs: [
            [
              'lifeguard',
              'some',
              "Depends on the pool's size and type. Drowning is quick and silent, and a trained eye spots it.",
            ],
            bbp('They give first aid as part of the job.'),
            hepb('Rescue and first aid can mean blood.'),
          ],
        },
      ],
    },
    {
      id: 'auto',
      t: 'Auto repair and body shops',
      ic: '🔩',
      kinds: ['autorepair'],
      line: 'No Wisconsin license is listed for a general mechanic, but air conditioning, paint and test drives have rules.',
      levels: [
        {
          id: 'helper',
          t: 'Helper or lot worker',
          does: 'Oil, tires, cleanup.',
          needs: [
            ['haz', 'law', 'Brake cleaner, battery acid and used oil.'],
            ['drivecheck', 'smart', "They move customers' cars."],
            ['tetanus', 'smart', 'Dirty metal and cut hands.'],
          ],
        },
        {
          id: 'tech',
          t: 'Technician',
          does: 'Diagnoses, repairs, test drives.',
          needs: [
            [
              'ac609',
              'some',
              'Required for anyone who works on car air conditioning. The gas burns skin and harms the air.',
            ],
            ['haz', 'law', 'They work with every chemical in the shop.'],
            ['drivecheck', 'smart', 'Your insurance covers their test drives, and can refuse a bad record.'],
            ['tetanus', 'smart', 'Cuts from rusty metal are routine.'],
          ],
        },
        {
          id: 'paint',
          t: 'Painter or body worker',
          does: 'Sands and sprays.',
          needs: [
            [
              'respfit',
              'law',
              "Paint hardeners can cause asthma that never goes away. A mask that doesn't fit doesn't protect.",
              'Before wearing a respirator, then every year',
            ],
            ['haz', 'law', 'The most dangerous chemicals in the building.'],
          ],
        },
      ],
    },
    {
      id: 'build',
      t: 'Contractors and trades',
      ic: '🔨',
      kinds: ['contractor'],
      line: 'Helpers need safety training. Wiring, pipes, permits and old paint each need their own paper.',
      levels: [
        {
          id: 'helper',
          t: 'Helper or laborer',
          does: 'Carries, demos, cleans up.',
          needs: [
            ['fallwork', 'smart', 'New workers get hurt most, and falls are the usual way.'],
            ['haz', 'law', 'Glues, solvents and concrete dust.'],
            ['under18', 'some', 'If they are under 18: no roofs, lifts, saws or demolition.'],
            ['tetanus', 'smart', 'Nails through boots.'],
          ],
        },
        {
          id: 'lead',
          t: 'Carpenter or crew lead',
          does: "Runs the job at the client's home.",
          needs: [
            [
              'dwellq',
              'some',
              'Needed for permits on one- and two-family homes. One qualified person covers the company.',
            ],
            ['leadsafe', 'some', "Homes built before 1978: sanding old paint can poison the client's children."],
            ['bgcheck', 'smart', 'They hold house keys and work alone there.'],
            ['drivecheck', 'smart', 'They drive the truck and trailer.'],
          ],
        },
        {
          id: 'elec',
          t: 'Electrician',
          does: 'Any wiring.',
          needs: [
            ['eleclic', 'law', "Bad wiring burns houses down years later. A handyman can't legally do it for hire."],
            ['fallwork', 'smart', 'Shock and falls are the two big killers in the trade.'],
          ],
        },
        {
          id: 'plumb',
          t: 'Plumber',
          does: 'Any pipes.',
          needs: [
            ['plumblic', 'law', 'A wrong connection can put sewage in drinking water.'],
            ['tetanus', 'smart', 'Dirty water and cut hands.'],
          ],
        },
        {
          id: 'hvac',
          t: 'Heating and cooling technician',
          does: 'Furnaces, A/C, coolers.',
          needs: [
            ['hvacreg', 'law', 'The business must be registered, because a bad furnace means carbon monoxide.'],
            ['ac608', 'law', 'Anyone who might release refrigerant needs it.'],
            ['eleclic', 'some', 'Needed if they do wiring beyond what the law exempts. Ask DSPS.'],
          ],
        },
      ],
    },
    {
      id: 'lawn',
      t: 'Lawn, trees and landscaping',
      ic: '🌱',
      kinds: ['lawn'],
      line: 'Mowing needs little. Spraying anything for pay needs a license, even store-bought weed killer.',
      levels: [
        {
          id: 'crew',
          t: 'Crew member',
          does: 'Mows, trims, plants.',
          needs: [
            ['fallwork', 'smart', 'Mowers, trimmers and heat. Ten minutes of training saves toes.'],
            ['tetanus', 'smart', 'Tetanus lives in soil, and this work means cuts.'],
            ['under18', 'some', 'For teenagers: no skid-steers or lifts, no driving, no chainsaws or chippers.'],
          ],
        },
        {
          id: 'spray',
          t: 'Sprays weeds or pests',
          does: 'Any pesticide for hire.',
          needs: [
            [
              'pestlic',
              'law',
              "The wrong mix or a windy day can kill a neighbor's garden, sicken a dog or reach a well.",
            ],
            ['haz', 'law', 'They handle it full strength.'],
            ['respfit', 'some', 'Needed when the label calls for a respirator.'],
          ],
        },
        {
          id: 'driver',
          t: 'Drives the truck and trailer',
          does: 'Hauls equipment.',
          needs: [
            [
              'truckfile',
              'some',
              'A truck and trailer over 10,001 pounds can fall under trucking rules. Add up the weight on the door stickers.',
            ],
            ['dotmed', 'some', 'Comes with those same rules.'],
            ['drivecheck', 'smart', 'A loose trailer is the worst thing your company can do to a stranger.'],
          ],
        },
      ],
    },
    {
      id: 'pets',
      t: 'Pets and veterinary',
      ic: '🐾',
      kinds: ['pets'],
      line: 'Pet shops need little. In a vet clinic the title on the badge decides who may do what.',
      levels: [
        {
          id: 'shop',
          t: 'Pet shop, groomer or kennel worker',
          does: 'Handles healthy animals.',
          needs: [
            ['tetanus', 'smart', 'Bites and scratches.'],
            ['haz', 'some', 'Needed for kennel disinfectants and flea products.'],
            ['rabies', 'smart', 'Worth asking a doctor about if you take in strays or animals with no shot records.'],
          ],
        },
        {
          id: 'asst',
          t: 'Vet assistant',
          does: 'Holds, cleans, feeds. No certificate.',
          needs: [
            [
              'rabies',
              'smart',
              'Once rabies symptoms start it is nearly always fatal, and they hold the animal that bites.',
            ],
            ['tetanus', 'smart', 'Bites and scratches are weekly.'],
            ['haz', 'law', 'Disinfectants and drugs.'],
            ['deacheck', 'some', 'Only if they can reach controlled drugs.'],
          ],
        },
        {
          id: 'cvt',
          t: 'Certified vet technician',
          does: 'Medical tasks under a vet.',
          needs: [
            [
              'vettech',
              'law',
              'Some tasks can be handed to a certified tech and not to an assistant. The state list decides, not the clinic.',
            ],
            ['rabies', 'smart', 'CDC lists vet technicians among people who should have it.'],
            ['deacheck', 'some', 'They draw up controlled drugs.'],
            ['tetanus', 'smart', 'Bites, needles and scalpels.'],
          ],
        },
        {
          id: 'vet',
          t: 'Veterinarian',
          does: 'Diagnoses, prescribes, operates.',
          needs: [
            ['prolic', 'law', 'Vet licenses are handled by DATCP, not DSPS. Look it up there.'],
            ['rabies', 'smart', 'CDC lists most vets among people who should have it.'],
            ['deacheck', 'some', "The clinic's drug registration depends on it."],
          ],
        },
      ],
    },
    {
      id: 'drive',
      t: 'Delivery and trucking',
      ic: '🚚',
      kinds: [],
      line: 'Weight decides the rules. A car needs almost nothing, a big truck needs a whole file.',
      levels: [
        {
          id: 'car',
          t: 'Delivers by car or small van',
          does: 'Local drop-offs.',
          needs: [
            [
              'drivecheck',
              'smart',
              'If they crash on your errand, you can be sued. Check that your insurance covers their own car.',
            ],
            [
              'under18',
              'some',
              'No driving on public roads for work at 16 or younger. At 17, only a little, in daylight, with limits.',
            ],
          ],
        },
        {
          id: 'box',
          t: 'Box truck (over 10,001 lb, no CDL)',
          does: 'Bigger loads.',
          needs: [
            [
              'truckfile',
              'law',
              'The government wants proof you checked the driver before a crash, not after. Trips only inside Wisconsin can differ, so ask WisDOT.',
            ],
            ['dotmed', 'law', 'A driver who passes out in a truck kills other people.'],
            ['drivecheck', 'law', 'Required at hire and every year.'],
          ],
        },
        {
          id: 'cdl',
          t: 'CDL driver',
          does: 'Heavy trucks, buses, hazardous loads.',
          needs: [
            ['cdl', 'law', 'Stopping 80,000 pounds is a different skill.'],
            [
              'drugtest',
              'law',
              'The Clearinghouse stops someone who failed a test last month from just changing companies.',
            ],
            ['dotmed', 'law', 'Heart, vision, sleep and diabetes all matter at that weight.'],
            ['truckfile', 'law', 'The first thing an inspector asks for.'],
            ['drivecheck', 'law', 'Every year, not just at hire.'],
          ],
        },
        {
          id: 'dock',
          t: 'Warehouse or dock',
          does: 'Loads trucks.',
          needs: [
            ['fork', 'law', 'People on foot share the floor with it.'],
            ['haz', 'some', 'Needed if they handle hazardous goods or battery charging.'],
          ],
        },
      ],
    },
    {
      id: 'carlot',
      t: 'Car lots',
      ic: '🚗',
      kinds: ['carlot'],
      line: "The person who sells needs a state license. The person who washes the cars doesn't.",
      levels: [
        {
          id: 'lot',
          t: 'Lot attendant',
          does: 'Moves and washes cars.',
          needs: [
            ['drivecheck', 'smart', 'They drive every car you own.'],
            [
              'under18',
              'some',
              'Under 17, no driving on public roads for work. No car lifts or hoists for anyone under 18.',
            ],
          ],
        },
        {
          id: 'sales',
          t: 'Salesperson',
          does: 'Sells to the public.',
          needs: [
            [
              'carlic',
              'law',
              "They handle people's biggest purchase after a house. The exam covers the forms that keep it honest.",
            ],
            ['drivecheck', 'smart', 'They ride along on test drives.'],
          ],
        },
        {
          id: 'mgr',
          t: 'Manager or finance',
          does: 'Loans, titles, deposits.',
          needs: [
            ['carlic', 'some', 'Needed if they also sell.'],
            ['bgcheck', 'smart', 'They see Social Security numbers and bank details all day.'],
          ],
        },
      ],
    },
    {
      id: 'stays',
      t: 'Hotels and short-term rentals',
      ic: '🛏️',
      kinds: ['stays'],
      line: 'The person with the room keys matters more than the title.',
      levels: [
        {
          id: 'clean',
          t: 'Room cleaner',
          does: "Alone in guests' rooms.",
          needs: [
            ['bgcheck', 'smart', 'They have a key to a room where a stranger sleeps.'],
            ['haz', 'law', 'Bathroom chemicals in small rooms with the door shut.'],
            ['bbp', 'some', 'Needed if cleaning blood or needles is an expected part of the job.'],
          ],
        },
        {
          id: 'desk',
          t: 'Front desk or host',
          does: 'Keys, codes, cards.',
          needs: [
            ['bgcheck', 'smart', 'They control every key and see every card.'],
            ['cpr', 'smart', 'They get the call when a guest is hurt at night.'],
          ],
        },
        {
          id: 'pool',
          t: 'Looks after the pool',
          does: 'Tests water, closes it when it is wrong.',
          needs: [
            [
              'poolop',
              'some',
              'A plain hotel pool needs a named operator. Slides or water features need a certified one.',
            ],
            ['haz', 'law', 'Pool acid and chlorine make a deadly gas together.'],
          ],
        },
      ],
    },
    // ---------- rarer ----------
    {
      id: 'security',
      t: 'Security guards',
      ic: '🛡️',
      rare: true,
      kinds: [],
      line: 'The state decides who can be a guard. A gun adds a second, much bigger set of rules.',
      levels: [
        {
          id: 'un',
          t: 'Unarmed guard',
          does: 'Watches, reports, talks people down.',
          needs: [
            ['guardpermit', 'law', 'They have authority over the public and access after hours.'],
            ['cpr', 'smart', 'They are usually first on the scene.'],
          ],
        },
        {
          id: 'armed',
          t: 'Armed guard',
          does: 'Carries a gun on duty.',
          needs: [
            ['guardpermit', 'law', 'It comes before the gun permit.'],
            ['guncert', 'law', "A mistake here can't be undone. The yearly refresher is because skill fades."],
            ['cpr', 'smart', 'They should be able to save the person they may have to stop.'],
          ],
        },
      ],
    },
    {
      id: 'tattoo',
      t: 'Tattoo and piercing',
      ic: '🖋️',
      rare: true,
      kinds: [],
      line: 'It is needle work, so blood safety rules apply just like in a clinic.',
      levels: [
        {
          id: 'artist',
          t: 'Tattooist or piercer',
          does: 'Breaks skin.',
          needs: [
            ['tattoolic', 'law', 'The state tracks who is doing it and where, so an infection can be traced.'],
            bbp('Every client bleeds a little.'),
            hepb('Applies to employees. Needles and blood all day.'),
          ],
        },
        {
          id: 'desk',
          t: 'Front desk or cleanup',
          does: 'Checks ID, cleans the room.',
          needs: [
            ['bbp', 'some', 'Needed if they clean stations or handle used needles.'],
            ['hepb', 'some', 'Must be offered free if they do that cleanup.'],
          ],
        },
      ],
    },
    {
      id: 'massage',
      t: 'Massage and bodywork',
      ic: '💆',
      rare: true,
      kinds: [],
      line: 'The license protects clients who are alone, undressed and trusting.',
      levels: [
        {
          id: 'mt',
          t: 'Massage therapist',
          does: 'Hands-on work.',
          needs: [
            [
              'massagelic',
              'law',
              'They need to know when massage is dangerous, like with a blood clot. The license also screens out some sex offenses.',
            ],
            ['bgcheck', 'smart', 'Behind a closed door with every client.'],
          ],
        },
        {
          id: 'desk',
          t: 'Front desk',
          does: 'Books and greets.',
          plain: 'Nothing special required.',
          needs: [['bgcheck', 'smart', 'Only if they close alone or handle the cash.']],
        },
      ],
    },
    {
      id: 'pool',
      t: 'Pools, water parks and camps',
      ic: '🏊',
      rare: true,
      kinds: [],
      line: 'How many guards you need depends on the size of the pool and how many people are in it.',
      levels: [
        {
          id: 'guard',
          t: 'Lifeguard',
          does: 'Watches the water, nothing else.',
          needs: [
            [
              'lifeguard',
              'law',
              'Drowning looks quiet. Three cards mean they can spot it, reach the person and restart a heart.',
            ],
            bbp('First aid is part of the job.'),
            hepb('They treat cuts and nosebleeds.'),
          ],
        },
        {
          id: 'slide',
          t: 'Slide attendant',
          does: 'Spaces out riders.',
          plain: 'No lifeguard card needed, but they can never stand in for a guard.',
          needs: [['cpr', 'smart', 'One more pair of trained hands.']],
        },
        {
          id: 'op',
          t: 'Pool operator',
          does: 'Water and pumps.',
          needs: [
            ['poolop', 'law', 'Bad water makes whole families sick. Water attractions need a certified operator.'],
            ['haz', 'law', 'Acid and chlorine must never meet.'],
          ],
        },
      ],
    },
    {
      id: 'bus',
      t: 'School buses',
      ic: '🚌',
      rare: true,
      kinds: [],
      line: 'The strictest driving job there is, because of who is on board.',
      levels: [
        {
          id: 'driver',
          t: 'School bus driver',
          does: 'Drives children, alone with them.',
          needs: [
            ['busendorse', 'law', 'One adult, dozens of children, no one else watching.'],
            ['cdl', 'law', 'Most school buses need one.'],
            ['drugtest', 'law', 'The same test every CDL driver takes.'],
            ['cpr', 'smart', 'Help may be 20 minutes away on a country road.'],
          ],
        },
      ],
    },
    {
      id: 'funeral',
      t: 'Funeral homes',
      ic: '⚱️',
      rare: true,
      kinds: [],
      line: 'Licensed work, blood safety, and a lot of trust from grieving families.',
      levels: [
        {
          id: 'dir',
          t: 'Funeral director',
          does: 'Embalms, arranges, signs papers.',
          needs: [
            ['prolic', 'law', "They handle remains, legal papers and people's prepaid money."],
            bbp('Embalming is blood work.'),
            hepb('The person can still carry hepatitis B after death.'),
            ['respfit', 'some', 'Needed when a respirator is used for embalming chemicals.'],
          ],
        },
        {
          id: 'app',
          t: 'Apprentice',
          does: 'Learns under a director.',
          needs: [
            ['funeralapp', 'law', 'It ties them to a licensed home that answers for them.'],
            bbp('They learn by doing the same work.'),
            hepb('Same contact as the director.'),
          ],
        },
        {
          id: 'help',
          t: 'Removal or service helper',
          does: 'Moves the person, sets up.',
          needs: [
            bbp('Moving a person can mean body fluids.'),
            hepb('Offered for the same reason.'),
            ['drivecheck', 'smart', 'They drive the hearse, in front of the family.'],
            ['bgcheck', 'smart', 'They enter homes on the worst day, with valuables around.'],
          ],
        },
      ],
    },
    {
      id: 'pharmacy',
      t: 'Pharmacies',
      ic: '💊',
      rare: true,
      kinds: [],
      line: 'Who may touch the medicine, and who may only touch the register.',
      levels: [
        {
          id: 'clerk',
          t: 'Clerk',
          does: 'Register and shelves only.',
          needs: [
            ['privacy', 'law', 'They hear what everyone in town takes.'],
            ['bgcheck', 'smart', 'They work feet away from drugs people steal.'],
          ],
        },
        {
          id: 'tech',
          t: 'Pharmacy technician',
          does: 'Counts and fills.',
          needs: [
            ['pharmtech', 'law', 'The state wants a name on file for everyone who fills a bottle.'],
            ['deacheck', 'law', 'They handle opioids.'],
            ['privacy', 'law', 'They see the whole record.'],
            ['flu', 'smart', 'Sick people come to the counter.'],
          ],
        },
        {
          id: 'rph',
          t: 'Pharmacist',
          does: 'Checks, advises, gives shots.',
          needs: [
            ['prolic', 'law', 'They are the last one to catch a deadly mix.'],
            ['deacheck', 'law', 'They answer for every pill.'],
            ['privacy', 'law', 'They counsel people face to face.'],
            ['bbp', 'some', 'Needed if they give shots.'],
            ['hepb', 'some', 'Must be offered free if they give shots.'],
            ['flu', 'smart', 'They see sick people all winter.'],
          ],
        },
      ],
    },
    {
      id: 'abate',
      t: 'Asbestos and lead removal',
      ic: '☣️',
      rare: true,
      kinds: [],
      line: 'The harm shows up decades later, so the state certifies each person, not just the company.',
      levels: [
        {
          id: 'worker',
          t: 'Asbestos worker',
          does: 'Removes and bags it.',
          needs: [
            ['asbworker', 'law', "One fiber can't be seen or felt. Lung disease comes 20 or more years later."],
            ['respfit', 'law', 'The mask is the only thing between them and it.'],
          ],
        },
        {
          id: 'sup',
          t: 'Asbestos supervisor',
          does: 'Can stop the job.',
          needs: [
            ['asbsup', 'law', 'An extra day of training, because they answer for the whole crew and the air.'],
            ['respfit', 'law', 'They go in too.'],
          ],
        },
        {
          id: 'lead',
          t: 'Lead-safe renovator',
          does: 'Repairs in older homes.',
          needs: [
            ['leadsafe', 'law', "A little lead dust can lower a child's ability to learn for life."],
            ['respfit', 'some', 'Needed when the work calls for a respirator.'],
          ],
        },
      ],
    },
    {
      id: 'heavy',
      t: 'Cranes and blasting',
      ic: '🏗️',
      rare: true,
      kinds: [],
      line: 'Rare jobs where one mistake reaches people who never agreed to the risk.',
      levels: [
        {
          id: 'crane',
          t: 'Crane operator',
          does: 'Lifts loads over people.',
          needs: [
            ['crane', 'law', 'Wind, reach and weight change the limit every minute.'],
            ['fallwork', 'smart', 'They need to know the rest of the site.'],
          ],
        },
        {
          id: 'blast',
          t: 'Blaster',
          does: 'Sets charges.',
          needs: [
            ['blaster', 'law', 'The class sets how close to a house they may work.'],
            ['atfcheck', 'law', 'Keeps explosives from people barred by federal law.'],
          ],
        },
        {
          id: 'helper',
          t: 'Blasting helper',
          does: 'Carries and stores explosives.',
          needs: [
            ['atfcheck', 'law', 'Carrying it counts as possessing it.'],
            ['blaster', 'some', "Not needed if they only work under a licensed blaster's direct supervision."],
          ],
        },
      ],
    },
    {
      id: 'drone',
      t: 'Drone photos and spraying',
      ic: '🛸',
      rare: true,
      kinds: [],
      line: 'Flying for your business is commercial flying, even one photo of your own roof.',
      levels: [
        {
          id: 'pilot',
          t: 'Drone pilot',
          does: 'Photos, video, roof checks.',
          needs: [['dronelic', 'law', 'They share the sky with medical helicopters.']],
        },
        {
          id: 'spray',
          t: 'Drone sprayer',
          does: 'Sprays fields or weeds.',
          needs: [
            [
              'dronelic',
              'law',
              'The basic pilot certificate comes first. The FAA has more rules for spraying, so ask them before you offer it.',
            ],
            ['pestlic', 'law', 'It is still pesticide for hire, just from the air.'],
          ],
        },
      ],
    },
  ];

  // The rules around the rules: how to ask for health information without breaking the law.
  const FAIR = [
    [
      'Offer the job first',
      'No health questions, exams or shot records until you have made the offer. Then ask the same of everyone hired for that same job.',
      ['eeoc'],
    ],
    [
      'Pay for exams you require',
      'In Wisconsin a private employer may not make a worker or applicant pay for a medical exam the employer requires.',
      ['pay'],
    ],
    [
      'Leave room for a no',
      'Someone may have a medical or religious reason not to get a shot. Talk about what else could work, and get advice before you turn anyone away over it.',
      ['eeocv'],
    ],
    [
      'Keep health papers apart',
      'Test results, shot records and doctor\'s notes go in a separate locked folder, not the HR file. This app only keeps "handled", never the result.',
      ['eeocv'],
    ],
    [
      'Tie every check to the task',
      'Ask only for what this job needs. A record or a health answer counts only when it matters for the work.',
      [],
    ],
  ];

  window.SSJobReqs = { CHECKED, SRC, KINDS, STRENGTH, REQ, INDUSTRIES, FAIR };
})();
