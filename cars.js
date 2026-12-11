// =====================================================================
//  SUPERSPOT — Catalogue automobile du CarDex
//  Données seules (aucune logique d'interface). Pour ajouter un modèle :
//  une ligne car(id, marque, modèle, alias, catégorie, rareté, années).
//  - id : stable, ne jamais le changer une fois publié (il sert de clé dans les sauvegardes).
//  - alias : écritures que Gemini peut renvoyer, sans espaces ni accents
//    (« 911 GT3 RS », « GT3RS » → « gt3rs »). Le plus long alias reconnu l'emporte,
//    ce qui sépare 458 Italia / 458 Speciale sans attribuer une version rare par défaut.
//  - rareté ludique (≠ prix) : C commune, U peu commune, R rare, E épique, L légendaire, M mythique.
//  - années : période de production connue ; laisser '' si incertaine (jamais inventée).
//  Les fiches techniques (puissance, couple…) restent vides tant qu'elles ne sont pas vérifiées.
// =====================================================================
(function (root) {
  const BRANDS = {
    // clé normalisée : [nom affiché, pays (ISO), alias de marque]
    ferrari: ['Ferrari', 'it', []],
    lamborghini: ['Lamborghini', 'it', ['lambo']],
    porsche: ['Porsche', 'de', []],
    mclaren: ['McLaren', 'gb', []],
    bugatti: ['Bugatti', 'fr', []],
    koenigsegg: ['Koenigsegg', 'se', []],
    pagani: ['Pagani', 'it', []],
    astonmartin: ['Aston Martin', 'gb', ['aston']],
    bentley: ['Bentley', 'gb', []],
    rollsroyce: ['Rolls-Royce', 'gb', ['rolls']],
    mercedes: ['Mercedes', 'de', ['mercedesbenz', 'mercedesamg', 'amg', 'mercedesmaybach', 'maybach']],
    bmw: ['BMW', 'de', ['bmwm']],
    audi: ['Audi', 'de', ['audisport']],
    nissan: ['Nissan', 'jp', ['nismo']],
    toyota: ['Toyota', 'jp', ['toyotagazooracing', 'gr']],
    lexus: ['Lexus', 'jp', []],
    honda: ['Honda', 'jp', []],
    acura: ['Acura', 'us', []],
    mazda: ['Mazda', 'jp', []],
    subaru: ['Subaru', 'jp', []],
    mitsubishi: ['Mitsubishi', 'jp', []],
    dodge: ['Dodge', 'us', ['srt']],
    chevrolet: ['Chevrolet', 'us', ['chevy']],
    ford: ['Ford', 'us', ['fordperformance', 'shelby']],
    lotus: ['Lotus', 'gb', []],
    maserati: ['Maserati', 'it', []],
    alfaromeo: ['Alfa Romeo', 'it', ['alfa']],
    alpine: ['Alpine', 'fr', []],
    rimac: ['Rimac', 'hr', []],
    gma: ['Gordon Murray', 'gb', ['gordonmurray', 'gordonmurrayautomotive']],
    detomaso: ['De Tomaso', 'it', []],
    lancia: ['Lancia', 'it', []],
    tvr: ['TVR', 'gb', []],
    jaguar: ['Jaguar', 'gb', []],
    renault: ['Renault', 'fr', ['renaultsport']],
    peugeot: ['Peugeot', 'fr', ['peugeotsport']],
    volkswagen: ['Volkswagen', 'de', ['vw']],
    tesla: ['Tesla', 'us', []],
    landrover: ['Land Rover', 'gb', ['rangerover']],
  };

  const CATEGORIES = {
    hyper: 'Hypercar', super: 'Supercar', sport: 'Sportive', gt: 'Grand tourisme', luxe: 'Luxe',
    young: 'Youngtimer', classic: 'Collection', jdm: 'JDM', muscle: 'Muscle car', track: 'Track toy',
    homolog: 'Homologation', ev: 'Électrique sportive', suv: 'SUV de prestige',
  };

  const CARS = [];
  const car = (id, brand, model, alias, cat, rarity, years) => CARS.push({ id, brand, model, alias, cat, rarity, years: years || '' });

  // ---------- Ferrari ----------
  car('ferrari-250-gto', 'ferrari', '250 GTO', ['250gto'], 'classic', 'M', '1962-1964');
  car('ferrari-testarossa', 'ferrari', 'Testarossa', ['testarossa', '512tr', 'f512m'], 'young', 'E', '1984-1996');
  car('ferrari-f40', 'ferrari', 'F40', ['f40'], 'super', 'L', '1987-1992');
  car('ferrari-f50', 'ferrari', 'F50', ['f50'], 'hyper', 'L', '1995-1997');
  car('ferrari-enzo', 'ferrari', 'Enzo', ['enzo', 'enzoferrari'], 'hyper', 'L', '2002-2004');
  car('ferrari-laferrari', 'ferrari', 'LaFerrari', ['laferrari'], 'hyper', 'L', '2013-2018');
  car('ferrari-laferrari-aperta', 'ferrari', 'LaFerrari Aperta', ['laferrariaperta'], 'hyper', 'M', '2016-2018');
  car('ferrari-sf90', 'ferrari', 'SF90 Stradale', ['sf90', 'sf90stradale', 'sf90spider'], 'hyper', 'E', '2019-');
  car('ferrari-f12', 'ferrari', 'F12berlinetta', ['f12', 'f12berlinetta', 'f12tdf'], 'super', 'E', '2012-2017');
  car('ferrari-812', 'ferrari', '812 Superfast', ['812', '812superfast', '812gts', '812competizione'], 'super', 'E', '2017-2024');
  car('ferrari-458-italia', 'ferrari', '458 Italia', ['458', '458italia'], 'super', 'R', '2009-2015');
  car('ferrari-458-spider', 'ferrari', '458 Spider', ['458spider'], 'super', 'R', '2011-2015');
  car('ferrari-458-speciale', 'ferrari', '458 Speciale', ['458speciale'], 'track', 'E', '2013-2015');
  car('ferrari-458-speciale-aperta', 'ferrari', '458 Speciale Aperta', ['458specialeaperta', '458aperta'], 'track', 'L', '2014-2015');
  car('ferrari-488', 'ferrari', '488 GTB', ['488', '488gtb', '488spider'], 'super', 'R', '2015-2019');
  car('ferrari-488-pista', 'ferrari', '488 Pista', ['488pista'], 'track', 'E', '2018-2020');
  car('ferrari-f8', 'ferrari', 'F8 Tributo', ['f8', 'f8tributo', 'f8spider'], 'super', 'R', '2019-2023');
  car('ferrari-296', 'ferrari', '296 GTB', ['296', '296gtb', '296gts'], 'super', 'R', '2022-');
  car('ferrari-roma', 'ferrari', 'Roma', ['roma', 'romaspider'], 'gt', 'R', '2020-');
  car('ferrari-portofino', 'ferrari', 'Portofino', ['portofino', 'portofinom'], 'gt', 'U', '2018-2023');
  car('ferrari-california', 'ferrari', 'California', ['california', 'californiat'], 'gt', 'U', '2008-2017');
  car('ferrari-purosangue', 'ferrari', 'Purosangue', ['purosangue'], 'suv', 'E', '2023-');
  car('ferrari-daytona-sp3', 'ferrari', 'Daytona SP3', ['daytonasp3', 'sp3'], 'hyper', 'M', '2022-');

  // ---------- Lamborghini ----------
  car('lamborghini-countach', 'lamborghini', 'Countach', ['countach', 'lp400', 'lp5000'], 'young', 'L', '1974-1990');
  car('lamborghini-diablo', 'lamborghini', 'Diablo', ['diablo'], 'young', 'E', '1990-2001');
  car('lamborghini-murcielago', 'lamborghini', 'Murciélago', ['murcielago'], 'super', 'E', '2001-2010');
  car('lamborghini-gallardo', 'lamborghini', 'Gallardo', ['gallardo'], 'super', 'R', '2003-2013');
  car('lamborghini-aventador', 'lamborghini', 'Aventador', ['aventador'], 'super', 'E', '2011-2022');
  car('lamborghini-aventador-svj', 'lamborghini', 'Aventador SVJ', ['aventadorsvj', 'svj'], 'super', 'L', '2018-2022');
  car('lamborghini-huracan', 'lamborghini', 'Huracán', ['huracan'], 'super', 'R', '2014-2024');
  car('lamborghini-huracan-sto', 'lamborghini', 'Huracán STO', ['huracansto', 'sto'], 'track', 'E', '2021-2024');
  car('lamborghini-urus', 'lamborghini', 'Urus', ['urus'], 'suv', 'U', '2018-');
  car('lamborghini-revuelto', 'lamborghini', 'Revuelto', ['revuelto'], 'hyper', 'E', '2023-');
  car('lamborghini-veneno', 'lamborghini', 'Veneno', ['veneno'], 'hyper', 'M', '2013-2014');

  // ---------- Porsche ----------
  car('porsche-911', 'porsche', '911 Carrera', ['911', 'carrera', '911carrera'], 'sport', 'U', '');
  car('porsche-911-classic', 'porsche', '911 classique (air)', ['964', '993', '911964', '911993', '911g', '911sc', '911classique'], 'classic', 'R', '1964-1998');
  car('porsche-911-turbo', 'porsche', '911 Turbo', ['911turbo', 'turbos', '911turbos'], 'sport', 'R', '');
  car('porsche-911-gt3', 'porsche', '911 GT3', ['gt3', '911gt3', 'gt3touring'], 'track', 'R', '');
  car('porsche-911-gt3-rs', 'porsche', '911 GT3 RS', ['gt3rs', '911gt3rs'], 'track', 'E', '');
  car('porsche-911-gt2-rs', 'porsche', '911 GT2 RS', ['gt2rs', '911gt2rs'], 'track', 'L', '');
  car('porsche-carrera-gt', 'porsche', 'Carrera GT', ['carreragt'], 'hyper', 'L', '2004-2007');
  car('porsche-918', 'porsche', '918 Spyder', ['918', '918spyder'], 'hyper', 'L', '2013-2015');
  car('porsche-959', 'porsche', '959', ['959'], 'homolog', 'L', '1986-1993');
  car('porsche-cayman', 'porsche', '718 Cayman', ['cayman', '718cayman', 'caymangt4', 'gt4'], 'sport', 'U', '');
  car('porsche-boxster', 'porsche', '718 Boxster', ['boxster', '718boxster', 'boxsterspyder'], 'sport', 'C', '');
  car('porsche-taycan', 'porsche', 'Taycan', ['taycan'], 'ev', 'U', '2019-');
  car('porsche-panamera', 'porsche', 'Panamera', ['panamera'], 'gt', 'C', '2009-');
  car('porsche-cayenne', 'porsche', 'Cayenne', ['cayenne'], 'suv', 'C', '2002-');

  // ---------- McLaren ----------
  car('mclaren-f1', 'mclaren', 'F1', ['f1', 'mclarenf1'], 'hyper', 'M', '1992-1998');
  car('mclaren-p1', 'mclaren', 'P1', ['p1'], 'hyper', 'L', '2013-2015');
  car('mclaren-senna', 'mclaren', 'Senna', ['senna'], 'hyper', 'L', '2018-2019');
  car('mclaren-speedtail', 'mclaren', 'Speedtail', ['speedtail'], 'hyper', 'M', '2020-');
  car('mclaren-mp4-12c', 'mclaren', 'MP4-12C', ['mp412c', '12c'], 'super', 'R', '2011-2014');
  car('mclaren-650s', 'mclaren', '650S', ['650s'], 'super', 'R', '2014-2017');
  car('mclaren-570s', 'mclaren', '570S', ['570s', '570gt', '540c'], 'super', 'R', '2015-2021');
  car('mclaren-720s', 'mclaren', '720S', ['720s', '765lt'], 'super', 'E', '2017-2023');
  car('mclaren-750s', 'mclaren', '750S', ['750s'], 'super', 'E', '2023-');
  car('mclaren-artura', 'mclaren', 'Artura', ['artura'], 'super', 'R', '2022-');
  car('mclaren-gt', 'mclaren', 'GT', ['mclarengt', 'gt'], 'gt', 'R', '2019-');

  // ---------- Bugatti ----------
  car('bugatti-eb110', 'bugatti', 'EB110', ['eb110'], 'hyper', 'M', '1991-1995');
  car('bugatti-veyron', 'bugatti', 'Veyron', ['veyron'], 'hyper', 'L', '2005-2015');
  car('bugatti-chiron', 'bugatti', 'Chiron', ['chiron'], 'hyper', 'L', '2016-2024');
  car('bugatti-divo', 'bugatti', 'Divo', ['divo'], 'hyper', 'M', '2019-2021');
  car('bugatti-voiture-noire', 'bugatti', 'La Voiture Noire', ['lavoiturenoire', 'voiturenoire'], 'hyper', 'M', '2019');
  car('bugatti-tourbillon', 'bugatti', 'Tourbillon', ['tourbillon'], 'hyper', 'M', '');

  // ---------- Koenigsegg / Pagani / Rimac / GMA ----------
  car('koenigsegg-agera', 'koenigsegg', 'Agera', ['agera', 'ageras', 'agerar', 'ageraone1', 'one1'], 'hyper', 'M', '2011-2018');
  car('koenigsegg-regera', 'koenigsegg', 'Regera', ['regera'], 'hyper', 'M', '2016-2022');
  car('koenigsegg-jesko', 'koenigsegg', 'Jesko', ['jesko'], 'hyper', 'M', '2021-');
  car('koenigsegg-ccx', 'koenigsegg', 'CCX', ['ccx', 'ccxr', 'ccr'], 'hyper', 'M', '2006-2010');
  car('koenigsegg-gemera', 'koenigsegg', 'Gemera', ['gemera'], 'hyper', 'M', '');
  car('pagani-zonda', 'pagani', 'Zonda', ['zonda'], 'hyper', 'M', '1999-2019');
  car('pagani-huayra', 'pagani', 'Huayra', ['huayra'], 'hyper', 'M', '2012-2022');
  car('pagani-utopia', 'pagani', 'Utopia', ['utopia'], 'hyper', 'M', '2023-');
  car('rimac-nevera', 'rimac', 'Nevera', ['nevera', 'ctwo', 'concepttwo'], 'ev', 'M', '2021-');
  car('gma-t50', 'gma', 'T.50', ['t50'], 'hyper', 'M', '2022-');

  // ---------- Aston Martin / Bentley / Rolls-Royce / Jaguar / Lotus / TVR ----------
  car('aston-db5', 'astonmartin', 'DB5', ['db5'], 'classic', 'L', '1963-1965');
  car('aston-db9', 'astonmartin', 'DB9', ['db9'], 'gt', 'U', '2004-2016');
  car('aston-db11', 'astonmartin', 'DB11', ['db11'], 'gt', 'R', '2016-2023');
  car('aston-db12', 'astonmartin', 'DB12', ['db12'], 'gt', 'R', '2023-');
  car('aston-dbs', 'astonmartin', 'DBS', ['dbs', 'dbssuperleggera'], 'gt', 'R', '');
  car('aston-vantage', 'astonmartin', 'Vantage', ['vantage', 'v8vantage', 'v12vantage'], 'sport', 'U', '');
  car('aston-valkyrie', 'astonmartin', 'Valkyrie', ['valkyrie'], 'hyper', 'M', '2021-');
  car('aston-one77', 'astonmartin', 'One-77', ['one77'], 'hyper', 'M', '2009-2012');
  car('aston-dbx', 'astonmartin', 'DBX', ['dbx', 'dbx707'], 'suv', 'U', '2020-');
  car('bentley-continental-gt', 'bentley', 'Continental GT', ['continental', 'continentalgt', 'continentalgtc'], 'gt', 'U', '2003-');
  car('bentley-bentayga', 'bentley', 'Bentayga', ['bentayga'], 'suv', 'U', '2015-');
  car('bentley-flying-spur', 'bentley', 'Flying Spur', ['flyingspur'], 'luxe', 'U', '2005-');
  car('bentley-mulsanne', 'bentley', 'Mulsanne', ['mulsanne'], 'luxe', 'R', '2010-2020');
  car('rolls-phantom', 'rollsroyce', 'Phantom', ['phantom'], 'luxe', 'R', '2003-');
  car('rolls-ghost', 'rollsroyce', 'Ghost', ['ghost'], 'luxe', 'U', '2009-');
  car('rolls-wraith', 'rollsroyce', 'Wraith', ['wraith'], 'luxe', 'R', '2013-2023');
  car('rolls-dawn', 'rollsroyce', 'Dawn', ['dawn'], 'luxe', 'R', '2015-2023');
  car('rolls-cullinan', 'rollsroyce', 'Cullinan', ['cullinan'], 'suv', 'R', '2018-');
  car('rolls-spectre', 'rollsroyce', 'Spectre', ['spectre'], 'ev', 'E', '2023-');
  car('jaguar-etype', 'jaguar', 'Type E', ['etype', 'typee', 'xke'], 'classic', 'E', '1961-1975');
  car('jaguar-ftype', 'jaguar', 'F-Type', ['ftype'], 'sport', 'U', '2013-2024');
  car('jaguar-xj220', 'jaguar', 'XJ220', ['xj220'], 'hyper', 'M', '1992-1994');
  car('lotus-elise', 'lotus', 'Elise', ['elise'], 'track', 'U', '1996-2021');
  car('lotus-exige', 'lotus', 'Exige', ['exige'], 'track', 'R', '2000-2021');
  car('lotus-evora', 'lotus', 'Evora', ['evora'], 'sport', 'R', '2009-2021');
  car('lotus-emira', 'lotus', 'Emira', ['emira'], 'sport', 'R', '2022-');
  car('lotus-evija', 'lotus', 'Evija', ['evija'], 'ev', 'M', '');
  car('tvr-griffith', 'tvr', 'Griffith', ['griffith'], 'young', 'E', '1991-2002');
  car('tvr-cerbera', 'tvr', 'Cerbera', ['cerbera'], 'young', 'E', '1996-2003');

  // ---------- Mercedes / BMW / Audi / Volkswagen ----------
  car('mercedes-300sl', 'mercedes', '300 SL Gullwing', ['300sl', 'gullwing'], 'classic', 'L', '1954-1963');
  car('mercedes-slr', 'mercedes', 'SLR McLaren', ['slr', 'slrmclaren'], 'super', 'L', '2003-2010');
  car('mercedes-sls', 'mercedes', 'SLS AMG', ['sls', 'slsamg'], 'super', 'E', '2010-2014');
  car('mercedes-amg-gt', 'mercedes', 'AMG GT', ['amggt', 'gts', 'gtr', 'amggtr', 'amggts'], 'sport', 'R', '2014-');
  car('mercedes-amg-gt-black', 'mercedes', 'AMG GT Black Series', ['gtblackseries', 'amggtblackseries', 'blackseries'], 'track', 'L', '2020-2021');
  car('mercedes-amg-one', 'mercedes', 'AMG ONE', ['amgone', 'projectone'], 'hyper', 'M', '2022-');
  car('mercedes-g63', 'mercedes', 'Classe G AMG', ['g63', 'g63amg', 'gclass', 'classeg', 'gwagon', 'g500'], 'suv', 'C', '');
  car('mercedes-c63', 'mercedes', 'C 63 AMG', ['c63', 'c63amg', 'c63s'], 'sport', 'U', '');
  car('mercedes-e63', 'mercedes', 'E 63 AMG', ['e63', 'e63amg', 'e63s'], 'sport', 'U', '');
  car('mercedes-sl', 'mercedes', 'SL', ['sl', 'sl63', 'sl55', 'sl500'], 'gt', 'C', '');
  car('mercedes-maybach-s', 'mercedes', 'Maybach Classe S', ['maybachs', 'maybachclasses', 's680', 's580', 'smaybach'], 'luxe', 'U', '');
  car('bmw-m3', 'bmw', 'M3', ['m3'], 'sport', 'U', '');
  car('bmw-m3-e30', 'bmw', 'M3 E30', ['m3e30', 'e30m3'], 'homolog', 'E', '1986-1991');
  car('bmw-m4', 'bmw', 'M4', ['m4', 'm4competition'], 'sport', 'U', '2014-');
  car('bmw-m4-csl', 'bmw', 'M4 CSL', ['m4csl', 'm4gts'], 'track', 'E', '');
  car('bmw-m5', 'bmw', 'M5', ['m5'], 'sport', 'U', '');
  car('bmw-m2', 'bmw', 'M2', ['m2', 'm2competition', 'm2cs'], 'sport', 'U', '2016-');
  car('bmw-m8', 'bmw', 'M8', ['m8'], 'gt', 'R', '2019-');
  car('bmw-i8', 'bmw', 'i8', ['i8'], 'sport', 'R', '2014-2020');
  car('bmw-m1', 'bmw', 'M1', ['m1', 'e26'], 'classic', 'L', '1978-1981');
  car('bmw-z8', 'bmw', 'Z8', ['z8'], 'young', 'E', '2000-2003');
  car('audi-r8', 'audi', 'R8', ['r8', 'r8v10', 'r8v8', 'r8spyder'], 'super', 'R', '2006-2024');
  car('audi-rs3', 'audi', 'RS 3', ['rs3'], 'sport', 'C', '');
  car('audi-rs4', 'audi', 'RS 4', ['rs4'], 'sport', 'U', '');
  car('audi-rs5', 'audi', 'RS 5', ['rs5'], 'sport', 'U', '');
  car('audi-rs6', 'audi', 'RS 6', ['rs6', 'rs6avant'], 'sport', 'U', '');
  car('audi-rs7', 'audi', 'RS 7', ['rs7'], 'sport', 'U', '');
  car('audi-rsq8', 'audi', 'RS Q8', ['rsq8'], 'suv', 'U', '2019-');
  car('audi-etron-gt', 'audi', 'e-tron GT', ['etrongt', 'rsetrongt'], 'ev', 'U', '2021-');
  car('audi-quattro', 'audi', 'Quattro (Ur-quattro)', ['urquattro', 'sportquattro'], 'homolog', 'E', '1980-1991');
  car('vw-golf-gti', 'volkswagen', 'Golf GTI', ['golfgti', 'gti'], 'sport', 'C', '');
  car('vw-golf-r', 'volkswagen', 'Golf R', ['golfr'], 'sport', 'C', '');

  // ---------- Japon ----------
  car('nissan-gtr-r35', 'nissan', 'GT-R (R35)', ['gtr', 'r35', 'gtrr35', 'gtrnismo'], 'jdm', 'R', '2007-');
  car('nissan-skyline-gtr', 'nissan', 'Skyline GT-R (R32-R34)', ['skyline', 'skylinegtr', 'r34', 'r33', 'r32'], 'jdm', 'E', '1989-2002');
  car('nissan-370z', 'nissan', '350Z / 370Z', ['350z', '370z', 'fairladyz'], 'jdm', 'C', '2002-2020');
  car('nissan-z', 'nissan', 'Z (RZ34)', ['rz34', 'nissanz'], 'jdm', 'U', '2022-');
  car('toyota-supra-mk4', 'toyota', 'Supra (A80)', ['supramk4', 'a80', 'supraa80'], 'jdm', 'E', '1993-2002');
  car('toyota-gr-supra', 'toyota', 'GR Supra (A90)', ['grsupra', 'supra', 'a90', 'a91'], 'jdm', 'U', '2019-');
  car('toyota-gr-yaris', 'toyota', 'GR Yaris', ['gryaris'], 'homolog', 'U', '2020-');
  car('toyota-gr86', 'toyota', 'GT86 / GR86', ['gt86', 'gr86', '86'], 'jdm', 'C', '2012-');
  car('toyota-2000gt', 'toyota', '2000GT', ['2000gt'], 'classic', 'M', '1967-1970');
  car('lexus-lfa', 'lexus', 'LFA', ['lfa'], 'super', 'L', '2010-2012');
  car('lexus-lc', 'lexus', 'LC 500', ['lc', 'lc500', 'lc500h'], 'gt', 'U', '2017-');
  car('lexus-rcf', 'lexus', 'RC F', ['rcf'], 'sport', 'U', '2014-');
  car('honda-nsx-na1', 'honda', 'NSX (NA1/NA2)', ['nsx', 'nsxna1', 'nsxna2'], 'jdm', 'E', '1990-2005');
  car('honda-nsx-nc1', 'honda', 'NSX (NC1)', ['nsx', 'nsxnc1', 'nc1'], 'super', 'R', '2016-2022');
  car('honda-civic-type-r', 'honda', 'Civic Type R', ['civictyper', 'typer'], 'jdm', 'C', '');
  car('honda-s2000', 'honda', 'S2000', ['s2000'], 'jdm', 'U', '1999-2009');
  car('acura-nsx', 'acura', 'NSX', ['nsx'], 'super', 'R', '');
  car('mazda-rx7', 'mazda', 'RX-7', ['rx7', 'fd3s', 'fd'], 'jdm', 'E', '1978-2002');
  car('mazda-mx5', 'mazda', 'MX-5', ['mx5', 'miata'], 'jdm', 'C', '1989-');
  car('subaru-impreza-sti', 'subaru', 'Impreza WRX STI', ['sti', 'wrxsti', 'imprezasti', 'imprezawrx', 'wrx'], 'homolog', 'U', '');
  car('mitsubishi-evo', 'mitsubishi', 'Lancer Evolution', ['evo', 'lancerevolution', 'lancerevo', 'evolution'], 'homolog', 'U', '1992-2016');

  // ---------- États-Unis ----------
  car('ford-gt-2005', 'ford', 'GT (2005)', ['gt', 'fordgt', 'fordgt2005', 'gt2005'], 'super', 'L', '2004-2006');
  car('ford-gt-2017', 'ford', 'GT (2017)', ['gt', 'fordgt', 'gt2017'], 'hyper', 'L', '2017-2022');
  car('ford-mustang', 'ford', 'Mustang', ['mustang', 'mustanggt'], 'muscle', 'C', '1964-');
  car('ford-mustang-shelby', 'ford', 'Mustang Shelby GT500/GT350', ['shelby', 'gt500', 'gt350', 'shelbygt500', 'shelbygt350'], 'muscle', 'R', '');
  car('chevrolet-corvette-c8', 'chevrolet', 'Corvette (C8)', ['corvettec8', 'c8', 'stingrayc8'], 'sport', 'U', '2020-');
  car('chevrolet-corvette', 'chevrolet', 'Corvette (C1-C7)', ['corvette', 'c7', 'c6', 'c5', 'c4', 'c3', 'c2', 'c1', 'stingray'], 'muscle', 'U', '1953-2019');
  car('chevrolet-camaro', 'chevrolet', 'Camaro', ['camaro', 'camarozl1', 'camaross'], 'muscle', 'C', '1966-2024');
  car('dodge-challenger', 'dodge', 'Challenger', ['challenger', 'hellcat', 'challengersrt'], 'muscle', 'U', '');
  car('dodge-charger', 'dodge', 'Charger', ['charger'], 'muscle', 'U', '');
  car('dodge-viper', 'dodge', 'Viper', ['viper', 'srtviper'], 'muscle', 'E', '1991-2017');
  car('tesla-roadster', 'tesla', 'Roadster (2008)', ['roadster'], 'ev', 'E', '2008-2012');
  car('tesla-model-s-plaid', 'tesla', 'Model S Plaid', ['models', 'modelsplaid', 'plaid'], 'ev', 'C', '');

  // ---------- Italie / France (autres) ----------
  car('maserati-mc20', 'maserati', 'MC20', ['mc20'], 'super', 'R', '2020-');
  car('maserati-granturismo', 'maserati', 'GranTurismo', ['granturismo', 'grancabrio'], 'gt', 'U', '2007-');
  car('maserati-mc12', 'maserati', 'MC12', ['mc12'], 'homolog', 'M', '2004-2005');
  car('alfa-4c', 'alfaromeo', '4C', ['4c'], 'sport', 'R', '2013-2020');
  car('alfa-giulia-qv', 'alfaromeo', 'Giulia Quadrifoglio', ['giuliaquadrifoglio', 'giuliaqv', 'quadrifoglio'], 'sport', 'U', '2016-');
  car('alfa-33-stradale', 'alfaromeo', '33 Stradale', ['33stradale'], 'classic', 'M', '');
  car('lancia-stratos', 'lancia', 'Stratos', ['stratos'], 'homolog', 'L', '1973-1978');
  car('lancia-delta-integrale', 'lancia', 'Delta HF Integrale', ['deltaintegrale', 'integrale', 'deltahf'], 'homolog', 'E', '1987-1994');
  car('detomaso-pantera', 'detomaso', 'Pantera', ['pantera'], 'classic', 'E', '1971-1992');
  car('detomaso-p72', 'detomaso', 'P72', ['p72'], 'hyper', 'M', '');
  car('alpine-a110', 'alpine', 'A110', ['a110'], 'sport', 'U', '2017-');
  car('alpine-a110-berlinette', 'alpine', 'A110 Berlinette (1962)', ['berlinette', 'a110berlinette', 'a1101600'], 'classic', 'E', '1962-1977');
  car('renault-megane-rs', 'renault', 'Mégane R.S.', ['meganers', 'meganerstrophy', 'meganer26r'], 'sport', 'C', '2004-2023');
  car('renault-clio-v6', 'renault', 'Clio V6', ['cliov6'], 'young', 'E', '2001-2005');
  car('renault-5-turbo', 'renault', 'R5 Turbo', ['r5turbo', '5turbo'], 'homolog', 'E', '1980-1986');
  car('peugeot-205-gti', 'peugeot', '205 GTI', ['205gti'], 'young', 'U', '1984-1994');
  car('peugeot-205-t16', 'peugeot', '205 Turbo 16', ['205t16', '205turbo16'], 'homolog', 'L', '1984-1985');

  // ---------- SUV de prestige courants ----------
  car('landrover-range-rover', 'landrover', 'Range Rover', ['rangerover', 'rangeroversport', 'svautobiography'], 'suv', 'C', '');

  // ---------- Titres Wikipédia (anglais) quand le nom français ne suffit pas à trouver la photo ----------
  const WIKI = {
    'porsche-911-classic': 'Porsche 964', 'mercedes-g63': 'Mercedes-Benz G-Class', 'mercedes-maybach-s': 'Mercedes-Maybach S-Class',
    'mercedes-300sl': 'Mercedes-Benz 300 SL', 'mercedes-c63': 'Mercedes-AMG C 63', 'mercedes-e63': 'Mercedes-AMG E 63', 'mercedes-sl': 'Mercedes-Benz SL-Class',
    'mercedes-amg-gt': 'Mercedes-AMG GT', 'mercedes-amg-gt-black': 'Mercedes-AMG GT Black Series', 'mercedes-amg-one': 'Mercedes-AMG One', 'mercedes-sls': 'Mercedes-Benz SLS AMG', 'mercedes-slr': 'Mercedes-Benz SLR McLaren',
    'jaguar-etype': 'Jaguar E-Type', 'alpine-a110-berlinette': 'Alpine A110 (1961)', 'alpine-a110': 'Alpine A110 (2017)',
    'chevrolet-corvette': 'Chevrolet Corvette', 'chevrolet-corvette-c8': 'Chevrolet Corvette (C8)', 'nissan-370z': 'Nissan 370Z', 'nissan-z': 'Nissan Z (RZ34)',
    'nissan-skyline-gtr': 'Nissan Skyline GT-R', 'nissan-gtr-r35': 'Nissan GT-R', 'toyota-supra-mk4': 'Toyota Supra (A80)', 'toyota-gr-supra': 'Toyota Supra (J29/DB)',
    'honda-nsx-na1': 'Honda NSX (first generation)', 'honda-nsx-nc1': 'Honda NSX (second generation)', 'acura-nsx': 'Honda NSX (second generation)',
    'ford-gt-2005': 'Ford GT (first generation)', 'ford-gt-2017': 'Ford GT (second generation)', 'ford-mustang-shelby': 'Shelby Mustang',
    'renault-megane-rs': 'Renault Mégane RS', 'renault-5-turbo': 'Renault 5 Turbo', 'audi-quattro': 'Audi Quattro', 'tesla-roadster': 'Tesla Roadster (first generation)',
    'tesla-model-s-plaid': 'Tesla Model S', 'toyota-gr86': 'Toyota 86', 'mitsubishi-evo': 'Mitsubishi Lancer Evolution', 'subaru-impreza-sti': 'Subaru Impreza WRX STI',
    'mclaren-gt': 'McLaren GT', 'mclaren-f1': 'McLaren F1', 'bmw-m3-e30': 'BMW M3 (E30)', 'bmw-m4-csl': 'BMW M4', 'porsche-911': 'Porsche 911',
    'landrover-range-rover': 'Range Rover', 'bugatti-voiture-noire': 'Bugatti La Voiture Noire', 'gma-t50': 'Gordon Murray Automotive T.50',
    'lamborghini-murcielago': 'Lamborghini Murciélago', 'lamborghini-huracan': 'Lamborghini Huracán', 'lamborghini-huracan-sto': 'Lamborghini Huracán', 'vw-golf-gti': 'Volkswagen Golf GTI', 'vw-golf-r': 'Volkswagen Golf R',
  };
  for (const c of CARS) if (WIKI[c.id]) c.wiki = WIKI[c.id];

  // ---------- Index de recherche ----------
  const key = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '');
  const brandIndex = {};
  for (const [k, [name, , aliases]] of Object.entries(BRANDS)) for (const a of [k, key(name), ...aliases]) brandIndex[a] = k;
  for (const c of CARS) {
    const b = BRANDS[c.brand];
    c.brandName = b[0];
    c.country = b[1];
    c.name = `${b[0]} ${c.model}`;
    c.keys = [...new Set([key(c.model), ...c.alias.map(key)])].filter(Boolean);
  }

  root.CARDEX = { BRANDS, CATEGORIES, CARS, key, brandIndex };
  if (typeof module !== 'undefined') module.exports = root.CARDEX;
})(typeof window !== 'undefined' ? window : globalThis);
