// Who hands out money near a store: the people and offices behind "Money near you" (#/findmoney), for 12 Midwest states.
// Christian, Dec 22 2026: a search "that gets you in touch with exactly who" gives out the loans and grants, from the
// state, the county, the city and local organizations.
//
// Every row was read on the office's own page, a state page or an official list on CHECKED (the `src` link). People change
// jobs: the screen shows the date, and docs/GUIDES-RECHECK.md lists this file for the monthly re-check. Where no
// verified person was found, the screen gives an official finder or a ready-made web search instead of a guess.
//
//   PEOPLE   {st, level: county|region|state|lender, org, who, phone, email, url, counties, what, src}
//            `counties` is a "|" list; a row without it covers the whole state
//   FINDERS  official "find yours" pages by state
//   PURPOSES what the money is for, and FOR, which programs in opps-data.js pay for it
//   SCRIPT   what to say on the first call;  PATH  the seven steps;  FIELDS  the application questions
(function () {
  const CHECKED = '2026-12-22';
  const PEOPLE = [];
  // One source and one job description for a run of rows, so each row holds only what differs.
  const add = (st, level, what, src, rows) =>
    rows.forEach(([org, who, phone, email, url, counties]) =>
      PEOPLE.push({ st, level, what, src, org, who, phone, email, url, counties }),
    );

  // ---------- Wisconsin ----------
  add(
    'WI',
    'county',
    'Runs the local grants and loan funds, and knows which ones have money left.',
    'https://langladecountyedc.org/news/langlade-county-economic-development-corporation-welcomes-melissa-kieper-as-executive-director/',
    [
      [
        'Langlade County Economic Development Corporation',
        'Melissa Kieper, executive director',
        '715-623-2085',
        '',
        'https://langladecountyedc.org/',
        'Langlade',
      ],
    ],
  );
  const wedc = (who, ext, email, counties) => [
    'Wisconsin Economic Development Corporation (WEDC)',
    who + ', regional director',
    '608-210-' + ext,
    email + '@wedc.org',
    'https://wedc.org/',
    counties,
  ];
  const NW = 'Ashland|Bayfield|Burnett|Douglas|Iron|Price|Rusk|Sawyer|Taylor|Washburn',
    SW = 'Crawford|Grant|Green|Iowa|Lafayette|Richland',
    SOUTH = 'Columbia|Dane|Dodge|Jefferson|Rock|Sauk',
    NEW =
      'Brown|Calumet|Door|Fond du Lac|Green Lake|Kewaunee|Manitowoc|Marquette|Menominee|Outagamie|Shawano|Sheboygan|Waupaca|Waushara|Winnebago',
    SE = 'Kenosha|Milwaukee|Ozaukee|Racine|Walworth|Washington|Waukesha';
  add(
    'WI',
    'state',
    'The state’s person for your county. Ask which state money reaches small stores through your town or county.',
    'https://wedc.org/wp-content/uploads/2026/12/REDD-Map-2026-12.pdf',
    [
      wedc('Dave Wierzba', '6824', 'david.wierzba', NW),
      wedc('Ross Pietzcak', '6785', 'ross.pietzcak', 'Barron|Chippewa|Dunn|Eau Claire|Pierce|Polk|St. Croix'),
      wedc('Majel Hein', '6818', 'majel.hein', 'Buffalo|Jackson|Juneau|La Crosse|Monroe|Pepin|Trempealeau|Vernon'),
      wedc('Ela Kakde', '6876', 'ela.kakde', SW),
      wedc('Angie Close', '6730', 'angie.close', 'Florence|Forest|Langlade|Marinette|Oconto|Oneida|Vilas'),
      wedc('Josh Miller', '6735', 'joshua.miller', 'Adams|Clark|Lincoln|Marathon|Portage|Wood'),
      wedc('Vanessa Ineza', '6728', 'vanessa.ineza', SOUTH),
      wedc('James Cleveland', '6743', 'james.cleveland', NEW),
      wedc('Neil White', '6739', 'neil.white', SE),
    ],
  );
  add(
    'WI',
    'region',
    'A regional group that works across several counties and usually knows the local loan funds in them.',
    'https://wedc.org/wp-content/uploads/2026/03/REDO-Map-032326.pdf',
    [
      ['Visions Northwest', 'Sheldon Johnson', '715-635-2197', 'sjohnson@nwrpc.com', '', NW],
      [
        'Momentum West',
        'Steve Jahn',
        '715-874-4673',
        'steve@momentumwest.org',
        '',
        'Barron|Chippewa|Clark|Dunn|Eau Claire|Pepin|Pierce|Polk|St. Croix',
      ],
      [
        '7 Rivers Alliance',
        'Chris Hardie',
        '608-787-8777',
        'chris@7riversalliance.org',
        '',
        'Buffalo|Crawford|Jackson|Juneau|La Crosse|Monroe|Trempealeau|Vernon',
      ],
      ['Prosperity Southwest', 'Olivia Otte', '608-328-9452', 'olivia@greencountydevelopment.com', '', SW],
      [
        'Grow North',
        'Thomas Wartman',
        '715-365-4468',
        'grownorthed@gmail.com',
        '',
        'Florence|Forest|Langlade|Lincoln|Marinette|Oconto|Oneida|Vilas',
      ],
      [
        'Centergy',
        'Angel Laidlaw',
        '715-849-5510 ext. 307',
        'president@centergy.net',
        '',
        'Adams|Marathon|Portage|Wood',
      ],
      ['Greater Madison Chamber', 'Kevin Little', '608-443-1949', 'kevin@madisonbiz.com', '', SOUTH],
      [
        'New North',
        'Patti Habeck',
        '920-427-5925',
        'patti.habeck@thenewnorth.com',
        '',
        NEW + '|Florence|Marinette|Oconto',
      ],
      ['Milwaukee 7', 'Rebecca Gries', '414-287-4140', 'rgries@mke7.com', '', SE],
    ],
  );

  // ---------- Indiana ----------
  const ocra = (who, phone, email, counties) => [
    'Indiana Office of Community and Rural Affairs (OCRA)',
    who + ', community liaison',
    phone,
    email + '@ocra.in.gov',
    'https://www.in.gov/ocra/about/community-liaisons',
    counties,
  ];
  add(
    'IN',
    'state',
    'The state’s person for your county. Grants here go to the town first, so ask what your town has open for stores.',
    'https://www.in.gov/ocra/about/community-liaisons',
    [
      ocra(
        'Gerry White',
        '317-694-8372',
        'gewhite',
        'Benton|Cass|Carroll|Clinton|Fountain|Fulton|Jasper|Lake|Porter|LaPorte|Marshall|Montgomery|Newton|Pulaski|Starke|St. Joseph|Tippecanoe|White|Warren',
      ),
      ocra(
        'Lindsey Hammond',
        '317-741-2264',
        'lhammond',
        'Adams|Allen|Blackford|DeKalb|Elkhart|Grant|Howard|Huntington|Jay|Kosciusko|LaGrange|Miami|Noble|Steuben|Wabash|Wells|Whitley',
      ),
      ocra(
        'Molly Marcuson',
        '317-605-5816',
        'mmarcuson',
        'Boone|Delaware|Hamilton|Hancock|Henry|Hendricks|Johnson|Madison|Marion|Morgan|Owen|Parke|Putnam|Randolph|Rush|Shelby|Tipton|Vermillion|Wayne',
      ),
      ocra(
        'Taten Arnold',
        '317-690-9736',
        'tatarnold',
        'Bartholomew|Brown|Clark|Dearborn|Decatur|Fayette|Floyd|Franklin|Harrison|Jackson|Jefferson|Jennings|Ohio|Ripley|Switzerland|Scott|Union|Washington',
      ),
      ocra(
        'Johnny Kincaid',
        '317-760-5097',
        'jkincaid1',
        'Clay|Crawford|Daviess|Dubois|Gibson|Greene|Knox|Lawrence|Martin|Monroe|Orange|Perry|Posey|Spencer|Sullivan|Vanderburgh|Vigo|Warrick',
      ),
    ],
  );

  // ---------- Iowa: councils of governments (Iowa Code 28H.1) ----------
  const cog = (org, counties) => [org, '', '515-750-2310 ext. 2', '', 'https://www.iowacog.com/', counties];
  add(
    'IA',
    'region',
    'Iowa’s regional councils run local loan funds for small businesses. This number is their state association: ask for your council’s loan person.',
    'https://www.legis.iowa.gov/docs/code/2026/28H.pdf',
    [
      cog('Upper Explorerland Regional Planning Commission', 'Allamakee|Clayton|Fayette|Howard|Winneshiek'),
      cog(
        'North Iowa Area Council of Governments',
        'Cerro Gordo|Floyd|Franklin|Hancock|Kossuth|Mitchell|Winnebago|Worth',
      ),
      cog(
        'Northwest Iowa Planning and Development Commission',
        "Buena Vista|Clay|Dickinson|Emmet|Lyon|O'Brien|Osceola|Palo Alto|Sioux",
      ),
      cog('Siouxland Interstate Metropolitan Planning Council', 'Ida|Monona|Plymouth|Woodbury|Cherokee'),
      cog('MIDAS Council of Governments', 'Calhoun|Hamilton|Humboldt|Pocahontas|Webster|Wright'),
      cog('Region Six Planning Commission', 'Hardin|Poweshiek|Tama|Marshall'),
      cog('Iowa Northland Regional Council of Governments', 'Black Hawk|Bremer|Buchanan|Butler|Chickasaw|Grundy'),
      cog('East Central Intergovernmental Association', 'Cedar|Clinton|Delaware|Dubuque|Jackson'),
      cog('Bi-State Regional Commission', 'Scott|Muscatine'),
      cog('East Central Iowa Council of Governments', 'Benton|Iowa|Johnson|Jones|Linn|Washington'),
      cog('Region XII Council of Governments', 'Audubon|Carroll|Crawford|Greene|Guthrie|Sac'),
      cog('Southwest Iowa Planning Council', 'Cass|Fremont|Harrison|Montgomery|Page|Shelby'),
      cog('Southern Iowa Council of Governments', 'Adair|Adams|Clarke|Decatur|Madison|Ringgold|Taylor|Union'),
      cog('Area 15 Regional Planning Commission', 'Davis|Jefferson|Keokuk|Mahaska|Van Buren|Wapello'),
      cog('Southeast Iowa Regional Planning Commission', 'Des Moines|Henry|Lee|Louisa'),
      cog('Metropolitan Area Planning Agency', 'Mills|Pottawattamie'),
      cog('Chariton Valley Council of Governments', 'Appanoose|Lucas|Monroe|Wayne'),
    ],
  );
  add(
    'IA',
    'state',
    'Runs the downtown programs, including Open 4 Business for stores in Main Street districts.',
    'https://opportunityiowa.gov/events/open-4-business',
    [
      [
        'Main Street Iowa (Iowa Economic Development Authority)',
        'Brooke Cave',
        '515-348-6182',
        '',
        'https://opportunityiowa.gov/',
        '',
      ],
    ],
  );

  // ---------- Missouri: regional planning commissions ----------
  add(
    'MO',
    'region',
    'Plans for several counties at once. Many run a small loan fund or know who does.',
    'https://www.modot.org/regional-planning-commissions',
    [
      [
        'Boonslick Regional Planning Commission',
        'Teresa Lee',
        '636-456-3473',
        'tlee@boonslick.org',
        '',
        'Lincoln|Montgomery|Warren',
      ],
      [
        'Bootheel Regional Planning Commission',
        'Jim Grebing',
        '573-614-5178 ext. 103',
        'jgrebing@bootrpc.com',
        '',
        'Dunklin|Mississippi|New Madrid|Pemiscot|Scott|Stoddard',
      ],
      [
        'East-West Gateway Council of Governments',
        'Jim Wild, executive director',
        '314-421-4220',
        'jim.wild@ewgateway.org',
        '',
        'Franklin|Jefferson|St. Charles|St. Louis|St. Louis city',
      ],
      [
        'Green Hills Regional Planning Commission',
        'Lisa Colson',
        '660-359-5636',
        'lisa@ghrpc.org',
        '',
        'Caldwell|Carroll|Chariton|Daviess|Grundy|Harrison|Linn|Livingston|Mercer|Putnam|Sullivan',
      ],
      [
        'Kaysinger Basin Regional Planning Commission',
        'Ashley Swartz',
        '660-885-3393',
        'ashley@kaysinger.com',
        '',
        'Bates|Benton|Cedar|Henry|Hickory|St. Clair|Vernon',
      ],
      [
        'Lake of the Ozarks Council of Local Governments',
        '',
        '573-346-5692',
        '',
        'https://loclg.org/',
        'Camden|Laclede|Miller|Morgan|Pulaski',
      ],
      [
        'Mark Twain Regional Council of Governments',
        'Cindy Hultz',
        '573-565-2203',
        'hultzcog@rallstech.com',
        '',
        'Audrain|Macon|Marion|Monroe|Pike|Ralls|Randolph|Shelby',
      ],
      [
        'Meramec Regional Planning Commission',
        'Bonnie Prigge',
        '573-265-2993',
        'bprigge@meramecregion.org',
        '',
        'Crawford|Dent|Gasconade|Maries|Phelps|Washington',
      ],
      [
        'Mid-America Regional Council',
        'David Warm, executive director',
        '816-474-4240',
        'dwarm@marc.org',
        '',
        'Cass|Clay|Jackson|Platte|Ray',
      ],
      [
        'Mid-Missouri Regional Planning Commission',
        'David Bock',
        '573-657-9779',
        'davidbock@midmorpc.org',
        '',
        'Boone|Callaway|Cole|Cooper|Howard|Moniteau|Osage',
      ],
      [
        'Mo-Kan Regional Council',
        'Kathy Hahn',
        '816-233-3144',
        'kathy@mo-kan.org',
        '',
        'Andrew|Buchanan|Clinton|DeKalb',
      ],
      [
        'Northeast Missouri Regional Planning Commission',
        'Derek Weber',
        '660-465-7281',
        'derekweber@nemorpc.org',
        '',
        'Adair|Clark|Knox|Lewis|Schuyler|Scotland',
      ],
      [
        'Northwest Missouri Regional Council of Governments',
        'Jerri Dearmont',
        '660-582-5121',
        'jerri@nwmorcog.org',
        '',
        'Atchison|Gentry|Holt|Nodaway|Worth',
      ],
      [
        'Ozark Foothills Regional Planning Commission',
        'Alan Lutes',
        '573-785-6402',
        'alan@ofrpc.org',
        '',
        'Butler|Carter|Reynolds|Ripley|Wayne',
      ],
      [
        'Harry S Truman Coordinating Council',
        'Carrie Campbell',
        '417-385-7195',
        'ccampbell@hstcc.org',
        '',
        'Barton|Jasper|McDonald|Newton',
      ],
      [
        'Pioneer Trails Regional Planning Commission',
        'Christopher Hess',
        '660-463-7934',
        'chris@trailsrpc.org',
        '',
        'Johnson|Lafayette|Pettis|Saline',
      ],
      [
        'South Central Ozark Council of Governments',
        'Trent Courtney',
        '417-256-4226',
        'tcourtney@scocog.org',
        '',
        'Douglas|Howell|Oregon|Ozark|Shannon|Texas|Wright',
      ],
      [
        'Southeast Missouri Regional Planning and Economic Development Commission',
        'Jeremy Tanz',
        '573-547-8357',
        'jtanz@semorpc.org',
        '',
        'Bollinger|Cape Girardeau|Iron|Madison|Perry|Ste. Genevieve|St. Francois',
      ],
      [
        'Southwest Missouri Council of Governments',
        'Jason Ray',
        '417-836-6900',
        'jasonray@missouristate.edu',
        '',
        'Barry|Christian|Dade|Dallas|Greene|Lawrence|Polk|Stone|Taney|Webster',
      ],
    ],
  );

  // ---------- North Dakota: regional councils ----------
  add(
    'ND',
    'region',
    'Regional councils lend to small businesses and help with state applications.',
    'https://www.commerce.nd.gov/community-services/low-income-programs/community-development-block-grant-cdbg/regional-councils',
    [
      [
        'Tri-County Regional Development Council',
        '',
        '701-577-1358',
        'cyrenaw@ci.williston.nd.us',
        'https://tricountyrdc.com',
        'Divide|Williams|McKenzie',
      ],
      [
        'Souris Basin Planning Council',
        '',
        '701-255-1982',
        'info@sourisbasin.org',
        'https://www.sourisbasin.org/',
        'Burke|Renville|Bottineau|Mountrail|Ward|McHenry|Pierce',
      ],
      [
        'North Central Planning Council',
        '',
        '701-662-8131',
        'sandyncpc@gondtc.com',
        '',
        'Rolette|Towner|Cavalier|Benson|Ramsey|Eddy',
      ],
      [
        'Red River Regional Council',
        '',
        '701-352-3550',
        'dawn@redriverrc.com',
        'https://redriverrc.com/',
        'Pembina|Walsh|Nelson|Grand Forks',
      ],
      [
        'Lake Agassiz Development Group',
        '',
        '701-235-1197',
        'info@lakeagassiz.com',
        'https://lakeagassiz.com/',
        'Steele|Traill|Cass|Ransom|Sargent|Richland',
      ],
      [
        'South Central Dakota Regional Council',
        '',
        '701-952-8050',
        'tredlin@scdrc.org',
        'https://scdrc.org/',
        'Wells|Foster|Griggs|Stutsman|Barnes|Logan|LaMoure|McIntosh|Dickey',
      ],
      [
        'Lewis and Clark Development Group',
        '',
        '701-667-7600',
        'info@lcdgroup.org',
        'https://lcdgroup.org/',
        'McLean|Sheridan|Mercer|Oliver|Burleigh|Kidder|Morton|Grant|Emmons|Sioux',
      ],
      [
        'Roosevelt Custer Regional Council',
        '',
        '701-483-1241',
        'rcrc@ndsupernet.com',
        'https://rooseveltcuster.com/',
        'Dunn|Golden Valley|Billings|Stark|Slope|Hettinger|Bowman|Adams',
      ],
    ],
  );
  add(
    'ND',
    'state',
    'Runs Flex PACE, which pays down the interest on a loan from your own bank when your town chips in.',
    'https://bnd.nd.gov/business/flex-pace-program/',
    [['Bank of North Dakota', '', '701-328-5795', '', 'https://bnd.nd.gov/business/flex-pace-program/', '']],
  );

  // ---------- South Dakota: planning districts ----------
  add(
    'SD',
    'region',
    'Your planning district helps towns and businesses find and apply for state and federal money.',
    'https://danr.sd.gov/Funding/docs/PDMap2024.pdf',
    [
      [
        'First District Association of Local Governments',
        'Todd Kays, executive director',
        '605-882-5115',
        'todd@1stdistrict.org',
        '',
        'Roberts|Grant|Codington|Deuel|Clark|Hamlin|Kingsbury|Brookings|Miner|Lake|Moody',
      ],
      [
        'South Eastern Council of Governments',
        'Lynne Keller Forbes, executive director',
        '605-367-5390',
        'lynne@secog.org',
        '',
        'McCook|Minnehaha|Turner|Lincoln|Clay|Union',
      ],
      [
        'Planning & Development District III',
        'Lori Cowman, executive director',
        '605-665-4408',
        'loric@districtiii.org',
        '',
        'Lyman|Buffalo|Brule|Jerauld|Aurora|Sanborn|Davison|Hanson|Tripp|Gregory|Charles Mix|Douglas|Hutchinson|Bon Homme|Yankton',
      ],
      [
        'Northeast Council of Governments',
        'Eric Senger, executive director',
        '605-626-2595',
        'eric@necog.org',
        '',
        'Campbell|McPherson|Brown|Marshall|Day|Walworth|Edmunds|Potter|Faulk|Spink|Hand|Beadle',
      ],
      [
        'Central South Dakota Enhancement District',
        '',
        '605-773-2785',
        '',
        '',
        'Corson|Dewey|Ziebach|Sully|Hughes|Hyde|Stanley|Haakon|Jones|Jackson|Mellette|Todd|Oglala Lakota',
      ],
      [
        'Black Hills Council of Local Governments',
        'Jennifer Sietsema, executive director',
        '605-394-2681',
        'jsietsema@wrbsc.com',
        '',
        'Harding|Perkins|Butte|Meade|Lawrence|Pennington|Custer|Fall River|Bennett|Oglala Lakota',
      ],
    ],
  );

  // ---------- Nebraska: development districts ----------
  add(
    'NE',
    'region',
    'Your development district. Several run loan funds that fill the gap beside a bank loan. (This list is from 2018, so the number may have moved.)',
    'https://www.nado.org/wp-content/uploads/2021/10/Nebraska_report.FINAL_DRAFT.Jan11.18.pdf',
    [
      [
        'Central Nebraska Economic Development District',
        '',
        '402-340-0106',
        '',
        'https://www.cnedd.org',
        'Blaine|Boyd|Brown|Cherry|Custer|Garfield|Greeley|Holt|Keya Paha|Loup|Rock|Sherman|Valley|Wheeler',
      ],
      [
        'Northeast Nebraska Economic Development District',
        '',
        '402-379-1150',
        '',
        'https://www.nenedd.org',
        'Antelope|Boone|Burt|Cedar|Colfax|Cuming|Dodge|Dixon|Knox|Madison|Nance|Pierce|Platte|Stanton|Thurston|Wayne',
      ],
      [
        'Omaha-Council Bluffs Metropolitan Area Planning Agency',
        '',
        '402-444-6866',
        '',
        'https://www.mapacog.org',
        'Douglas|Sarpy|Washington',
      ],
      [
        'Panhandle Area Development District',
        '',
        '308-436-6584',
        '',
        'https://www.nepadd.com',
        'Banner|Box Butte|Cheyenne|Dawes|Deuel|Garden|Kimball|Morrill|Scotts Bluff|Sheridan|Sioux',
      ],
      [
        'Siouxland Interstate Metropolitan Planning Council',
        '',
        '712-279-6286',
        '',
        'https://www.simpco.org',
        'Dakota',
      ],
      [
        'South Central Economic Development District',
        '',
        '308-455-4770',
        '',
        'https://www.scedd.us',
        'Adams|Buffalo|Clay|Hall|Franklin|Hamilton|Harlan|Howard|Kearney|Merrick|Nuckolls|Phelps|Webster',
      ],
      [
        'Southeast Nebraska Development District',
        '',
        '402-475-2560',
        '',
        'https://www.sendd.org',
        'Cass|Fillmore|Gage|Jefferson|Johnson|Nemaha|Otoe|Pawnee|Polk|Richardson|Saline|Saunders|Seward|Thayer|York',
      ],
      [
        'West Central Nebraska Development District',
        '',
        '308-284-6077',
        '',
        'https://www.west-central-nebraska.com',
        'Arthur|Chase|Dawson|Dundy|Frontier|Furnas|Gosper|Grant|Hayes|Hitchcock|Hooker|Keith|McPherson|Lincoln|Logan|Perkins|Red Willow|Thomas',
      ],
    ],
  );

  // ---------- Ohio: JobsOhio regional partners ----------
  const oh = (org, url, counties) => [org, '', '', '', url, counties];
  add(
    'OH',
    'region',
    'The regional partner of JobsOhio, the state’s development company. Bigger projects are their main job, but they know who helps small stores in your county.',
    'https://www.jobsohio.com/ohio-regional-network',
    [
      oh(
        'Regional Growth Partnership',
        'https://rgp.org/',
        'Allen|Crawford|Defiance|Fulton|Hancock|Hardin|Henry|Lucas|Ottawa|Paulding|Putnam|Sandusky|Seneca|Van Wert|Williams|Wood|Wyandot',
      ),
      oh(
        'Team NEO',
        'https://northeastohioregion.com/',
        'Ashland|Cuyahoga|Erie|Geauga|Huron|Lake|Lorain|Medina|Portage|Richland|Stark|Summit|Tuscarawas|Wayne',
      ),
      oh('Lake to River', 'https://www.laketoriverohio.org/', 'Ashtabula|Columbiana|Mahoning|Trumbull'),
      oh('REDI Cincinnati', 'https://redicincinnati.com/', 'Brown|Butler|Clermont|Hamilton|Warren'),
      oh(
        'Ohio Southeast',
        'https://ohiose.com/',
        'Adams|Athens|Belmont|Carroll|Coshocton|Gallia|Guernsey|Harrison|Highland|Hocking|Holmes|Jackson|Jefferson|Lawrence|Meigs|Monroe|Morgan|Muskingum|Noble|Perry|Pike|Ross|Scioto|Vinton|Washington',
      ),
      oh(
        'One Columbus',
        'https://columbusregion.com/',
        'Delaware|Fairfield|Franklin|Knox|Licking|Logan|Madison|Marion|Morrow|Pickaway|Union',
      ),
      oh(
        'Dayton Development Coalition',
        'https://www.daytonregion.com/',
        'Auglaize|Champaign|Clark|Clinton|Darke|Fayette|Greene|Mercer|Miami|Montgomery|Preble|Shelby',
      ),
    ],
  );

  // ---------- Michigan, Illinois, Kansas: one statewide door ----------
  add(
    'MI',
    'state',
    'The state’s front desk for business help. Ask for your Small Business Support Hub.',
    'https://michiganbusiness.org/services/small-business-support-hub/sbsh-finder',
    [
      [
        'Michigan Economic Development Corporation',
        'Service center',
        '888-522-0103',
        '',
        'https://michiganbusiness.org/services/small-business-support-hub/sbsh-finder',
        '',
      ],
    ],
  );
  add(
    'IL',
    'state',
    'Runs Advantage Illinois, which backs loans that a local bank makes to a small business.',
    'https://dceo.illinois.gov/smallbizassistance/advantageillinois.html',
    [
      [
        'Illinois Department of Commerce (DCEO)',
        'Advantage Illinois team',
        '',
        'CEO.SSBCI@illinois.gov',
        'https://dceo.illinois.gov/smallbizassistance/advantageillinois.html',
        '',
      ],
    ],
  );
  add(
    'KS',
    'state',
    'Connects you to your E-Community, a local board that lends to stores in your town or county.',
    'https://networkkansas.com/services/ecommunity-partnership/',
    [['NetWork Kansas', '', '877-521-8600', '', 'https://networkkansas.com/services/ecommunity-partnership/', '']],
  );

  // ---------- Lenders that take small stores (SBA's official microlender list) ----------
  const LEND = [
    ['WI', 'WWBIC', 'Michael Hetzel', '414-395-4562', 'info@wwbic.com', 'https://www.wwbic.com'],
    ['WI', 'CAP Services', 'Mandy Bowe', '715-343-7100', 'info@capmail.org', ''],
    ['WI', 'Northwest Wisconsin Regional Planning Commission', 'Jeff Dietrich', '715-635-2197', 'info@nwrpc.com', ''],
    ['WI', 'Advocap', 'Kathy Doyle', '920-922-7760', '', 'https://advocap.org'],
    ['WI', 'First American Capital Corp.', 'Gary Mejchar', '414-604-2044', 'info@firstamericancapitalcorp.org', ''],
    ['WI|MN', 'Entrepreneur Fund', '', '218-623-5747', 'info@entrepreneurfund.org', ''],
    ['MN', 'Southern Minnesota Initiative Foundation', 'Diane Lewis', '507-214-7044', 'conniel@smifoundation.org', ''],
    ['MN', 'Southwest Initiative Foundation', 'Diana Anderson', '320-583-2180', 'scottm@swifoundation.org', ''],
    ['MN', 'Northwest Minnesota Foundation', 'Diane Morey', '218-759-2057', 'info@nwmf.org', ''],
    ['MN', 'Neighborhood Development Center', 'Brian Singer', '651-291-2480', 'NDClending@ndc-mn.org', ''],
    ['MN', 'WomenVenture', 'Barb Diekmann', '612-224-9540', 'info@womenventure.org', ''],
    ['MI', 'Northern Initiatives', 'Amanda Blondeau', '906-228-5571', 'info@northerninitiatives.org', ''],
    ['MI', 'GROW', 'Bonnie Nawara', '616-458-3404', 'info@growbusiness.org', ''],
    [
      'MI',
      'Great Lakes Women’s Business Council',
      'Michelle Richards',
      '734-677-1400',
      'mrichards@greatlakeswbc.org',
      '',
    ],
    ['IA', 'Iowa Center for Economic Success', '', '515-283-0940', 'info@theiowacenter.org', ''],
    ['IA', 'Iowa Foundation for Microenterprise and Community Vitality', 'Craig Downs', '515-212-0182', '', ''],
    ['IN', 'Bankable', 'Adam Hoeksema', '765-622-0100', 'loans@bankable.org', ''],
    [
      'IN',
      'Neighborhood Self Employment Initiative',
      'Carrie Henderson',
      '317-464-2258',
      'information@businessownership.org',
      '',
    ],
    [
      'OH|IN',
      'Economic and Community Development Institute (ECDI)',
      'Inna Kinney',
      '614-559-0115',
      'info@ecdi.org',
      '',
    ],
    ['MO|IL|KS', 'Justine Petersen', 'Robert Boyle', '314-533-2411', 'sflanigan@justinepetersen.org', ''],
    ['KS|MO', 'AltCap', 'John Teasdale', '833-549-2890', 'info@altcap.org', ''],
    ['KS', 'South Central Kansas Economic Development District', 'Bill Bolin', '316-262-7035', '', ''],
    ['NE', 'Nebraska Enterprise Fund', 'James Reiff', '402-685-5500', '', ''],
    ['NE', 'Center for Rural Affairs', 'Kim Preston', '402-687-2100', 'kimp@cfra.org', ''],
    ['SD', 'GROW South Dakota', 'Lori Finnesand', '605-698-7654', 'lori@growsd.org', ''],
    ['ND|MN', 'Lake Agassiz Regional Development Corporation', 'Deb Nelson', '701-235-1197', 'deb@lakeagassiz.com', ''],
  ];
  LEND.forEach(([sts, org, who, phone, email, url]) =>
    sts.split('|').forEach(st =>
      PEOPLE.push({
        st,
        level: 'lender',
        org,
        who,
        phone,
        email,
        url,
        what: 'A nonprofit lender that makes small loans (up to $50,000 through the SBA) and coaches you for free.',
        src: 'https://www.sba.gov/loans/microloans/list-of-microlenders/',
      }),
    ),
  );

  const STATES = {
    WI: 'Wisconsin',
    MN: 'Minnesota',
    IA: 'Iowa',
    IL: 'Illinois',
    IN: 'Indiana',
    MI: 'Michigan',
    OH: 'Ohio',
    MO: 'Missouri',
    KS: 'Kansas',
    NE: 'Nebraska',
    SD: 'South Dakota',
    ND: 'North Dakota',
  };

  // Official "find yours" pages. The SBDC row is the best second call in every state: free, and paid to help you apply.
  const SBDC = {
    WI: 'https://wisconsinsbdc.org/centers/',
    MN: 'https://mn.gov/deed/business/help/sbdc/find-sbdcs/index.jsp',
    IA: 'https://iowasbdc.org/',
    IL: 'https://dceo.illinois.gov/smallbizassistance/beginhere/sbdc.html',
    IN: 'https://www.in.gov/isbdc/',
    OH: 'https://clients.ohiosbdc.ohio.gov/center.aspx',
    MO: 'https://sbdc.missouri.edu/locations',
    KS: 'https://www.kansassbdc.net/',
    ND: 'https://ndsbdc.org',
  };
  const FINDERS = {
    MN: [
      [
        'Minnesota Initiative Foundations',
        'Six regional foundations that lend to small businesses.',
        'https://greaterminnesota.net/',
      ],
      [
        'State list of local loan funds',
        'City and county funds, listed by the state.',
        'https://mn.gov/deed/business/financing-business/guidance/regional-funding-sources.jsp',
      ],
    ],
    MO: [['Missouri Main Street Connection', 'Downtown groups by town.', 'https://www.momainstreet.org/']],
    SD: [
      [
        'South Dakota partner list',
        'Planning districts and local funds.',
        'https://sdgoed.com/partner-resources/resources/',
      ],
    ],
    IL: [
      [
        'Illinois open grants',
        'The state’s own list. Most are for towns and nonprofits.',
        'https://dceo.illinois.gov/aboutdceo/grantopportunities/grants.html',
      ],
    ],
  };
  const NATION = [
    [
      'SBA local help',
      'Your nearest SBA office, SCORE mentors and women’s business centers.',
      'https://www.sba.gov/local-assistance/find',
    ],
    [
      'Community lenders (CDFIs)',
      'Lenders whose mission is to say yes where banks can’t. Search by state.',
      'https://www.minneapolisfed.org/about-us/community-development-and-engagement/find-a-cdfi',
    ],
    [
      'Grants.gov',
      'The one real list of federal grants. Few are for stores, and searching it is free.',
      'https://www.grants.gov/',
    ],
  ];

  const PURPOSES = [
    ['any', 'Anything'],
    ['front', 'Storefront or sign'],
    ['building', 'Fix or buy a building'],
    ['equipment', 'Equipment or software'],
    ['stock', 'Stock to sell'],
    ['hire', 'Hire someone'],
    ['energy', 'Lights, heat, power bills'],
    ['advice', 'Free advice'],
  ];
  // Which of the programs in opps-data.js pay for which purpose.
  const FOR = {
    'antigo-search': ['front', 'building', 'equipment'],
    'antigo-facade': ['front', 'building'],
    'langlade-rlf': ['building', 'equipment', 'stock', 'hire'],
    'wi-focus-energy': ['energy'],
    'wi-wwbic': ['equipment', 'stock', 'building'],
    'wi-sbdg': ['front', 'equipment'],
    'wi-cdi': ['building'],
    'wi-sbdc': ['advice'],
    'wi-connect': ['front', 'building', 'advice'],
    'us-htc': ['building'],
    'us-wotc': ['hire'],
    'us-sba-micro': ['equipment', 'stock'],
    'us-sbdc': ['advice'],
    'us-amex': ['front', 'equipment'],
    'mi-match-main': ['front', 'building', 'equipment', 'stock'],
    'ia-open4': ['front', 'building', 'equipment'],
    'ia-energy-audit': ['energy'],
    'ia-catalyst': ['building'],
    'il-advantage': ['equipment', 'stock', 'building'],
    'in-legend': ['equipment', 'stock', 'building'],
    'oh-micro': ['equipment', 'stock', 'building'],
    'mo-bucks': ['equipment', 'stock', 'building'],
    'ks-ecommunity': ['equipment', 'stock', 'building'],
    'ks-heal': ['building'],
    'ks-signs': ['front'],
    'sd-micro': ['equipment', 'stock'],
    'nd-flexpace': ['equipment', 'building'],
    'mn-elp': ['equipment', 'stock'],
  };

  // The first call, word for word. {town} and {need} are filled in by the screen.
  const SCRIPT = {
    open: 'Hi, I own a small store in {town}. I’m looking for help paying for {need}. Are you the right person, or who is?',
    asks: [
      'What grants or loans are open to a store like mine right now?',
      'Is there money left in it this year, and when is the deadline?',
      'Do I have to spend my own money first and get paid back?',
      'What would make you turn an application down?',
      'Can I send you a draft before I hand it in?',
      'Who else should I call?',
    ],
  };
  const NEED = {
    any: 'a project at my store',
    front: 'my storefront or sign',
    building: 'work on my building',
    equipment: 'new equipment',
    stock: 'more stock',
    hire: 'hiring someone',
    energy: 'better lights and heating',
    advice: 'a plan for my store',
  };

  // The seven steps. `link` is where the step happens; `lesson` teaches it.
  const PATH = [
    {
      id: 'what',
      t: 'Say what the money is for',
      why: 'People who give out money fund a project, never "the store". One clear project opens more doors than a wish list.',
      how: [
        'Pick one project.',
        'Write what it costs. A rough number is fine for now.',
        'Don’t buy or start anything yet.',
      ],
      link: ['Start your application', '#/moneyapp'],
    },
    {
      id: 'kind',
      t: 'Know which kind of money fits',
      why: 'A grant never has to be paid back, but it’s slow and usually pays you after you spend. A loan is faster and costs more.',
      how: [
        'Read the 30-second lesson.',
        'Can you wait two months? Look at grants first.',
        'Need it this month? Look at loans.',
      ],
      link: ['Compare the loans', '#/loanready'],
      lesson: 'grantreal',
    },
    {
      id: 'call',
      t: 'Call the closest person first',
      why: 'The nearest office has the smallest pile of applications, and knows about money that never makes it online.',
      how: ['Open Money near you.', 'Call the first name on the list.', 'Write down what they said.'],
      link: ['Money near you', '#/findmoney'],
      lesson: 'whomoney',
    },
    {
      id: 'papers',
      t: 'Gather the papers once',
      why: 'Nearly every program asks for the same pile. A missing paper is the easiest reason to say no.',
      how: [
        'Open the paperwork kit at the bottom of Opportunities.',
        'Tick what you already have.',
        'Ask for the rest today. Tax papers and bids take the longest.',
      ],
      link: ['Paperwork kit', '#/opps'],
    },
    {
      id: 'write',
      t: 'Write the application',
      why: 'The reader may have a stack of these. Plain words and real numbers are what they can score.',
      how: [
        'Answer one question at a time.',
        'Your business plan answers are already filled in.',
        'Fix what the checker points out.',
      ],
      link: ['Write it here', '#/moneyapp'],
      lesson: 'grantapp',
    },
    {
      id: 'send',
      t: 'Send it, then follow up',
      why: 'Applications get lost and questions sit in inboxes. One polite call keeps yours moving.',
      how: ['Send it a week early.', 'Ask them to say they got it.', 'Set a reminder for two weeks out.'],
      link: ['Set a reminder', '#/opps'],
    },
    {
      id: 'after',
      t: 'After a yes: get it in writing, keep every receipt',
      why: 'Most grants pay you back from receipts. No receipt, no money.',
      how: [
        'Wait for the written approval before you spend.',
        'Pay from the store’s account, never cash.',
        'Save every receipt the day you get it.',
        'Ask your accountant about the tax.',
      ],
      link: ['Save receipts', '#/expenses'],
    },
  ];

  // The application. `lr` answers live in the business plan (one home per answer, shared with Get loan-ready).
  const FIELDS = [
    {
      id: 'title',
      t: 'Name the project',
      q: 'Six words or so. Say the thing you’ll do.',
      eg: 'New front windows and door for a Main Street shop',
      short: true,
    },
    {
      id: 'problem',
      t: 'Why does this matter?',
      q: 'What’s wrong now, or what are you missing out on? Put one number in it.',
      eg: 'The front windows leak. We lose about $90 a month in heat, and two displays were ruined last winter.',
    },
    {
      id: 'plan',
      t: 'What will you do?',
      q: 'The steps, in order, and who does each one.',
      eg: 'A local glass company takes out the old windows in May, puts in new ones in two days, and we repaint the frames ourselves.',
    },
    {
      id: 'community',
      t: 'Who else wins?',
      q: 'Your town is spending its own money. Say what it gets: people downtown, jobs, a building that lasts.',
      eg: 'We bring about 60 people a day to a block with three empty shops. Our story hour serves 25 families a month.',
    },
    {
      id: 'proof',
      t: 'How will you know it worked?',
      q: 'One thing you’ll count before and after.',
      eg: 'Our winter heating bill, and how many people walk in on Saturdays.',
    },
    { id: 'biz', lr: 'biz', t: 'About the business', q: 'What you sell, where, since when, who owns it.' },
    { id: 'team', lr: 'team', t: 'Who runs it', q: 'Who’s in charge of this project and what they’ve done before.' },
  ];

  window.SSFindMoney = { CHECKED, PEOPLE, STATES, SBDC, FINDERS, NATION, PURPOSES, FOR, SCRIPT, NEED, PATH, FIELDS };
})();
