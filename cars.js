// =====================================================================
//  SUPERSPOT — Catalogue automobile du CarDex
//  Données seules (aucune logique d'interface). Pour ajouter un modèle :
//  une ligne car(id, marque, modèle, alias, catégorie, rareté, années).
//  - id : stable, ne jamais le changer une fois publié (il sert de clé dans les sauvegardes).
//  - alias : écritures que Gemini peut renvoyer, sans espaces ni accents
//    (« 911 GT3 RS », « GT3RS » → « gt3rs »). Le plus long alias reconnu l'emporte,
//    ce qui sépare 458 Italia / 458 Speciale sans attribuer une version rare par défaut.
//  - rareté ludique (≠ prix) : C commune (voitures du quotidien), K courante (sportives et premium répandues),
//    U peu commune, R rare, E épique, L légendaire, M mythique.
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
    bmw: ['BMW', 'de', ['bmwm', 'bmwmotorrad']],
    audi: ['Audi', 'de', ['audisport']],
    nissan: ['Nissan', 'jp', ['nismo']],
    toyota: ['Toyota', 'jp', ['toyotagazooracing', 'gr']],
    lexus: ['Lexus', 'jp', []],
    honda: ['Honda', 'jp', ['hondamotorcycles']],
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
    citroen: ['Citroën', 'fr', []],
    dacia: ['Dacia', 'ro', []],
    opel: ['Opel', 'de', ['vauxhall']],
    fiat: ['Fiat', 'it', []],
    seat: ['Seat', 'es', []],
    skoda: ['Škoda', 'cz', []],
    kia: ['Kia', 'kr', []],
    hyundai: ['Hyundai', 'kr', []],
    mini: ['Mini', 'gb', []],
    smart: ['Smart', 'de', []],
    landrover: ['Land Rover', 'gb', ['rangerover']],
    jeep: ['Jeep', 'us', []],
    ram: ['Ram', 'us', ['dodgeram', 'ramtrucks']],
    gmc: ['GMC', 'us', []],
    cadillac: ['Cadillac', 'us', []],
    suzuki: ['Suzuki', 'jp', ['marutisuzuki', 'maruti']],
    daihatsu: ['Daihatsu', 'jp', []],
    isuzu: ['Isuzu', 'jp', []],
    volvo: ['Volvo', 'se', []],
    mg: ['MG', 'cn', ['mgmotor', 'mgmotors']],
    byd: ['BYD', 'cn', []],
    chery: ['Chery', 'cn', []],
    genesis: ['Genesis', 'kr', []],
    perodua: ['Perodua', 'my', []],
    proton: ['Proton', 'my', []],
    lada: ['Lada', 'ru', ['vaz', 'avtovaz']],
    cupra: ['Cupra', 'es', []],
    // ---------- Motos et scooters ----------
    ducati: ['Ducati', 'it', []],
    harley: ['Harley-Davidson', 'us', ['harleydavidson', 'harley']],
    kawasaki: ['Kawasaki', 'jp', []],
    yamaha: ['Yamaha', 'jp', ['yamahamotor']],
    ktm: ['KTM', 'at', []],
    triumph: ['Triumph', 'gb', []],
    aprilia: ['Aprilia', 'it', []],
    mvagusta: ['MV Agusta', 'it', ['mv']],
    motoguzzi: ['Moto Guzzi', 'it', ['guzzi']],
    piaggio: ['Piaggio', 'it', []],
    vespa: ['Vespa', 'it', []],
    royalenfield: ['Royal Enfield', 'in', ['enfield']],
    indian: ['Indian', 'us', ['indianmotorcycle']],
    husqvarna: ['Husqvarna', 'se', []],
    benelli: ['Benelli', 'it', []],
    kymco: ['Kymco', 'tw', []],
    sym: ['SYM', 'tw', ['sanyang']],
    bajaj: ['Bajaj', 'in', []],
    hero: ['Hero', 'in', ['heromotocorp']],
    tvs: ['TVS', 'in', []],
    cfmoto: ['CFMoto', 'cn', []],
    zero: ['Zero', 'us', ['zeromotorcycles']],
    norton: ['Norton', 'gb', []],
    bimota: ['Bimota', 'it', []],
    brough: ['Brough Superior', 'gb', ['broughsuperior']],
    vincent: ['Vincent', 'gb', ['vincenthrd']],
  };

  const CATEGORIES = {
    hyper: 'Hypercar', super: 'Supercar', sport: 'Sportive', gt: 'Grand tourisme', luxe: 'Luxe',
    daily: 'Quotidien', young: 'Youngtimer', classic: 'Collection', jdm: 'JDM', muscle: 'Muscle car', track: 'Track toy',
    homolog: 'Homologation', ev: 'Électrique sportive', suv: 'SUV de prestige', moto: 'Moto & scooter',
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
  car('porsche-boxster', 'porsche', '718 Boxster', ['boxster', '718boxster', 'boxsterspyder'], 'sport', 'K', '');
  car('porsche-taycan', 'porsche', 'Taycan', ['taycan'], 'ev', 'U', '2019-');
  car('porsche-panamera', 'porsche', 'Panamera', ['panamera'], 'gt', 'K', '2009-');
  car('porsche-cayenne', 'porsche', 'Cayenne', ['cayenne'], 'suv', 'K', '2002-');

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
  car('mercedes-g63', 'mercedes', 'Classe G AMG', ['g63', 'g63amg', 'gclass', 'classeg', 'gwagon', 'g500'], 'suv', 'K', '');
  car('mercedes-c63', 'mercedes', 'C 63 AMG', ['c63', 'c63amg', 'c63s'], 'sport', 'U', '');
  car('mercedes-e63', 'mercedes', 'E 63 AMG', ['e63', 'e63amg', 'e63s'], 'sport', 'U', '');
  car('mercedes-sl', 'mercedes', 'SL', ['sl', 'sl63', 'sl55', 'sl500'], 'gt', 'K', '');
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
  car('audi-rs3', 'audi', 'RS 3', ['rs3'], 'sport', 'K', '');
  car('audi-rs4', 'audi', 'RS 4', ['rs4'], 'sport', 'U', '');
  car('audi-rs5', 'audi', 'RS 5', ['rs5'], 'sport', 'U', '');
  car('audi-rs6', 'audi', 'RS 6', ['rs6', 'rs6avant'], 'sport', 'U', '');
  car('audi-rs7', 'audi', 'RS 7', ['rs7'], 'sport', 'U', '');
  car('audi-rsq8', 'audi', 'RS Q8', ['rsq8'], 'suv', 'U', '2019-');
  car('audi-etron-gt', 'audi', 'e-tron GT', ['etrongt', 'rsetrongt'], 'ev', 'U', '2021-');
  car('audi-quattro', 'audi', 'Quattro (Ur-quattro)', ['urquattro', 'sportquattro'], 'homolog', 'E', '1980-1991');
  car('vw-golf-gti', 'volkswagen', 'Golf GTI', ['golfgti', 'gti'], 'sport', 'K', '');
  car('vw-golf-r', 'volkswagen', 'Golf R', ['golfr'], 'sport', 'K', '');

  // ---------- Japon ----------
  car('nissan-gtr-r35', 'nissan', 'GT-R (R35)', ['gtr', 'r35', 'gtrr35', 'gtrnismo'], 'jdm', 'R', '2007-');
  car('nissan-skyline-gtr', 'nissan', 'Skyline GT-R (R32-R34)', ['skyline', 'skylinegtr', 'r34', 'r33', 'r32'], 'jdm', 'E', '1989-2002');
  car('nissan-370z', 'nissan', '350Z / 370Z', ['350z', '370z', 'fairladyz'], 'jdm', 'K', '2002-2020');
  car('nissan-z', 'nissan', 'Z (RZ34)', ['rz34', 'nissanz'], 'jdm', 'U', '2022-');
  car('toyota-supra-mk4', 'toyota', 'Supra (A80)', ['supramk4', 'a80', 'supraa80'], 'jdm', 'E', '1993-2002');
  car('toyota-gr-supra', 'toyota', 'GR Supra (A90)', ['grsupra', 'supra', 'a90', 'a91'], 'jdm', 'U', '2019-');
  car('toyota-gr-yaris', 'toyota', 'GR Yaris', ['gryaris'], 'homolog', 'U', '2020-');
  car('toyota-gr86', 'toyota', 'GT86 / GR86', ['gt86', 'gr86', '86'], 'jdm', 'K', '2012-');
  car('toyota-2000gt', 'toyota', '2000GT', ['2000gt'], 'classic', 'M', '1967-1970');
  car('lexus-lfa', 'lexus', 'LFA', ['lfa'], 'super', 'L', '2010-2012');
  car('lexus-lc', 'lexus', 'LC 500', ['lc', 'lc500', 'lc500h'], 'gt', 'U', '2017-');
  car('lexus-rcf', 'lexus', 'RC F', ['rcf'], 'sport', 'U', '2014-');
  car('honda-nsx-na1', 'honda', 'NSX (NA1/NA2)', ['nsx', 'nsxna1', 'nsxna2'], 'jdm', 'E', '1990-2005');
  car('honda-nsx-nc1', 'honda', 'NSX (NC1)', ['nsx', 'nsxnc1', 'nc1'], 'super', 'R', '2016-2022');
  car('honda-civic-type-r', 'honda', 'Civic Type R', ['civictyper', 'typer'], 'jdm', 'K', '');
  car('honda-s2000', 'honda', 'S2000', ['s2000'], 'jdm', 'U', '1999-2009');
  car('acura-nsx', 'acura', 'NSX', ['nsx'], 'super', 'R', '');
  car('mazda-rx7', 'mazda', 'RX-7', ['rx7', 'fd3s', 'fd'], 'jdm', 'E', '1978-2002');
  car('mazda-mx5', 'mazda', 'MX-5', ['mx5', 'miata'], 'jdm', 'K', '1989-');
  car('subaru-impreza-sti', 'subaru', 'Impreza WRX STI', ['sti', 'wrxsti', 'imprezasti', 'imprezawrx', 'wrx'], 'homolog', 'U', '');
  car('mitsubishi-evo', 'mitsubishi', 'Lancer Evolution', ['evo', 'lancerevolution', 'lancerevo', 'evolution'], 'homolog', 'U', '1992-2016');

  // ---------- États-Unis ----------
  car('ford-gt-2005', 'ford', 'GT (2005)', ['gt', 'fordgt', 'fordgt2005', 'gt2005'], 'super', 'L', '2004-2006');
  car('ford-gt-2017', 'ford', 'GT (2017)', ['gt', 'fordgt', 'gt2017'], 'hyper', 'L', '2017-2022');
  car('ford-mustang', 'ford', 'Mustang', ['mustang', 'mustanggt'], 'muscle', 'K', '1964-');
  car('ford-mustang-shelby', 'ford', 'Mustang Shelby GT500/GT350', ['shelby', 'gt500', 'gt350', 'shelbygt500', 'shelbygt350'], 'muscle', 'R', '');
  car('chevrolet-corvette-c8', 'chevrolet', 'Corvette (C8)', ['corvettec8', 'c8', 'stingrayc8'], 'sport', 'U', '2020-');
  car('chevrolet-corvette', 'chevrolet', 'Corvette (C1-C7)', ['corvette', 'c7', 'c6', 'c5', 'c4', 'c3', 'c2', 'c1', 'stingray'], 'muscle', 'U', '1953-2019');
  car('chevrolet-camaro', 'chevrolet', 'Camaro', ['camaro', 'camarozl1', 'camaross'], 'muscle', 'K', '1966-2024');
  car('dodge-challenger', 'dodge', 'Challenger', ['challenger', 'hellcat', 'challengersrt'], 'muscle', 'U', '');
  car('dodge-charger', 'dodge', 'Charger', ['charger'], 'muscle', 'U', '');
  car('dodge-viper', 'dodge', 'Viper', ['viper', 'srtviper'], 'muscle', 'E', '1991-2017');
  car('tesla-roadster', 'tesla', 'Roadster (2008)', ['roadster'], 'ev', 'E', '2008-2012');
  car('tesla-model-s-plaid', 'tesla', 'Model S Plaid', ['models', 'modelsplaid', 'plaid'], 'ev', 'K', '');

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
  car('renault-megane-rs', 'renault', 'Mégane R.S.', ['meganers', 'meganerstrophy', 'meganer26r'], 'sport', 'K', '2004-2023');
  car('renault-clio-v6', 'renault', 'Clio V6', ['cliov6'], 'young', 'E', '2001-2005');
  car('renault-5-turbo', 'renault', 'R5 Turbo', ['r5turbo', '5turbo'], 'homolog', 'E', '1980-1986');
  car('peugeot-205-gti', 'peugeot', '205 GTI', ['205gti'], 'young', 'U', '1984-1994');
  car('peugeot-205-t16', 'peugeot', '205 Turbo 16', ['205t16', '205turbo16'], 'homolog', 'L', '1984-1985');

  // ---------- SUV de prestige courants ----------
  car('landrover-range-rover', 'landrover', 'Range Rover', ['rangerover', 'rangeroversport', 'svautobiography'], 'suv', 'K', '');

  // ---------- Voitures du quotidien (les plus vendues en France), rareté Commune ----------
  car('renault-clio-2', 'renault', 'Clio II', ['clio', 'clioii', 'clio2'], 'daily', 'C', '1998-2012');
  car('renault-clio-3', 'renault', 'Clio III', ['clio', 'clioiii', 'clio3'], 'daily', 'C', '2005-2014');
  car('renault-clio-4', 'renault', 'Clio IV', ['clio', 'clioiv', 'clio4'], 'daily', 'C', '2012-2019');
  car('renault-clio-5', 'renault', 'Clio V', ['clio', 'cliov', 'clio5'], 'daily', 'C', '2019-');
  car('renault-twingo', 'renault', 'Twingo', ['twingo'], 'daily', 'C', '1992-2024');
  car('renault-megane', 'renault', 'Mégane', ['megane'], 'daily', 'C', '1995-');
  car('renault-captur', 'renault', 'Captur', ['captur'], 'daily', 'C', '2013-');
  car('renault-kangoo', 'renault', 'Kangoo', ['kangoo'], 'daily', 'C', '1997-');
  car('renault-zoe', 'renault', 'Zoé', ['zoe'], 'daily', 'C', '2012-2024');
  car('renault-scenic', 'renault', 'Scénic', ['scenic'], 'daily', 'C', '1996-');
  car('peugeot-106', 'peugeot', '106', ['106'], 'daily', 'C', '1991-2003');
  car('peugeot-206', 'peugeot', '206', ['206'], 'daily', 'C', '1998-2012');
  car('peugeot-207', 'peugeot', '207', ['207'], 'daily', 'C', '2006-2014');
  car('peugeot-208', 'peugeot', '208', ['208'], 'daily', 'C', '2012-');
  car('peugeot-307', 'peugeot', '307', ['307'], 'daily', 'C', '2001-2008');
  car('peugeot-308', 'peugeot', '308', ['308'], 'daily', 'C', '2007-');
  car('peugeot-2008', 'peugeot', '2008', ['2008'], 'daily', 'C', '2013-');
  car('peugeot-3008', 'peugeot', '3008', ['3008'], 'daily', 'C', '2008-');
  car('peugeot-5008', 'peugeot', '5008', ['5008'], 'daily', 'C', '2009-');
  car('peugeot-partner', 'peugeot', 'Partner', ['partner', 'rifter'], 'daily', 'C', '1996-');
  car('citroen-c1', 'citroen', 'C1', ['c1'], 'daily', 'C', '2005-2022');
  car('citroen-c3', 'citroen', 'C3', ['c3'], 'daily', 'C', '2002-');
  car('citroen-c4', 'citroen', 'C4', ['c4'], 'daily', 'C', '2004-');
  car('citroen-c4-picasso', 'citroen', 'C4 Picasso', ['c4picasso', 'picasso', 'grandc4picasso', 'c4spacetourer'], 'daily', 'C', '2006-2022');
  car('citroen-c5-aircross', 'citroen', 'C5 Aircross', ['c5aircross'], 'daily', 'C', '2018-');
  car('citroen-berlingo', 'citroen', 'Berlingo', ['berlingo'], 'daily', 'C', '1996-');
  car('citroen-saxo', 'citroen', 'Saxo', ['saxo'], 'daily', 'C', '1996-2004');
  car('citroen-2cv', 'citroen', '2CV', ['2cv'], 'classic', 'R', '1948-1990');
  car('dacia-sandero', 'dacia', 'Sandero', ['sandero', 'sanderostepway'], 'daily', 'C', '2008-');
  car('dacia-duster', 'dacia', 'Duster', ['duster'], 'daily', 'C', '2010-');
  car('dacia-logan', 'dacia', 'Logan', ['logan'], 'daily', 'C', '2004-');
  car('dacia-spring', 'dacia', 'Spring', ['spring'], 'daily', 'C', '2021-');
  car('vw-golf', 'volkswagen', 'Golf', ['golf'], 'daily', 'C', '1974-');
  car('vw-polo', 'volkswagen', 'Polo', ['polo'], 'daily', 'C', '1975-');
  car('vw-troc', 'volkswagen', 'T-Roc', ['troc'], 'daily', 'C', '2017-');
  car('vw-tiguan', 'volkswagen', 'Tiguan', ['tiguan'], 'daily', 'C', '2007-');
  car('vw-transporter', 'volkswagen', 'Transporter', ['transporter', 't5', 't6', 'multivan', 'california'], 'daily', 'C', '');
  car('vw-beetle-classic', 'volkswagen', 'Coccinelle (Type 1)', ['type1', 'kafer', 'coccinelle', 'beetleclassic'], 'classic', 'U', '1938-2003');
  car('toyota-yaris', 'toyota', 'Yaris', ['yaris', 'yariscross'], 'daily', 'C', '1999-');
  car('toyota-corolla', 'toyota', 'Corolla', ['corolla', 'auris'], 'daily', 'C', '');
  car('toyota-chr', 'toyota', 'C-HR', ['chr'], 'daily', 'C', '2016-');
  car('toyota-rav4', 'toyota', 'RAV4', ['rav4'], 'daily', 'C', '1994-');
  car('ford-fiesta', 'ford', 'Fiesta', ['fiesta'], 'daily', 'C', '1976-2023');
  car('ford-focus', 'ford', 'Focus', ['focus'], 'daily', 'C', '1998-2025');
  car('ford-kuga', 'ford', 'Kuga', ['kuga'], 'daily', 'C', '2008-');
  car('ford-puma', 'ford', 'Puma', ['puma'], 'daily', 'C', '2019-');
  car('opel-corsa', 'opel', 'Corsa', ['corsa'], 'daily', 'C', '1982-');
  car('opel-astra', 'opel', 'Astra', ['astra'], 'daily', 'C', '1991-');
  car('fiat-500', 'fiat', '500', ['500', 'fiat500', 'nuova500'], 'daily', 'C', '2007-');
  car('fiat-panda', 'fiat', 'Panda', ['panda'], 'daily', 'C', '1980-');
  car('fiat-punto', 'fiat', 'Punto', ['punto', 'grandepunto'], 'daily', 'C', '1993-2018');
  car('seat-ibiza', 'seat', 'Ibiza', ['ibiza'], 'daily', 'C', '1984-');
  car('seat-leon', 'seat', 'León', ['leon'], 'daily', 'C', '1999-');
  car('skoda-octavia', 'skoda', 'Octavia', ['octavia'], 'daily', 'C', '1996-');
  car('skoda-fabia', 'skoda', 'Fabia', ['fabia'], 'daily', 'C', '1999-');
  car('kia-sportage', 'kia', 'Sportage', ['sportage'], 'daily', 'C', '1993-');
  car('kia-picanto', 'kia', 'Picanto', ['picanto'], 'daily', 'C', '2004-');
  car('hyundai-tucson', 'hyundai', 'Tucson', ['tucson'], 'daily', 'C', '2004-');
  car('hyundai-i20', 'hyundai', 'i20', ['i20'], 'daily', 'C', '2008-');
  car('nissan-qashqai', 'nissan', 'Qashqai', ['qashqai'], 'daily', 'C', '2007-');
  car('nissan-micra', 'nissan', 'Micra', ['micra'], 'daily', 'C', '1982-2023');
  car('nissan-juke', 'nissan', 'Juke', ['juke'], 'daily', 'C', '2010-');
  car('mini-cooper', 'mini', 'Cooper', ['cooper', 'coopers', 'hatch', 'mini'], 'daily', 'C', '2001-');
  car('smart-fortwo', 'smart', 'Fortwo', ['fortwo'], 'daily', 'C', '1998-2024');
  car('bmw-serie-1', 'bmw', 'Série 1', ['serie1', 'series1', '1series', '116i', '118i', '118d', '120d'], 'daily', 'C', '2004-');
  car('bmw-serie-3', 'bmw', 'Série 3', ['serie3', 'series3', '3series', '318d', '320d', '320i', '330i', '330e'], 'daily', 'C', '');
  car('bmw-x5', 'bmw', 'X5', ['x5'], 'suv', 'K', '1999-');
  car('mercedes-classe-a', 'mercedes', 'Classe A', ['classea', 'aclass', 'a180', 'a200', 'a250'], 'daily', 'C', '1997-');
  car('mercedes-classe-c', 'mercedes', 'Classe C', ['classec', 'cclass', 'c200', 'c220', 'c220d', 'c300'], 'daily', 'C', '1993-');
  car('mercedes-classe-e', 'mercedes', 'Classe E', ['classee', 'eclass', 'e220', 'e220d', 'e300'], 'daily', 'C', '1993-');
  car('mercedes-classe-s', 'mercedes', 'Classe S', ['classes', 'sclass', 's350', 's400', 's500', 's580'], 'luxe', 'K', '');
  car('audi-a3', 'audi', 'A3', ['a3', 'a3sportback'], 'daily', 'C', '1996-');
  car('audi-a4', 'audi', 'A4', ['a4', 'a4avant'], 'daily', 'C', '1994-');
  car('audi-q5', 'audi', 'Q5', ['q5'], 'daily', 'C', '2008-');
  car('tesla-model-3', 'tesla', 'Model 3', ['model3'], 'daily', 'C', '2017-');
  car('tesla-model-y', 'tesla', 'Model Y', ['modely'], 'daily', 'C', '2020-');

  // ---------- Les plus vendues dans les autres pays du jeu (États-Unis, Canada, Japon, Corée, Golfe,
  //            Asie du Sud-Est, Australie, Afrique du Sud, Europe…), rareté Commune sauf haut de gamme ----------
  // Amérique du Nord
  car('ford-f150', 'ford', 'F-150', ['f150', 'fseries', 'f250', 'f350', 'superduty', 'raptor', 'f150raptor', 'f150lightning'], 'daily', 'C', '');
  car('ford-ranger', 'ford', 'Ranger', ['ranger', 'rangerraptor'], 'daily', 'C', '');
  car('ford-explorer', 'ford', 'Explorer', ['explorer'], 'daily', 'C', '');
  car('ford-escape', 'ford', 'Escape', ['escape'], 'daily', 'C', '');
  car('ford-bronco', 'ford', 'Bronco', ['bronco', 'broncosport'], 'suv', 'U', '');
  car('chevrolet-silverado', 'chevrolet', 'Silverado', ['silverado', 'silverado1500'], 'daily', 'C', '');
  car('chevrolet-equinox', 'chevrolet', 'Equinox', ['equinox'], 'daily', 'C', '');
  car('chevrolet-tahoe', 'chevrolet', 'Tahoe', ['tahoe', 'suburban'], 'daily', 'C', '');
  car('chevrolet-cobalt', 'chevrolet', 'Cobalt', ['cobalt'], 'daily', 'C', '');
  car('ram-1500', 'ram', '1500', ['1500', 'ram1500', '2500', 'ram2500', 'trx'], 'daily', 'C', '');
  car('gmc-sierra', 'gmc', 'Sierra', ['sierra', 'sierra1500'], 'daily', 'C', '');
  car('gmc-yukon', 'gmc', 'Yukon', ['yukon', 'yukonxl', 'yukondenali'], 'daily', 'C', '');
  car('jeep-wrangler', 'jeep', 'Wrangler', ['wrangler', 'gladiator'], 'daily', 'C', '');
  car('jeep-grand-cherokee', 'jeep', 'Grand Cherokee', ['grandcherokee', 'cherokee'], 'daily', 'C', '');
  car('jeep-renegade', 'jeep', 'Renegade', ['renegade', 'avenger', 'compass'], 'daily', 'C', '');
  car('cadillac-escalade', 'cadillac', 'Escalade', ['escalade', 'escaladeesv'], 'luxe', 'K', '');
  car('toyota-camry', 'toyota', 'Camry', ['camry'], 'daily', 'C', '');
  car('toyota-tacoma', 'toyota', 'Tacoma', ['tacoma', 'tundra'], 'daily', 'C', '');
  car('toyota-highlander', 'toyota', 'Highlander', ['highlander', 'kluger', 'grandhighlander'], 'daily', 'C', '');
  car('honda-civic', 'honda', 'Civic', ['civic'], 'daily', 'C', '');
  car('honda-crv', 'honda', 'CR-V', ['crv'], 'daily', 'C', '');
  car('honda-accord', 'honda', 'Accord', ['accord'], 'daily', 'C', '');
  car('nissan-rogue', 'nissan', 'Rogue', ['rogue', 'xtrail'], 'daily', 'C', '');
  car('hyundai-elantra', 'hyundai', 'Elantra', ['elantra', 'avante'], 'daily', 'C', '');
  // Japon et Corée
  car('toyota-prius', 'toyota', 'Prius', ['prius'], 'daily', 'C', '1997-');
  car('toyota-alphard', 'toyota', 'Alphard', ['alphard', 'vellfire'], 'luxe', 'K', '2002-');
  car('toyota-noah', 'toyota', 'Noah / Voxy', ['noah', 'voxy', 'esquire'], 'daily', 'C', '');
  car('toyota-sienta', 'toyota', 'Sienta', ['sienta'], 'daily', 'C', '2003-');
  car('toyota-hiace', 'toyota', 'HiAce', ['hiace'], 'daily', 'C', '');
  car('honda-nbox', 'honda', 'N-Box', ['nbox'], 'daily', 'C', '2011-');
  car('honda-vezel', 'honda', 'Vezel / HR-V', ['vezel', 'hrv'], 'daily', 'C', '');
  car('honda-city', 'honda', 'City', ['city'], 'daily', 'C', '');
  car('honda-jazz', 'honda', 'Jazz / Fit', ['jazz', 'fit'], 'daily', 'C', '2001-');
  car('nissan-note', 'nissan', 'Note', ['note', 'noteepower'], 'daily', 'C', '2004-');
  car('suzuki-spacia', 'suzuki', 'Spacia', ['spacia'], 'daily', 'C', '2013-');
  car('suzuki-swift', 'suzuki', 'Swift', ['swift'], 'daily', 'C', '');
  car('suzuki-jimny', 'suzuki', 'Jimny', ['jimny'], 'daily', 'U', '');
  car('daihatsu-tanto', 'daihatsu', 'Tanto', ['tanto'], 'daily', 'C', '2003-');
  car('hyundai-grandeur', 'hyundai', 'Grandeur', ['grandeur', 'azera'], 'daily', 'C', '');
  car('hyundai-sonata', 'hyundai', 'Sonata', ['sonata'], 'daily', 'C', '');
  car('hyundai-santa-fe', 'hyundai', 'Santa Fe', ['santafe'], 'daily', 'C', '2000-');
  car('hyundai-accent', 'hyundai', 'Accent', ['accent', 'solaris', 'verna'], 'daily', 'C', '');
  car('hyundai-i30', 'hyundai', 'i30', ['i30'], 'daily', 'C', '2007-');
  car('hyundai-porter', 'hyundai', 'Porter', ['porter', 'h100'], 'daily', 'C', '');
  car('kia-sorento', 'kia', 'Sorento', ['sorento'], 'daily', 'C', '2002-');
  car('kia-carnival', 'kia', 'Carnival', ['carnival', 'sedona'], 'daily', 'C', '');
  car('kia-ray', 'kia', 'Ray', ['ray'], 'daily', 'C', '2011-');
  car('kia-pegas', 'kia', 'Pegas / Rio', ['pegas', 'rio', 'soluto'], 'daily', 'C', '');
  car('genesis-g80', 'genesis', 'G80', ['g80', 'gv80', 'g90'], 'luxe', 'K', '2016-');
  // Golfe, Asie du Sud-Est, Australie, Afrique du Sud, Caucase
  car('toyota-land-cruiser', 'toyota', 'Land Cruiser', ['landcruiser', 'lc300', 'lc200', 'landcruiser300', 'landcruiser200', 'lc70', 'landcruiser70'], 'suv', 'C', '');
  car('toyota-prado', 'toyota', 'Land Cruiser Prado', ['prado', 'landcruiserprado', 'landcruiser250'], 'suv', 'C', '');
  car('toyota-hilux', 'toyota', 'Hilux', ['hilux'], 'daily', 'C', '');
  car('toyota-fortuner', 'toyota', 'Fortuner', ['fortuner'], 'daily', 'C', '2005-');
  car('toyota-corolla-cross', 'toyota', 'Corolla Cross', ['corollacross'], 'daily', 'C', '2020-');
  car('toyota-starlet', 'toyota', 'Starlet', ['starlet'], 'daily', 'C', '');
  car('lexus-lx', 'lexus', 'LX', ['lx', 'lx570', 'lx600'], 'luxe', 'K', '');
  car('nissan-patrol', 'nissan', 'Patrol', ['patrol', 'armada'], 'suv', 'C', '');
  car('nissan-sunny', 'nissan', 'Sunny / Almera', ['sunny', 'almera', 'versa'], 'daily', 'C', '');
  car('nissan-navara', 'nissan', 'Navara / NP200', ['navara', 'np200', 'np300', 'frontier'], 'daily', 'C', '');
  car('mitsubishi-outlander', 'mitsubishi', 'Outlander', ['outlander'], 'daily', 'C', '2001-');
  car('mitsubishi-triton', 'mitsubishi', 'Triton / L200', ['triton', 'l200'], 'daily', 'C', '');
  car('mazda-cx5', 'mazda', 'CX-5', ['cx5'], 'daily', 'C', '2012-');
  car('mazda-3', 'mazda', 'Mazda3', ['mazda3', '3'], 'daily', 'C', '2003-');
  car('isuzu-dmax', 'isuzu', 'D-Max', ['dmax'], 'daily', 'C', '2002-');
  car('vw-polo-vivo', 'volkswagen', 'Polo Vivo', ['polovivo', 'vivo'], 'daily', 'C', '2010-');
  car('vw-passat', 'volkswagen', 'Passat', ['passat'], 'daily', 'C', '');
  car('vw-id4', 'volkswagen', 'ID.4', ['id4', 'id3'], 'daily', 'C', '2020-');
  car('perodua-myvi', 'perodua', 'Myvi', ['myvi'], 'daily', 'C', '2005-');
  car('perodua-axia', 'perodua', 'Axia', ['axia', 'bezza'], 'daily', 'C', '2014-');
  car('perodua-ativa', 'perodua', 'Ativa / Alza', ['ativa', 'alza', 'aruz'], 'daily', 'C', '');
  car('proton-saga', 'proton', 'Saga', ['saga', 'persona', 'iriz'], 'daily', 'C', '');
  car('proton-x50', 'proton', 'X50 / X70', ['x50', 'x70', 'x90', 's70'], 'daily', 'C', '2018-');
  car('byd-atto3', 'byd', 'Atto 3', ['atto3', 'yuanplus', 'dolphin', 'seal', 'sealion'], 'daily', 'C', '2022-');
  car('chery-tiggo', 'chery', 'Tiggo', ['tiggo', 'tiggo4', 'tiggo7', 'tiggo8'], 'daily', 'C', '');
  car('lada-granta', 'lada', 'Granta', ['granta', 'vesta', 'priora', 'kalina'], 'daily', 'C', '');
  car('lada-niva', 'lada', 'Niva', ['niva', 'niva4x4', 'nivalegend', '2121'], 'daily', 'C', '1977-');
  // Europe (Royaume-Uni, Espagne, Italie, Belgique, Suisse, Allemagne)
  car('mg-zs', 'mg', 'ZS', ['zs', 'zsev', 'mg4', 'mg3', 'hs'], 'daily', 'C', '2017-');
  car('seat-arona', 'seat', 'Arona', ['arona', 'ateca'], 'daily', 'C', '2017-');
  car('cupra-formentor', 'cupra', 'Formentor', ['formentor', 'born'], 'daily', 'C', '2020-');
  car('lancia-ypsilon', 'lancia', 'Ypsilon', ['ypsilon', 'y'], 'daily', 'C', '');
  car('volvo-xc40', 'volvo', 'XC40', ['xc40', 'ex30', 'xc60', 'xc90'], 'daily', 'C', '');
  car('bmw-x1', 'bmw', 'X1', ['x1', 'x3'], 'daily', 'C', '');
  car('mercedes-glc', 'mercedes', 'GLC', ['glc', 'gla', 'glb'], 'daily', 'C', '');
  car('landrover-evoque', 'landrover', 'Range Rover Evoque', ['evoque', 'rangeroverevoque', 'discoverysport'], 'daily', 'C', '2011-');

  // ---------- Motos et scooters (rareté = fréquence dans la rue, comme les voitures ; années = infobox Wikipédia en, 29/12/2026, vides si non trouvées) ----------
  car('honda-pcx', 'honda', 'PCX', ['pcx', 'pcx125'], 'moto', 'C', '2009-');
  car('honda-forza', 'honda', 'Forza', ['forza', 'forza125', 'forza350'], 'moto', 'C', '');
  car('honda-sh', 'honda', 'SH', ['sh', 'sh125', 'sh150', 'sh350'], 'moto', 'C', '');
  car('honda-cub', 'honda', 'Super Cub', ['supercub', 'cub', 'c125'], 'moto', 'C', '1958-');
  car('honda-activa', 'honda', 'Activa', ['activa'], 'moto', 'C', '2001-');
  car('yamaha-nmax', 'yamaha', 'NMAX', ['nmax', 'nmax125'], 'moto', 'C', '2015-');
  car('yamaha-xmax', 'yamaha', 'XMAX', ['xmax', 'xmax125', 'xmax300'], 'moto', 'C', '2006-');
  car('piaggio-liberty', 'piaggio', 'Liberty', ['liberty', 'liberty125'], 'moto', 'C', '1997-');
  car('piaggio-mp3', 'piaggio', 'MP3', ['mp3'], 'moto', 'C', '2006-');
  car('piaggio-beverly', 'piaggio', 'Beverly', ['beverly'], 'moto', 'C', '2001-');
  car('vespa-primavera', 'vespa', 'Primavera', ['primavera', 'sprint'], 'moto', 'C', '2013-');
  car('vespa-gts', 'vespa', 'GTS', ['gts', 'gts300', 'gtv'], 'moto', 'C', '2003-');
  car('kymco-agility', 'kymco', 'Agility', ['agility', 'people', 'downtown', 'aktiv'], 'moto', 'C', '');
  car('sym-symphony', 'sym', 'Symphony', ['symphony', 'jetx', 'fiddle', 'orbit'], 'moto', 'C', '');
  car('peugeot-kisbee', 'peugeot', 'Kisbee', ['kisbee', 'django', 'tweet', 'speedfight'], 'moto', 'C', '2010-');
  car('suzuki-burgman', 'suzuki', 'Burgman', ['burgman', 'address'], 'moto', 'C', '1998-');
  car('bajaj-pulsar', 'bajaj', 'Pulsar', ['pulsar', 'platina'], 'moto', 'C', '2001-');
  car('hero-splendor', 'hero', 'Splendor', ['splendor', 'hfdeluxe', 'passion'], 'moto', 'C', '1994-');
  car('tvs-apache', 'tvs', 'Apache', ['apache', 'jupiter', 'ntorq'], 'moto', 'C', '2005-');
  car('honda-cb125', 'honda', 'CB125', ['cb125', 'cb125r', 'cb125f', 'cg125'], 'moto', 'C', '2018-');
  car('yamaha-mt125', 'yamaha', 'MT-125', ['mt125'], 'moto', 'C', '');
  car('ktm-duke125', 'ktm', '125 Duke', ['125duke', 'duke125', '390duke', 'duke390'], 'moto', 'C', '');
  car('yamaha-tmax', 'yamaha', 'TMAX', ['tmax', 'tmax530', 'tmax560'], 'moto', 'K', '2001-');
  car('yamaha-mt07', 'yamaha', 'MT-07', ['mt07'], 'moto', 'K', '2014-');
  car('yamaha-mt09', 'yamaha', 'MT-09', ['mt09'], 'moto', 'K', '2014-');
  car('yamaha-tracer', 'yamaha', 'Tracer', ['tracer', 'tracer7', 'tracer9'], 'moto', 'K', '2015-');
  car('yamaha-tenere', 'yamaha', 'Ténéré 700', ['tenere', 'tenere700', 't7'], 'moto', 'K', '2019-');
  car('honda-africatwin', 'honda', 'Africa Twin', ['africatwin', 'crf1000l', 'crf1100l'], 'moto', 'K', '');
  car('honda-cb650r', 'honda', 'CB650R', ['cb650r', 'cb500', 'cb500f', 'cb750hornet', 'hornet'], 'moto', 'K', '');
  car('honda-goldwing', 'honda', 'Gold Wing', ['goldwing'], 'moto', 'K', '1974-');
  car('honda-xadv', 'honda', 'X-ADV', ['xadv'], 'moto', 'K', '2017-');
  car('kawasaki-z900', 'kawasaki', 'Z900', ['z900', 'z650', 'z750', 'z800'], 'moto', 'K', '2017-');
  car('kawasaki-ninja650', 'kawasaki', 'Ninja 650', ['ninja650', 'ninja400', 'ninja300'], 'moto', 'K', '2005-');
  car('kawasaki-versys', 'kawasaki', 'Versys', ['versys', 'versys650', 'versys1000'], 'moto', 'K', '2007-');
  car('suzuki-vstrom', 'suzuki', 'V-Strom', ['vstrom', 'dl650', 'dl1050'], 'moto', 'K', '2004-');
  car('suzuki-sv650', 'suzuki', 'SV650', ['sv650', 'gsx8s', 'gsxs750'], 'moto', 'K', '');
  car('bmw-gs', 'bmw', 'R 1250 GS', ['r1250gs', 'r1300gs', 'r1200gs', 'gs', 'gsadventure'], 'moto', 'K', '2019-2023');
  car('bmw-rt', 'bmw', 'R 1250 RT', ['r1250rt', 'rt'], 'moto', 'K', '');
  car('bmw-f900', 'bmw', 'F 900 R', ['f900r', 'f900xr', 'f800gs', 'f850gs', 'f900gs'], 'moto', 'K', '2019-');
  car('bmw-cevolution', 'bmw', 'C 400', ['c400x', 'c400gt', 'c650', 'ce04'], 'moto', 'K', '');
  car('harley-sportster', 'harley', 'Sportster', ['sportster', 'iron883', 'forty-eight', 'fortyeight', 'nightster'], 'moto', 'K', '1957-');
  car('harley-softail', 'harley', 'Softail', ['softail', 'fatboy', 'streetbob', 'heritage', 'lowrider', 'breakout'], 'moto', 'K', '');
  car('harley-touring', 'harley', 'Touring', ['streetglide', 'roadglide', 'electraglide', 'roadking'], 'moto', 'K', '');
  car('ducati-monster', 'ducati', 'Monster', ['monster', 'monster821', 'monster937'], 'moto', 'K', '1991-');
  car('ducati-scrambler', 'ducati', 'Scrambler', ['scrambler', 'scramblericon'], 'moto', 'K', '');
  car('ducati-multistrada', 'ducati', 'Multistrada', ['multistrada'], 'moto', 'K', '');
  car('triumph-bonneville', 'triumph', 'Bonneville', ['bonneville', 't100', 't120', 'speedtwin', 'thruxton'], 'moto', 'K', '');
  car('triumph-streettriple', 'triumph', 'Street Triple', ['streettriple'], 'moto', 'K', '');
  car('triumph-tiger', 'triumph', 'Tiger', ['tiger', 'tiger900', 'tiger1200'], 'moto', 'K', '');
  car('ktm-890', 'ktm', '890 Duke', ['890duke', '790duke', '890adventure', '1290superadventure'], 'moto', 'K', '');
  car('royalenfield-classic', 'royalenfield', 'Classic 350', ['classic350', 'classic', 'bullet', 'meteor', 'himalayan', 'interceptor', 'continentalgt'], 'moto', 'K', '');
  car('indian-scout', 'indian', 'Scout', ['scout', 'chief', 'chieftain'], 'moto', 'K', '');
  car('motoguzzi-v7', 'motoguzzi', 'V7', ['v7', 'v85tt', 'v85'], 'moto', 'K', '');
  car('aprilia-tuono', 'aprilia', 'Tuono', ['tuono', 'tuono660', 'rs660', 'sr'], 'moto', 'K', '');
  car('husqvarna-svartpilen', 'husqvarna', 'Svartpilen', ['svartpilen', 'vitpilen', 'norden'], 'moto', 'K', '');
  car('benelli-trk', 'benelli', 'TRK 502', ['trk502', 'trk', 'leoncino'], 'moto', 'K', '');
  car('cfmoto-800nk', 'cfmoto', '800NK', ['800nk', '450sr', '700clx'], 'moto', 'K', '');
  car('zero-sr', 'zero', 'SR/F', ['srf', 'sr', 'fxe', 'dsr'], 'moto', 'K', '');
  car('ducati-panigale', 'ducati', 'Panigale V4', ['panigale', 'panigalev4', 'panigalev2', 'v4s'], 'moto', 'U', '2018-');
  car('ducati-streetfighter', 'ducati', 'Streetfighter V4', ['streetfighter', 'streetfighterv4'], 'moto', 'U', '');
  car('ducati-diavel', 'ducati', 'Diavel', ['diavel', 'xdiavel'], 'moto', 'U', '2010-');
  car('bmw-s1000rr', 'bmw', 'S 1000 RR', ['s1000rr', 's1000r', 'm1000rr'], 'moto', 'U', '2008-');
  car('yamaha-r1', 'yamaha', 'YZF-R1', ['r1', 'yzfr1', 'r1m'], 'moto', 'U', '1998-');
  car('honda-fireblade', 'honda', 'CBR1000RR Fireblade', ['fireblade', 'cbr1000rr', 'cbr1000rrr', 'cbr600rr'], 'moto', 'U', '2004-');
  car('kawasaki-zx10r', 'kawasaki', 'Ninja ZX-10R', ['zx10r', 'ninjazx10r', 'zx6r'], 'moto', 'U', '2004-');
  car('suzuki-hayabusa', 'suzuki', 'Hayabusa', ['hayabusa', 'gsx1300r'], 'moto', 'U', '1999-');
  car('suzuki-gsxr', 'suzuki', 'GSX-R1000', ['gsxr1000', 'gsxr', 'gsxr750', 'gsxr600'], 'moto', 'U', '2001-');
  car('aprilia-rsv4', 'aprilia', 'RSV4', ['rsv4'], 'moto', 'U', '2009-');
  car('triumph-speedtriple', 'triumph', 'Speed Triple', ['speedtriple', 'rocket3'], 'moto', 'U', '1994-');
  car('ktm-superduke', 'ktm', '1290 Super Duke R', ['1290superduke', 'superduker', 'superduke', '1390superduke'], 'moto', 'U', '2013-');
  car('mvagusta-brutale', 'mvagusta', 'Brutale', ['brutale', 'dragster', 'f3', 'turismoveloce'], 'moto', 'U', '2001-');
  car('harley-cvo', 'harley', 'CVO', ['cvo', 'livewire'], 'moto', 'U', '2009-');
  car('bmw-k1600', 'bmw', 'K 1600', ['k1600', 'k1600gt', 'k1600b'], 'moto', 'U', '2011-');
  car('kawasaki-h2', 'kawasaki', 'Ninja H2', ['h2', 'ninjah2', 'h2sx'], 'moto', 'R', '2015-');
  car('ducati-superleggera', 'ducati', 'Panigale V4 Superleggera', ['superleggera', 'superleggerav4', '1299superleggera'], 'moto', 'R', '');
  car('bimota-tesi', 'bimota', 'Tesi H2', ['tesi', 'tesih2', 'kb4', 'db'], 'moto', 'R', '');
  car('mvagusta-f4', 'mvagusta', 'F4', ['f4', 'f4rr'], 'moto', 'R', '1999-2018');
  car('norton-commando', 'norton', 'Commando', ['commando', 'v4sv', 'v4rr'], 'moto', 'R', '');
  car('honda-nr', 'honda', 'NR750', ['nr750', 'nr'], 'moto', 'E', '');
  car('ducati-916', 'ducati', '916', ['916', '996', '998'], 'moto', 'E', '1994-1998');
  car('yamaha-vmax', 'yamaha', 'V-Max', ['vmax'], 'moto', 'E', '1985-2005');
  car('honda-cbx', 'honda', 'CBX', ['cbx', 'cbx1000'], 'moto', 'E', '1978-1982');
  car('kawasaki-z1', 'kawasaki', 'Z1', ['z1', 'z900rs'], 'moto', 'E', '1972-1975');
  car('ducati-desmosedici', 'ducati', 'Desmosedici RR', ['desmosedici', 'desmosedicirr'], 'moto', 'L', '2007-2008');
  car('kawasaki-h2r', 'kawasaki', 'Ninja H2R', ['h2r'], 'moto', 'L', '');
  car('honda-rc213vs', 'honda', 'RC213V-S', ['rc213vs', 'rc213v'], 'moto', 'L', '');
  car('mvagusta-f4cc', 'mvagusta', 'F4 CC', ['f4cc'], 'moto', 'L', '');
  car('vincent-blackshadow', 'vincent', 'Black Shadow', ['blackshadow', 'blacklightning', 'rapide'], 'moto', 'M', '1948-1955');
  car('brough-ss100', 'brough', 'SS100', ['ss100'], 'moto', 'M', '1924-1940');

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
    'renault-clio-2': 'Renault Clio II', 'renault-clio-3': 'Renault Clio III', 'renault-clio-4': 'Renault Clio IV', 'renault-clio-5': 'Renault Clio V',
    'renault-zoe': 'Renault Zoe', 'renault-megane': 'Renault Mégane', 'renault-scenic': 'Renault Scénic', 'citroen-c4-picasso': 'Citroën C4 Picasso',
    'vw-beetle-classic': 'Volkswagen Beetle', 'vw-troc': 'Volkswagen T-Roc', 'vw-transporter': 'Volkswagen Transporter', 'fiat-500': 'Fiat 500 (2007)',
    'mini-cooper': 'Mini Hatch', 'smart-fortwo': 'Smart Fortwo', 'bmw-serie-1': 'BMW 1 Series', 'bmw-serie-3': 'BMW 3 Series',
    'mercedes-classe-a': 'Mercedes-Benz A-Class', 'mercedes-classe-c': 'Mercedes-Benz C-Class', 'mercedes-classe-e': 'Mercedes-Benz E-Class', 'mercedes-classe-s': 'Mercedes-Benz S-Class',
    'seat-leon': 'SEAT León', 'seat-ibiza': 'SEAT Ibiza', 'skoda-octavia': 'Škoda Octavia', 'skoda-fabia': 'Škoda Fabia', 'toyota-chr': 'Toyota C-HR', 'citroen-2cv': 'Citroën 2CV',
    'ford-f150': 'Ford F-Series', 'ram-1500': 'Ram pickup', 'gmc-sierra': 'GMC Sierra', 'honda-crv': 'Honda CR-V', 'honda-nbox': 'Honda N-Box',
    'toyota-noah': 'Toyota Noah', 'toyota-land-cruiser': 'Toyota Land Cruiser', 'toyota-prado': 'Toyota Land Cruiser Prado', 'nissan-sunny': 'Nissan Sunny',
    'nissan-navara': 'Nissan Navara', 'vw-polo-vivo': 'Volkswagen Polo Vivo', 'vw-id4': 'Volkswagen ID.4', 'byd-atto3': 'BYD Atto 3', 'chery-tiggo': 'Chery Tiggo',
    'lada-granta': 'Lada Granta', 'lada-niva': 'Lada Niva Legend', 'mg-zs': 'MG ZS (SUV)', 'mazda-3': 'Mazda3', 'mazda-cx5': 'Mazda CX-5', 'kia-pegas': 'Kia Pegas',
    'proton-x50': 'Proton X50', 'perodua-ativa': 'Perodua Ativa', 'perodua-axia': 'Perodua Axia', 'honda-vezel': 'Honda HR-V', 'honda-jazz': 'Honda Fit',
    'lancia-ypsilon': 'Lancia Ypsilon', 'volvo-xc40': 'Volvo XC40', 'genesis-g80': 'Genesis G80', 'hyundai-grandeur': 'Hyundai Grandeur', 'kia-ray': 'Kia Ray',
    'mercedes-glc': 'Mercedes-Benz GLC', 'bmw-x1': 'BMW X1', 'landrover-evoque': 'Range Rover Evoque', 'isuzu-dmax': 'Isuzu D-Max', 'toyota-starlet': 'Suzuki Baleno',
    'lamborghini-murcielago': 'Lamborghini Murciélago', 'lamborghini-huracan': 'Lamborghini Huracán', 'lamborghini-huracan-sto': 'Lamborghini Huracán', 'vw-golf-gti': 'Volkswagen Golf GTI', 'vw-golf-r': 'Volkswagen Golf R',
  };
  for (const c of CARS) if (WIKI[c.id]) c.wiki = WIKI[c.id];

  // ---------- Générations (fiche du modèle) ----------
  // G(id, recherche Wikipédia ({c} = code), [[code, années], …]) : années de production connues (Europe) ;
  // seules les générations bien documentées sont listées, rien n'est inventé. La génération photographiée
  // est déduite du code ou des années renvoyés par Gemini (progress.js, genOf).
  const GENS = {};
  const G = (id, q, list) => { GENS[id] = { q, list }; };
  G('citroen-c3', 'Citroën C3 {c}', [['I', '2002-2009'], ['II', '2009-2016'], ['III', '2016-2024'], ['IV', '2024-']]);
  G('citroen-c1', 'Citroën C1 {c}', [['I', '2005-2014'], ['II', '2014-2022']]);
  G('citroen-c4', 'Citroën C4 {c}', [['I', '2004-2010'], ['II', '2010-2018'], ['III', '2020-']]);
  G('citroen-c4-picasso', 'Citroën C4 Picasso {c}', [['I', '2006-2013'], ['II', '2013-2022']]);
  G('citroen-berlingo', 'Citroën Berlingo {c}', [['I', '1996-2008'], ['II', '2008-2018'], ['III', '2018-']]);
  G('peugeot-208', 'Peugeot 208 {c}', [['I', '2012-2019'], ['II', '2019-']]);
  G('peugeot-308', 'Peugeot 308 {c}', [['I', '2007-2013'], ['II', '2013-2021'], ['III', '2021-']]);
  G('peugeot-2008', 'Peugeot 2008 {c}', [['I', '2013-2019'], ['II', '2019-']]);
  G('peugeot-3008', 'Peugeot 3008 {c}', [['I', '2008-2016'], ['II', '2016-2023'], ['III', '2023-']]);
  G('peugeot-5008', 'Peugeot 5008 {c}', [['I', '2009-2017'], ['II', '2017-2023'], ['III', '2024-']]);
  G('peugeot-partner', 'Peugeot Partner {c}', [['I', '1996-2008'], ['II', '2008-2018'], ['III', '2018-']]);
  G('renault-twingo', 'Renault Twingo {c}', [['I', '1992-2007'], ['II', '2007-2014'], ['III', '2014-2024']]);
  G('renault-megane', 'Renault Mégane {c}', [['I', '1995-2002'], ['II', '2002-2008'], ['III', '2008-2016'], ['IV', '2016-']]);
  G('renault-captur', 'Renault Captur {c}', [['I', '2013-2019'], ['II', '2019-']]);
  G('renault-kangoo', 'Renault Kangoo {c}', [['I', '1997-2007'], ['II', '2007-2021'], ['III', '2021-']]);
  G('renault-scenic', 'Renault Scénic {c}', [['I', '1996-2003'], ['II', '2003-2009'], ['III', '2009-2016'], ['IV', '2016-2022'], ['V', '2024-']]);
  G('dacia-sandero', 'Dacia Sandero {c}', [['I', '2008-2012'], ['II', '2012-2020'], ['III', '2020-']]);
  G('dacia-duster', 'Dacia Duster {c}', [['I', '2010-2017'], ['II', '2017-2024'], ['III', '2024-']]);
  G('dacia-logan', 'Dacia Logan {c}', [['I', '2004-2012'], ['II', '2012-2020'], ['III', '2020-']]);
  G('vw-golf', 'Volkswagen Golf {c}', [['Mk1', '1974-1983'], ['Mk2', '1983-1992'], ['Mk3', '1991-1997'], ['Mk4', '1997-2003'], ['Mk5', '2003-2008'], ['Mk6', '2008-2012'], ['Mk7', '2012-2019'], ['Mk8', '2019-']]);
  G('vw-golf-gti', 'Volkswagen Golf {c} GTI', [['Mk1', '1976-1983'], ['Mk2', '1983-1992'], ['Mk3', '1991-1997'], ['Mk4', '1997-2003'], ['Mk5', '2003-2008'], ['Mk6', '2008-2012'], ['Mk7', '2012-2019'], ['Mk8', '2019-']]);
  G('vw-polo', 'Volkswagen Polo {c}', [['Mk1', '1975-1981'], ['Mk2', '1981-1994'], ['Mk3', '1994-2001'], ['Mk4', '2001-2009'], ['Mk5', '2009-2017'], ['Mk6', '2017-']]);
  G('vw-tiguan', 'Volkswagen Tiguan {c}', [['I', '2007-2016'], ['II', '2016-2024'], ['III', '2024-']]);
  G('vw-passat', 'Volkswagen Passat ({c})', [['B5', '1996-2005'], ['B6', '2005-2010'], ['B7', '2010-2015'], ['B8', '2014-2023'], ['B9', '2023-']]);
  G('vw-transporter', 'Volkswagen Transporter ({c})', [['T1', '1950-1967'], ['T2', '1967-1979'], ['T3', '1979-1992'], ['T4', '1990-2003'], ['T5', '2003-2015'], ['T6', '2015-2024']]);
  G('toyota-yaris', 'Toyota Yaris {c}', [['I', '1999-2005'], ['II', '2005-2011'], ['III', '2011-2020'], ['IV', '2020-']]);
  G('toyota-rav4', 'Toyota RAV4 ({c})', [['XA10', '1994-2000'], ['XA20', '2000-2005'], ['XA30', '2005-2012'], ['XA40', '2012-2018'], ['XA50', '2018-']]);
  G('toyota-prius', 'Toyota Prius ({c})', [['XW10', '1997-2003'], ['XW20', '2003-2009'], ['XW30', '2009-2015'], ['XW50', '2015-2022'], ['XW60', '2022-']]);
  G('ford-fiesta', 'Ford Fiesta {c}', [['Mk1', '1976-1983'], ['Mk2', '1983-1989'], ['Mk3', '1989-1997'], ['Mk4', '1995-2002'], ['Mk5', '2002-2008'], ['Mk6', '2008-2017'], ['Mk7', '2017-2023']]);
  G('ford-focus', 'Ford Focus {c}', [['Mk1', '1998-2004'], ['Mk2', '2004-2011'], ['Mk3', '2010-2018'], ['Mk4', '2018-2025']]);
  G('ford-kuga', 'Ford Kuga {c}', [['I', '2008-2012'], ['II', '2012-2019'], ['III', '2019-']]);
  G('ford-mustang', 'Ford Mustang ({c})', [['1re gén.', '1964-1973'], ['2e gén.', '1974-1978'], ['Fox', '1979-1993'], ['SN95', '1994-2004'], ['S197', '2005-2014'], ['S550', '2015-2023'], ['S650', '2023-']]);
  G('opel-corsa', 'Opel Corsa {c}', [['A', '1982-1993'], ['B', '1993-2000'], ['C', '2000-2006'], ['D', '2006-2014'], ['E', '2014-2019'], ['F', '2019-']]);
  G('opel-astra', 'Opel Astra {c}', [['F', '1991-1998'], ['G', '1998-2004'], ['H', '2004-2010'], ['J', '2009-2015'], ['K', '2015-2021'], ['L', '2021-']]);
  G('fiat-panda', 'Fiat Panda {c}', [['I', '1980-2003'], ['II', '2003-2012'], ['III', '2011-']]);
  G('fiat-punto', 'Fiat Punto {c}', [['I', '1993-1999'], ['II', '1999-2010'], ['III', '2005-2018']]);
  G('seat-ibiza', 'SEAT Ibiza {c}', [['I', '1984-1993'], ['II', '1993-2002'], ['III', '2002-2008'], ['IV', '2008-2017'], ['V', '2017-']]);
  G('seat-leon', 'SEAT León {c}', [['I', '1999-2005'], ['II', '2005-2012'], ['III', '2012-2020'], ['IV', '2020-']]);
  G('skoda-octavia', 'Škoda Octavia {c}', [['I', '1996-2010'], ['II', '2004-2013'], ['III', '2012-2020'], ['IV', '2020-']]);
  G('skoda-fabia', 'Škoda Fabia {c}', [['I', '1999-2007'], ['II', '2007-2014'], ['III', '2014-2021'], ['IV', '2021-']]);
  G('kia-sportage', 'Kia Sportage {c}', [['I', '1993-2004'], ['II', '2004-2010'], ['III', '2010-2015'], ['IV', '2015-2021'], ['V', '2021-']]);
  G('kia-picanto', 'Kia Picanto {c}', [['I', '2004-2011'], ['II', '2011-2017'], ['III', '2017-']]);
  G('hyundai-tucson', 'Hyundai Tucson {c}', [['I', '2004-2010'], ['ix35', '2009-2015'], ['III', '2015-2020'], ['IV', '2020-']]);
  G('hyundai-i20', 'Hyundai i20 {c}', [['I', '2008-2014'], ['II', '2014-2020'], ['III', '2020-']]);
  G('hyundai-i30', 'Hyundai i30 {c}', [['I', '2007-2011'], ['II', '2011-2016'], ['III', '2016-']]);
  G('nissan-qashqai', 'Nissan Qashqai ({c})', [['J10', '2006-2013'], ['J11', '2013-2021'], ['J12', '2021-']]);
  G('nissan-micra', 'Nissan Micra ({c})', [['K10', '1982-1992'], ['K11', '1992-2002'], ['K12', '2002-2010'], ['K13', '2010-2017'], ['K14', '2017-2023']]);
  G('nissan-juke', 'Nissan Juke ({c})', [['F15', '2010-2019'], ['F16', '2019-']]);
  G('nissan-note', 'Nissan Note ({c})', [['E11', '2004-2013'], ['E12', '2012-2020'], ['E13', '2020-']]);
  G('honda-jazz', 'Honda Jazz {c}', [['I', '2001-2008'], ['II', '2007-2014'], ['III', '2013-2020'], ['IV', '2020-']]);
  G('mazda-3', 'Mazda3 ({c})', [['BK', '2003-2009'], ['BL', '2009-2013'], ['BM', '2013-2018'], ['BP', '2019-']]);
  G('mazda-cx5', 'Mazda CX-5 ({c})', [['KE', '2012-2017'], ['KF', '2017-']]);
  G('mini-cooper', 'Mini Hatch ({c})', [['R50', '2001-2006'], ['R56', '2006-2013'], ['F56', '2014-2024'], ['F66', '2024-']]);
  G('smart-fortwo', 'Smart Fortwo ({c})', [['W450', '1998-2007'], ['W451', '2007-2014'], ['W453', '2014-2024']]);
  G('jeep-wrangler', 'Jeep Wrangler ({c})', [['YJ', '1986-1995'], ['TJ', '1996-2006'], ['JK', '2007-2018'], ['JL', '2018-']]);
  G('suzuki-jimny', 'Suzuki Jimny ({c})', [['JB43', '1998-2018'], ['JB74', '2018-']]);
  G('bmw-serie-1', 'BMW 1 Series ({c})', [['E87', '2004-2011'], ['F20', '2011-2019'], ['F40', '2019-2024'], ['F70', '2024-']]);
  G('bmw-serie-3', 'BMW 3 Series ({c})', [['E21', '1975-1983'], ['E30', '1982-1994'], ['E36', '1990-2000'], ['E46', '1997-2006'], ['E90', '2005-2013'], ['F30', '2011-2019'], ['G20', '2018-']]);
  G('bmw-x5', 'BMW X5 ({c})', [['E53', '1999-2006'], ['E70', '2006-2013'], ['F15', '2013-2018'], ['G05', '2018-']]);
  G('bmw-m3', 'BMW M3 ({c})', [['E36', '1992-1999'], ['E46', '2000-2006'], ['E90/E92', '2007-2013'], ['F80', '2014-2018'], ['G80', '2020-']]);
  G('bmw-m4', 'BMW M4 ({c})', [['F82', '2014-2020'], ['G82', '2020-']]);
  G('bmw-m5', 'BMW M5 ({c})', [['E28', '1985-1988'], ['E34', '1988-1995'], ['E39', '1998-2003'], ['E60', '2005-2010'], ['F10', '2011-2016'], ['F90', '2017-2023'], ['G90', '2024-']]);
  G('mercedes-classe-a', 'Mercedes-Benz A-Class ({c})', [['W168', '1997-2004'], ['W169', '2004-2012'], ['W176', '2012-2018'], ['W177', '2018-']]);
  G('mercedes-classe-c', 'Mercedes-Benz C-Class ({c})', [['W202', '1993-2000'], ['W203', '2000-2007'], ['W204', '2007-2014'], ['W205', '2014-2021'], ['W206', '2021-']]);
  G('mercedes-classe-e', 'Mercedes-Benz E-Class ({c})', [['W124', '1993-1995'], ['W210', '1995-2002'], ['W211', '2002-2009'], ['W212', '2009-2016'], ['W213', '2016-2023'], ['W214', '2023-']]);
  G('mercedes-classe-s', 'Mercedes-Benz S-Class ({c})', [['W116', '1972-1980'], ['W126', '1979-1991'], ['W140', '1991-1998'], ['W220', '1998-2005'], ['W221', '2005-2013'], ['W222', '2013-2020'], ['W223', '2020-']]);
  G('mercedes-sl', 'Mercedes-Benz SL-Class ({c})', [['W113', '1963-1971'], ['R107', '1971-1989'], ['R129', '1989-2001'], ['R230', '2001-2011'], ['R231', '2012-2020'], ['R232', '2021-']]);
  G('audi-a3', 'Audi A3 ({c})', [['8L', '1996-2003'], ['8P', '2003-2012'], ['8V', '2012-2020'], ['8Y', '2020-']]);
  G('audi-a4', 'Audi A4 ({c})', [['B5', '1994-2001'], ['B6', '2000-2004'], ['B7', '2004-2008'], ['B8', '2007-2015'], ['B9', '2015-2024']]);
  G('audi-r8', 'Audi R8 ({c})', [['Type 42', '2006-2015'], ['Type 4S', '2015-2024']]);
  G('audi-rs6', 'Audi RS6 ({c})', [['C5', '2002-2004'], ['C6', '2008-2010'], ['C7', '2013-2018'], ['C8', '2019-']]);
  G('porsche-911', 'Porsche {c}', [['996', '1997-2004'], ['997', '2004-2012'], ['991', '2011-2019'], ['992', '2019-']]);
  G('porsche-911-classic', 'Porsche 911 {c}', [['F', '1964-1973'], ['G', '1973-1989'], ['964', '1989-1994'], ['993', '1994-1998']]);
  G('porsche-cayenne', 'Porsche Cayenne ({c})', [['9PA', '2002-2010'], ['92A', '2010-2017'], ['9Y0', '2017-']]);
  G('porsche-panamera', 'Porsche Panamera ({c})', [['970', '2009-2016'], ['971', '2016-2023'], ['976', '2023-']]);
  G('porsche-boxster', 'Porsche Boxster ({c})', [['986', '1996-2004'], ['987', '2004-2012'], ['981', '2012-2016'], ['982', '2016-']]);
  G('porsche-cayman', 'Porsche Cayman ({c})', [['987', '2005-2012'], ['981', '2012-2016'], ['982', '2016-']]);
  G('ferrari-california', 'Ferrari {c}', [['California', '2008-2014'], ['California T', '2014-2017']]);
  G('mazda-mx5', 'Mazda MX-5 ({c})', [['NA', '1989-1997'], ['NB', '1998-2005'], ['NC', '2005-2015'], ['ND', '2015-']]);
  G('mazda-rx7', 'Mazda RX-7 ({c})', [['FB', '1978-1985'], ['FC', '1985-1992'], ['FD', '1992-2002']]);
  G('honda-civic-type-r', 'Honda Civic Type R ({c})', [['EK9', '1997-2000'], ['EP3', '2001-2005'], ['FN2', '2007-2011'], ['FK2', '2015-2017'], ['FK8', '2017-2021'], ['FL5', '2022-']]);
  G('honda-s2000', 'Honda S2000 {c}', [['AP1', '1999-2003'], ['AP2', '2004-2009']]);
  G('toyota-gr86', 'Toyota 86 ({c})', [['ZN6', '2012-2021'], ['ZN8', '2021-']]);
  G('nissan-skyline-gtr', 'Nissan Skyline GT-R {c}', [['R32', '1989-1994'], ['R33', '1995-1998'], ['R34', '1999-2002']]);
  G('nissan-370z', 'Nissan Z ({c})', [['Z33', '2002-2009'], ['Z34', '2008-2020']]);
  G('mitsubishi-evo', 'Mitsubishi Lancer Evolution {c}', [['I', '1992-1994'], ['II', '1994-1995'], ['III', '1995-1996'], ['IV', '1996-1998'], ['V', '1998-1999'], ['VI', '1999-2001'], ['VII', '2001-2003'], ['VIII', '2003-2005'], ['IX', '2005-2007'], ['X', '2007-2016']]);
  G('subaru-impreza-sti', 'Subaru Impreza WRX STI ({c})', [['GC8', '1994-2000'], ['GD', '2000-2007'], ['GR/GV', '2007-2014'], ['VA', '2014-2021']]);
  G('chevrolet-corvette', 'Chevrolet Corvette ({c})', [['C1', '1953-1962'], ['C2', '1963-1967'], ['C3', '1968-1982'], ['C4', '1984-1996'], ['C5', '1997-2004'], ['C6', '2005-2013'], ['C7', '2014-2019']]);
  G('chevrolet-camaro', 'Chevrolet Camaro ({c})', [['1re gén.', '1966-1969'], ['2e gén.', '1970-1981'], ['3e gén.', '1982-1992'], ['4e gén.', '1993-2002'], ['5e gén.', '2010-2015'], ['6e gén.', '2016-2024']]);
  G('dodge-viper', 'Dodge Viper ({c})', [['SR I', '1992-1995'], ['SR II', '1996-2002'], ['ZB I', '2003-2007'], ['ZB II', '2008-2010'], ['VX I', '2013-2017']]);
  G('dodge-challenger', 'Dodge Challenger ({c})', [['1re gén.', '1970-1974'], ['2e gén.', '1978-1983'], ['3e gén.', '2008-2023']]);
  G('lotus-elise', 'Lotus Elise {c}', [['S1', '1996-2001'], ['S2', '2001-2011'], ['S3', '2011-2021']]);
  G('aston-vantage', 'Aston Martin Vantage ({c})', [['V8 Vantage', '2005-2017'], ['2018', '2018-']]);
  G('bentley-continental-gt', 'Bentley Continental GT {c}', [['I', '2003-2011'], ['II', '2011-2018'], ['III', '2018-2024'], ['IV', '2024-']]);
  G('rolls-phantom', 'Rolls-Royce Phantom {c}', [['VII', '2003-2017'], ['VIII', '2017-']]);
  G('rolls-ghost', 'Rolls-Royce Ghost {c}', [['I', '2009-2020'], ['II', '2020-']]);
  G('landrover-range-rover', 'Range Rover ({c})', [['Classic', '1970-1996'], ['P38A', '1994-2002'], ['L322', '2002-2012'], ['L405', '2012-2022'], ['L460', '2022-']]);
  G('landrover-evoque', 'Range Rover Evoque ({c})', [['L538', '2011-2018'], ['L551', '2018-']]);
  G('mercedes-g63', 'Mercedes-Benz G-Class ({c})', [['W463', '1990-2018'], ['W463A', '2018-']]);
  const ROMAN = /^(I|II|III|IV|V|VI|VII|VIII|IX|X|Mk\d+|[A-H]|S\d)$/;
  for (const c of CARS) {
    const g = GENS[c.id];
    if (!g) continue;
    const base = c.model.replace(/\s*\(.*?\)\s*/g, ' ').trim();
    c.gens = g.list.map(([code, years]) => ({
      code, years,
      name: ROMAN.test(code) ? `${base} ${code}` : `${base} (${code})`,
      wiki: g.q.replace('{c}', code.replace(/\s*\(.*\)/, '').replace(/ gén\.$/, ' generation').replace(/^(\d)(re|e) generation$/, (m, n) => ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'][n] + ' generation')),
    }));
  }

  // Photos Wikimedia choisies et vérifiées à la main (modèles et générations sans photo trouvée par la recherche)
  const IMG = {
    'ferrari-laferrari-aperta': "LaFerrari_in_Beverly_Hills_(14563979888).jpg",
    'ferrari-458-speciale-aperta': "Ferrari_458_Fort_Worth_June_2016_56_(Ferrari)_(cropped-2).jpg",
    'bentley-flying-spur': "Bentley_Flying_Spur_W12_Speed_(2019)_1X7A1636.jpg",
    'bentley-mulsanne': "Bentley_Mulsanne_–_Frontansicht_(5),_30._August_2011,_Düsseldorf.jpg",
    'rolls-wraith': "2019_Rolls-Royce_Wraith_V12_Automatic_6.6.jpg",
    'mercedes-amg-gt-black': "Festival_automobile_international_2015_-_Mercedes_AMG_GT_-_003.jpg",
    'mercedes-e63': "2019_Mercedes-Benz_E220d_SE_Automatic_2.0_Front.jpg",
    'audi-rs5': "Audi_A5_B10_DSC_7314.jpg",
    'audi-rsq8': "2018_Audi_Q8_S_Line_50_TDi_Quattro_3.0_Front.jpg",
    'alfa-giulia-qv': "Alfa_952_26.06.19_JM_(1)_(cropped).jpg",
    'alpine-a110-berlinette': "Renault_Alpine_A_110_(Sp).JPG",
    'mitsubishi-triton': "Mitsubishi_Triton_LC_2.4_GLS_2WD_Blade_Silver_Metallic_(cropped).jpg",
    'chery-tiggo': "Chery_Tiggo_7_II_014_(cropped).jpg",
    'mg-zs': "MG_ZS_(crossover,_second_generation)_DSC_8542.jpg",
    'renault-clio-2': "1998_Renault_Clio_Grande_1.2_Front.jpg",
    'renault-clio-4': "Renault_Clio_TCe_90_Luxe_(IV)_–_Frontansicht,_17._Mai_2013,_Münster.jpg",
    'ford-gt-2005': "Ford_GT_Carmel.jpg",
    'ford-gt-2017': "2018_Ford_GT.jpg",
    'mercedes-maybach-s': "Mercedes-Maybach_S_500_4MATIC_(X_222)_–_Frontansicht,_14._September_2015,_Münster.jpg",
    'ferrari-california~California': "Ferrari_California_-_Flickr_-_Alexandre_Prévot_(13)_(cropped).jpg",
    'ferrari-california~California T': "Ferrari_California_T_-_Mondial_de_l'Automobile_de_Paris_2014_-_003.jpg",
    'porsche-911-classic~964': "RM_Sotheby’s_2017_-_Porsche_911_Carrera_Cup_-_1991_-_001.jpg",
    'porsche-panamera~970': "Porsche_Panamera_4S_front_20100428.jpg",
    'porsche-panamera~971': "JAIA18_Porsche_Panamera_4_E-Hybrid_97ABE1_1.jpg",
    'porsche-panamera~976': "Porsche_972_IMG_9526.jpg",
    'porsche-cayenne~9PA': "Porsche_Cayenne_Turbo_front_20080527.jpg",
    'porsche-cayenne~92A': "Porsche_Cayenne_S_(92A)_–_Frontansicht,_10._Oktober_2011,_Wülfrath.jpg",
    'porsche-cayenne~9Y0': "2018_Porsche_Cayenne_V8_Turbo_Tiptronic_4.0_Front.jpg",
    'bentley-continental-gt~I': "Bentley_Continental_GT_-_Flickr_-_Alexandre_Prévot_(cropped).jpg",
    'bentley-continental-gt~II': "Bentley_Continental_GT_(II)_–_Frontansicht_(5),_30._August_2011,_Düsseldorf.jpg",
    'bentley-continental-gt~III': "2019_Bentley_Continental_GT_Coupe_6.0_Front.jpg",
    'bentley-continental-gt~IV': "Bentley_Continental_GT_(4th_gen.)_IMG_0556.jpg",
    'rolls-ghost~I': "Rolls-Royce_Ghost_(MSP16).jpg",
    'rolls-ghost~II': "Rolls-Royce_Ghost_II_Midnight_Sapphire_(8)_(cropped).jpg",
    'lotus-elise~S1': "Lotus_Elise_Series_1.jpg",
    'lotus-elise~S2': "(Series_2)_Lotus_Elise_(type_111)_version_SC_(SuperCharged)_2009_(cropped).jpg",
    'lotus-elise~S3': "Lotus_Elise_Sport_220,_Paris_Motor_Show_2018,_IMG_0277.jpg",
    'mercedes-g63~W463': "Mercedes-Benz_G500.jpg",
    'mercedes-g63~W463A': "Mercedes-Benz_G_350d_Genf_2019_1Y7A5114.jpg",
    'mercedes-sl~W113': "1969_Mercedes-Benz_280_SL_(W_113)_roadster_(2011-10-31)_01.jpg",
    'mercedes-sl~R107': "1978_Mercedes-Benz_350_SL_(R107)_roadster_(25009397464).jpg",
    'mercedes-sl~R232': "2022_Mercedes-AMG_SL_55.jpg",
    'bmw-m3~E36': "1998_BMW_M3_Coupe_3.2.jpg",
    'bmw-m3~E46': "BMW_E46_M3_Phoenix_Yellow_(1).jpg",
    'bmw-m3~E90/E92': "2008-2010_BMW_M3_(E90)_sedan_04.jpg",
    'bmw-m3~F80': "2017_BMW_M3_(F80)_sedan_(2018-08-31)_01.jpg",
    'bmw-m3~G80': "2021_BMW_M3_Competition_Automatic_3.0_Front.jpg",
    'bmw-m4~F82': "2016_BMW_M4_(UK)_front_view.jpg",
    'bmw-m4~G82': "BMW_M4_(G82)_1X7A0155.jpg",
    'bmw-m5~E28': "Techno-Classica_2018,_Essen_(IMG_8969)_(cropped).jpg",
    'bmw-m5~E34': "BMW_M5_(16249758041).jpg",
    'bmw-m5~E39': "BMW_M5_E39_twins_(cropped).jpg",
    'bmw-m5~E60': "2007_BMW_M5_E60.jpg",
    'bmw-m5~F10': "BMW_M5_F10_(8694398487).jpg",
    'bmw-m5~F90': "2018_BMW_M5_Automatic_4.4.jpg",
    'bmw-m5~G90': "BMW_M5_(G90)_MYLE_Festival_2025_DSC_9648.jpg",
    'audi-rs6~C5': "Blue_Audi_RS6_C5_sedan_fl.jpg",
    'audi-rs6~C6': "Audi_RS6_-_Flickr_-_Alexandre_Prévot_(9)_(cropped).jpg",
    'audi-rs6~C7': "2015_Audi_RS6_Avant_TFSi_Quattro_Automatic_4.0_Front.jpg",
    'audi-rs6~C8': "Audi_RS6_Avant_C8_IMG_0344.jpg",
    'nissan-skyline-gtr~R32': "Nissan_Skyline_R32_GT-R_001.jpg",
    'nissan-skyline-gtr~R33': "Nissan_Skyline_R33_GT-R_001.jpg",
    'nissan-skyline-gtr~R34': "Nissan_Skyline_R34_GT-R_Nür_001.jpg",
    'nissan-370z~Z34': "2012-2017_Nissan_Fairlady_Z_rear.jpg",
    'toyota-gr86~ZN6': "Toyota_GT86_–_Frontansicht,_17._September_2012,_Düsseldorf.jpg",
    'toyota-gr86~ZN8': "2023_Toyota_GR86_4_(2).jpg",
    'honda-civic-type-r~EK9': "1997_Honda_Civic_Type_R_(EK9),_front_left.jpg",
    'honda-civic-type-r~EP3': "Honda_Civic_Type_R_001.JPG",
    'honda-civic-type-r~FN2': "HONDA_CIVIC_TYPE-R_Japan_front_(2).JPG",
    'honda-civic-type-r~FK2': "2017_Honda_Civic_Type-R_I-VTEC_2.0.jpg",
    'honda-civic-type-r~FK8': "2018_Honda_Civic_GT_Type_R_VTEC_2.0_Front.jpg",
    'honda-civic-type-r~FL5': "2023_Honda_Civic_Type_R,_front_4.18.25.jpg",
    'honda-s2000~AP1': "Year_2000_Honda_S_2000_(9934080094).jpg",
    'honda-s2000~AP2': "HondaS2000-007.jpg",
    'mazda-rx7~FB': "1980_Mazda_RX-7_SE_Limited_(17888386539)_(cropped).jpg",
    'mazda-rx7~FC': "1988_Mazda_RX-7_GXL_in_Claret_Mica,_Front_Left,_09-10-2023.jpg",
    'mazda-rx7~FD': "Mazda-rx7-3rd-generation01.jpg",
    'subaru-impreza-sti~GD': "Subaru_Impreza_WRX_STI_-_Flickr_-_Alexandre_Prévot_(2)_(cropped).jpg",
    'subaru-impreza-sti~VA': "2015_Subaru_WRX_STi_Type_UK_Symetrica_2.5_Front.jpg",
    'mitsubishi-evo~I': "1992_Mitsubishi_Lancer_GSR_Evolution.jpg",
    'mitsubishi-evo~II': "Mitsubishi_E-CE9A_Lancer_GSR_Evolution_Ⅱ_(25081019285)_(cropped).jpg",
    'mitsubishi-evo~III': "1995_Mitsubishi_Lancer_Evolution_III_(2).jpg",
    'mitsubishi-evo~IV': "MITSUBISHI_LANCER_EVOLUTION_IV_HONG_KONG.jpg",
    'mitsubishi-evo~V': "Mitsubishi_Lancer_Evolution_V_(40158408922)_(cropped).jpg",
    'mitsubishi-evo~VI': "1999_Mitsubishi_Evo_VI_(2).jpg",
    'mitsubishi-evo~VII': "Mitsubishi_Lancer_Evolution_VII_GSR_in_Amethyst_Black,_front_right.jpg",
    'mitsubishi-evo~VIII': "2003_Mitsubishi_Lancer_Evolution_VIII_FQ-300_1_(cropped).jpg",
    'mitsubishi-evo~IX': "Mitsubishi-Lancer-Evolution.jpg",
    'ford-mustang~Fox': "Ford_Mustang_1979_at_Legendy_2019_in_Prague_(cropped).jpg",
    'ford-mustang~SN95': "94-98_Ford_Mustang_coupe.jpg",
    'ford-mustang~S197': "2005_Ford_Mustang_V6_Premium_Convertible.jpg",
    'chevrolet-camaro~6e gén.': "2019_Chevrolet_Camaro_base,_front_11.9.19.jpg",
    'dodge-challenger~1re gén.': "1970_Dodge_Challenger_RT_440_Magnum_(13440447413)_(cropped).jpg",
    'dodge-challenger~2e gén.': "1981_Dodge_Challenger_X,_front_left.jpg",
    'dodge-challenger~3e gén.': "2011_Dodge_Challenger_SRT8_(16129009418)_(cropped).jpg",
    'dodge-viper~VX I': "Dodge_Viper_(55242).jpg",
    'renault-twingo~I': "1997_Renault_Twingo_1.15.jpg",
    'renault-twingo~II': "Renault_Twingo_(II,_Facelift)_–_Frontansicht,_21._Juli_2012,_Heiligenhaus.jpg",
    'renault-twingo~III': "Renault_Twingo_(23033444306).jpg",
    'renault-megane~I': "Renault_Megane_front_20080104.jpg",
    'renault-megane~II': "Renault_Mégane_Stufenheck_1.6_16V_(II)_–_Frontansicht,_25._August_2013,_Düsseldorf.jpg",
    'renault-megane~III': "2010_Renault_Megane_in_Eclipse,_front_left,_06-08-2025.jpg",
    'renault-megane~IV': "Renault_Mégane_(IV)_–_f_26082025.jpg",
    'renault-captur~I': "Renault_Captur_Luxe_ENERGY_TCe_90_Start_&_Stop_eco²_–_Frontansicht,_10._Juli_2013,_Münster_(1).jpg",
    'renault-captur~II': "Renault_Captur_II_1X7A1982.jpg",
    'renault-kangoo~I': "Renault_Kangoo_I_front_20090121.jpg",
    'renault-kangoo~II': "Renault_Kangoo_front_20080415.jpg",
    'renault-kangoo~III': "Renault_Kangoo_III_1X7A1519.jpg",
    'renault-scenic~I': "Renault_Mégane_Scénic_I_Phase_I.JPG",
    'renault-scenic~II': "2004_Renault_Scenic_Privilege_16V_Automatic_1.6_Front.jpg",
    'renault-scenic~III': "Renault_Scénic_III_front_20100724.jpg",
    'renault-scenic~IV': "Renault_Scénic_(IV)_–_f_20102024.jpg",
    'renault-scenic~V': "Renault_Scénic_E-Tech_Electric_220_Long_Range_Techno_–_f_30062024.jpg",
    'peugeot-208~I': "Peugeot_208_95_VTi_Active_–_Frontansicht,_5._Mai_2012,_Düsseldorf.jpg",
    'peugeot-208~II': "2020_Peugeot_e-208_GT_Front.jpg",
    'peugeot-308~I': "2008_Peugeot_308_(T7)_XS_HDi_5-door_hatchback_(2015-07-03)_01.jpg",
    'peugeot-308~II': "Peugeot_308_82_VTi_Active_(II)_–_Frontansicht,_4._Januar_2014,_Düsseldorf.jpg",
    'peugeot-308~III': "2022_-_Peugeot_308_III_(C)_-_081.jpg",
    'peugeot-2008~I': "2015_Peugeot_2008_in_Bianca_White,_front_right,_06-08-2025.jpg",
    'peugeot-2008~II': "2020_Peugeot_2008_Allure_Front.jpg",
    'peugeot-3008~I': "Peugeot_3008_HDi_FAP_110_Allure_–_Frontansicht,_17._März_2012,_Ratingen.jpg",
    'peugeot-3008~II': "Peugeot_3008_BlueHDi_180_EAT8_GT_(II)_–_Frontansicht,_25._November_2018,_Düsseldorf.jpg",
    'peugeot-3008~III': "Peugeot_3008_Hybrid_136_e-DSC6_Allure_(III)_–_f_09022025.jpg",
    'peugeot-5008~I': "2014_Peugeot_5008_Allure_HDi_1.6_Front.jpg",
    'peugeot-5008~II': "2018_Peugeot_5008_Allure_Automatic_1.2_Front.jpg",
    'peugeot-5008~III': "Peugeot_5008_C_Leonberg_2024_IMG_0827.jpg",
    'peugeot-partner~I': "2000_Citroen_Berlingo_1.9_Front.jpg",
    'peugeot-partner~II': "Citroen_Berlingo_II_(2008)_front.jpg",
    'peugeot-partner~III': "Citroën_Berlingo_III_IMG_9227.jpg",
    'citroen-c1~I': "2008_Citroen_C1_Rhythm_1.0_Front.jpg",
    'citroen-c1~II': "2016_Citroen_C1_Flair_PureTech_-_1200cc_1.2_(82PS)_Petrol_-_Blue_Lagoon_-_04-2024,_Front.jpg",
    'citroen-c3~I': "2003_Citroën_C3_Exclusive_hatchback_(2016-01-04)_01.jpg",
    'citroen-c3~II': "2011_Citroen_C3_Connexion_1.4_Front.jpg",
    'citroen-c3~III': "2019_Citroën_C3_in_Cumulus_Grey,_front_left,_06-08-2025.jpg",
    'citroen-c3~IV': "Citroën_C3_Turbo_100_You_(IV)_–_f_01062025.jpg",
    'citroen-c4~I': "2006_Citroen_C4_SX_1.6_Front.jpg",
    'citroen-c4~II': "Citroën_C4_HDi_110_Tendance_(II)_–_Frontansicht_(1),_11._April_2011,_Düsseldorf.jpg",
    'citroen-c4~III': "Citroen_C4_(2020)_IMG_4202.jpg",
    'citroen-c4-picasso~I': "2009_Citroen_C4_Picasso_5_Exclusive_HDi_S-A_2.0_Front.jpg",
    'citroen-c4-picasso~II': "Citroën_C4-Picasso_Mk2_in_Limburg.jpg",
    'citroen-berlingo~I': "2000_Citroen_Berlingo_1.9_Front.jpg",
    'citroen-berlingo~II': "Citroen_Berlingo_II_(2008)_front.jpg",
    'citroen-berlingo~III': "Citroën_Berlingo_III_IMG_9227.jpg",
    'dacia-sandero~I': "Dacia_Sandero_1.4_MPI_2008.jpg",
    'dacia-sandero~II': "Dacia_Sandero_TCe_90_eco²_Lauréate_(II)_–_Frontansicht,_21._April_2013,_Münster.jpg",
    'dacia-sandero~III': "Dacia_Sandero_III_IMG_4216.jpg",
    'dacia-duster~I': "Dacia_Duster_1.5_dCi_front_20100928.jpg",
    'dacia-duster~II': "2018_Dacia_Duster.jpg",
    'dacia-duster~III': "Dacia_Duster_III_IMG_8973.jpg",
    'dacia-logan~I': "Dacia_Logan_front_20070611.jpg",
    'dacia-logan~II': "Dacia_Logan_2012–2017_(front).jpg",
    'dacia-logan~III': "2021_Dacia_Logan_III_(front).jpg",
    'vw-golf~Mk8': "2020_Volkswagen_Golf_Style_ETSi_S-A_1.5_Front.jpg",
    'vw-tiguan~I': "VW_Tiguan_Sport_&_Style_2.0_TDI_4MOTION_Team_–_Frontansicht,_12._Juni_2011,_Düsseldorf.jpg",
    'vw-tiguan~II': "VW_Tiguan_2.0_TSI_BlueMotion_Technology_4MOTION_Sound_(II)_–_Frontansicht,_24._Dezember_2017,_Düsseldorf.jpg",
    'vw-tiguan~III': "Volkswagen_Tiguan_III_DSC_7193_(cropped).jpg",
    'toyota-yaris~I': "2000_Toyota_Yaris_GS_1.0_Front.jpg",
    'toyota-yaris~II': "2008_Toyota_Yaris_TR_1.3_Front.jpg",
    'toyota-yaris~III': "Toyota_Yaris_(XP130)_–_Frontansicht,_21._Juli_2012,_Heiligenhaus_(cropped).jpg",
    'toyota-yaris~IV': "Toyota_Yaris_Hybrid_(XP210)_1X7A0353.jpg",
    'toyota-rav4~XA10': "1996_Toyota_RAV4_in_Purple_Storm_Metallic,_front_right,_07-06-2026.jpg",
    'toyota-rav4~XA20': "2001-2003_Toyota_RAV4_L_--_03-16-2012.JPG",
    'toyota-rav4~XA30': "2008_Toyota_RAV4_XTR_D4-D_2.2_Front.jpg",
    'toyota-rav4~XA40': "2013_Toyota_RAV4_XLE_AWD_front_left.jpg",
    'toyota-rav4~XA50': "2019_Toyota_RAV4_LE_2.5L_front_4.14.19.jpg",
    'ford-focus~Mk2': "Ford_Focus_front_20080108.jpg",
    'ford-kuga~I': "2012_Ford_Kuga_(TE)_Trend_AWD_wagon_(2018-08-31)_01.jpg",
    'ford-kuga~II': "2016_Ford_Kuga_(TF_II_MY16)_Titanium_TDCi_wagon_(2018-11-22)_01.jpg",
    'ford-kuga~III': "Ford_Kuga_(third_generation)_PHEV_IMG_3320.jpg",
    'opel-corsa~A': "Opel_Corsa_A_front_20080131.jpg",
    'opel-corsa~B': "Opel_Corsa_B_WorldCup_Facelift.JPG",
    'opel-corsa~C': "Opel_Corsa_C_1.2_Elegance_front_20100912.jpg",
    'opel-corsa~D': "2006-2014_Opel_Corsa_D_Front.jpg",
    'opel-corsa~E': "2016_Opel_Corsa_1.4_5-door_in_Argon_Silver,_front_left.jpg",
    'opel-corsa~F': "Opel_Corsa_F_IMG_5816_(2).jpg",
    'opel-astra~F': "1994_Opel_Astra_1.6i.jpg",
    'opel-astra~G': "Opel_Astra_1.6_Selection_(G)_–_Frontansicht,_21._Juni_2011,_Heiligenhaus.jpg",
    'opel-astra~H': "Opel_Astra_H_1.6_Twinport_front_20100509.jpg",
    'opel-astra~K': "Opel_Astra_Sports_Tourer_1.6_BiTurbo_CDTI_ecoFLEX_Innovation_(K)_–_Heckansicht,_28._September_2016,_Düsseldorf.jpg",
    'opel-astra~L': "Opel_Astra_L_1X7A6738.jpg",
    'fiat-panda~I': "Fiat_Panda_front_20071205.jpg",
    'fiat-panda~II': "2004_Fiat_Panda_Dynamic_1.2_Front.jpg",
    'fiat-panda~III': "2012_Fiat_Panda_Easy_1.2_Front.jpg",
    'fiat-punto~I': "1998_Fiat_Punto_SX_Selecta_1.2_Front.jpg",
    'fiat-punto~II': "2000_Fiat_Punto_1.2_Front.jpg",
    'fiat-punto~III': "2006_Fiat_Grande_Punto_Sporting_T-J_1.4_Front.jpg",
    'seat-ibiza~I': "Seat_Ibiza_première_génération_-_Mondial_de_l'Automobile_de_Paris_2014_-_004.jpg",
    'seat-ibiza~II': "Seat_Ibiza_II_6K_1391cc_registered_August_1995_(cropped).jpg",
    'seat-ibiza~III': "2004_SEAT_Ibiza_SX_1.2_Front.jpg",
    'seat-ibiza~IV': "2011_SEAT_Ibiza_SE_Copa_1.4_Front.jpg",
    'seat-ibiza~V': "Seat_Ibiza_6F_IMG_3967.jpg",
    'seat-leon~I': "Seat_Leon_front_20080809.jpg",
    'seat-leon~II': "2008_SEAT_Leon_Reference_1.6_Front.jpg",
    'seat-leon~III': "Seat_Leon_1.4_TSI_Start&Stop_Style_(III)_–_Frontansicht,_10._August_2013,_Ratingen.jpg",
    'seat-leon~IV': "SEAT_Leon_Mk4_IMG_4159.jpg",
    'skoda-octavia~I': "Skoda_Octavia_I_front_20080213.jpg",
    'skoda-octavia~II': "Skoda_Octavia_II_front_20100923.jpg",
    'skoda-octavia~III': "2015_Škoda_Octavia_in_Brilliant_Silver_Metallic,_front_right,_06-05-2025.jpg",
    'skoda-octavia~IV': "2023_Skoda_Octavia_SE_Technology_TSi_e-Tec_MHEV_SA_Estate_1.0_Rear.jpg",
    'skoda-fabia~I': "Skoda_Fabia_vRS_(7914423470)_(cropped).jpg",
    'skoda-fabia~II': "Skoda_Fabia_front_20080612.jpg",
    'skoda-fabia~III': "2018_Skoda_Fabia_SE_MPi_1.0.jpg",
    'skoda-fabia~IV': "Skoda_Fabia_IV_IMG_5307.jpg",
    'kia-sportage~I': "Kia_Sportage_AWD_NB-Ⅶ_Purplish_Blue_(5).jpg",
    'kia-sportage~II': "Kia_Sportage_front_20091003.jpg",
    'kia-sportage~III': "2013_Kia_Sportage_1_1.6_Front.jpg",
    'kia-sportage~IV': "2018_Kia_Sportage_GT-Line_S_CRDi_Automatic_2.0_Front.jpg",
    'kia-sportage~V': "2022_Kia_Sportage_GT-Line_ISG_HEV_Automatic_1.6_Front.jpg",
    'kia-picanto~I': "2004_Kia_Picanto_LX_1.1_Front.jpg",
    'kia-picanto~II': "Kia_Picanto_Fünftürer_Vision_1.0_CVVT_Schneeweiß.JPG",
    'kia-picanto~III': "2021_KIA_Picanto_1_DPi_-_998cc_1.0_(66PS)_Petrol_-_Blue_Breeze_-_03-2024,_Front.jpg",
    'hyundai-tucson~I': "Hyundai_Tucson_2.0_CRDi_(JM)_–_Frontansicht,_14._März_2011,_Wülfrath.jpg",
    'hyundai-tucson~ix35': "2010_Hyundai_ix35_(LM)_Elite_wagon_02.jpg",
    'hyundai-tucson~III': "Hyundai_Tucson_2.0_CRDi_4WD_Premium_(III)_–_Frontansicht,_5._September_2015,_Düsseldorf_(colour_corrected).jpg",
    'hyundai-tucson~IV': "Hyundai_Tucscon_1.6_T-GDI_Hybrid_Prime_(IV)_–_f_25042024.jpg",
    'hyundai-i20~I': "Hyundai_i20_1.2_Classic_–_Frontansicht_(1),_21._Juni_2011,_Heiligenhaus.jpg",
    'hyundai-i20~II': "2018_Hyundai_i20_SE_MPi_1.2_Front.jpg",
    'hyundai-i20~III': "Hyundai_i20_(BC3)_IMG_4109.jpg",
    'nissan-qashqai~J10': "2007_Nissan_Qashqai_Visia_DCi_2WD_1.5_Front.jpg",
    'nissan-qashqai~J11': "2015_Nissan_Qashqai_Acenta_dCi_-_1461cc_1.5_(110PS)_Diesel_-_White_-_04-2024,_Front.jpg",
    'nissan-qashqai~J12': "Nissan_Qashqai_(III)_–_f_11102025.jpg",
    'nissan-micra~K10': "Nissan_Micra_1982_Cambridge.jpg",
    'nissan-micra~K11': "1995_Nissan_Micra_L_1.0_Front.jpg",
    'nissan-micra~K12': "Nissan_March_K12_005_(cropped).JPG",
    'nissan-micra~K13': "2012_Nissan_Micra_(K13_MY12)_ST_hatchback_(2015-07-03)_01.jpg",
    'nissan-micra~K14': "2017_Nissan_Micra_N-Connecta_IG-T_900cc_Front_(1).jpg",
    'nissan-juke~F15': "2013_Nissan_Juke_Tekna_1.6.jpg",
    'nissan-juke~F16': "2020_Nissan_Juke_N-Connecta_DiG-T_S-A_1.0_Front.jpg",
    'mini-cooper~R50': "2003_Mini_Cooper_Automatic_1.6_Front.jpg",
    'mini-cooper~R56': "2013_Mini_Cooper_in_Kite_Blue_Metallic,_front_right.jpg",
    'mini-cooper~F66': "Mini_Hatch_(F66)_IMG_8786.jpg",
    'smart-fortwo~W450': "Smart_City-Coupé_passion_front.jpg",
    'smart-fortwo~W451': "2008_Smart_ForTwo_Passion_convertible_--_04-22-2011_2.jpg",
    'smart-fortwo~W453': "Smart_Fortwo_Coupé_Prime_(C_453)_–_Frontansicht,_16._Juni_2015,_Düsseldorf.jpg",
    'mercedes-classe-a~W168': "Mercedes_A_160_Elegance_(W168)_front_20090926.jpg",
    'mercedes-classe-a~W169': "Mercedes-Benz_A_180_CDI_Elegance_(W_169)_–_Frontansicht_(1),_30._März_2011,_Wülfrath.jpg",
    'mercedes-classe-e~W124': "94-95_Mercedes-Benz_E-Class_sedan.jpg",
    'mercedes-classe-e~W214': "Mercedes-Benz_E_200_d_AMG_Line_(W_214)_–_f_05072025.jpg",
    'mercedes-classe-s~W116': "1979_Mercedes-Benz_280_SEL_(V_116)_sedan_(2015-07-09)_01.jpg",
    'mercedes-classe-s~W126': "1987-1991_Mercedes-Benz_300_SEL_(V_126)_sedan_(2010-04-03)_02.jpg",
    'audi-a3~8L': "1998_Audi_A3_Automatic_1.6_Front.jpg",
    'audi-a3~8P': "2008_Audi_A3_Sport_TDi_1.9_Front.jpg",
    'audi-a3~8V': "Audi_A3_Sportback_1.6_TDI_Ambition_(8V)_–_Frontansicht,_6._April_2014,_Düsseldorf.jpg",
    'audi-a3~8Y': "Audi_A3_8Y_40_TFSI_e_IMG_3837.jpg",
    'audi-a4~B5': "1996_Audi_A4_SE_1.8_Front_(1).jpg",
    'audi-a4~B6': "Audi_A4_B6_Avant_black.JPG",
    'audi-a4~B7': "2005_Audi_A4_T_S_Line_1.8_Front.jpg",
    'audi-a4~B8': "2009_Audi_A4_(8K_MY10)_2.0_TDI_sedan_(2015-07-09)_01.jpg",
    'audi-a4~B9': "2017_Audi_A4_(8W)_sport_quattro_sedan_(2018-10-19)_01.jpg",
    'toyota-prius~XW60': "Toyota_Prius_(XW60)_Plug-in_Hybrid_IMG_9905.jpg",
    'honda-jazz~III': "2017_Honda_Jazz_EX_Navi_i-VTEC_CVT_1.3_Front.jpg",
    'honda-jazz~IV': "2020_Honda_Jazz_SE_i-MMD_CVT_1.5_Front.jpg",
    'nissan-note~E11': "2005_Nissan_Note_01.jpg",
    'nissan-note~E12': "Nissan_Note_(E12)_IMG_0338.jpg",
    'nissan-note~E13': "Nissan_Note_e-POWER_(E13),_2021,_front-left.jpg",
    'suzuki-jimny~JB43': "Suzuki_Jimny_JB23_003.JPG",
    'suzuki-jimny~JB74': "2021-2024_Suzuki_Jimny_XL.jpg",
    'hyundai-i30~I': "Hyundai_i30_Premium_CRDi_-_Flickr_-_mick_-_Lumix(1).jpg",
    'hyundai-i30~II': "2014_Hyundai_i30_(GD2_MY14)_Trophy_5-door_hatchback_(2015-05-29)_01_(cropped).jpg",
    'hyundai-i30~III': "2017_Hyundai_i30_SE_T-GDi_-_998cc_1.0_(120PS)_Petrol_-_Ara_Blue_-_10-2024,_Front.jpg",
    'mazda-cx5~KE': "Mazda_CX-5_2.0_SKYACTIV-G_AWD_Sports-Line_–_Frontansicht,_3._September_2012,_Düsseldorf.jpg",
    'mazda-cx5~KF': "2020-2021_Mazda_CX-5_XD_AWD.jpg",
    'mazda-3~BK': "2003-2006_Mazda_Axela_Sport_(cropped).jpg",
    'mazda-3~BL': "2009_Mazda3_Sport_2.0_Front.jpg",
    'mazda-3~BM': "2014_Mazda3_(BM)_SKYACTIV_hatchback_(2014-03-15)_01.jpg",
    'mazda-3~BP': "2019_Mazda3_SE-L_2.0_Front.jpg",
    'vw-passat~B9': "Volkswagen_Passat_Variant_B9_IMG_1218.jpg",
    'landrover-evoque~L538': "2011_Land_Rover_Range_Rover_Evoque_Pure_SD4_2.2_Front.jpg",
    'landrover-evoque~L551': "2023_Range_Rover_Evoque_(L551)_IMG_3588.jpg",
    'porsche-911-classic~F': "Porsche_911E_ca_1969.jpg",
    'porsche-911-classic~G': "1976_Porsche_930_Turbo,_Emerald_Green_met,_front_left.jpg",
    'porsche-911-classic~993': "Porsche_911_Turbo_S_(1998)_in_the_Porsche-Museum_(2009)_1X7A0365.jpg",
    'porsche-cayman~987': "2007_Porsche_Cayman_S_3.4.jpg",
    'porsche-cayman~981': "Porsche_Cayman_GT4_(29329465566)_(cropped).jpg",
    'aston-vantage~V8 Vantage': "2013_Aston_Martin_V12_Vantage_S_Automatic_5.9.jpg",
    'nissan-370z~Z33': "2004_Nissan_350Z_3.5_Front.jpg",
    'subaru-impreza-sti~GC8': "1994_Subaru_Impreza_Sportswagon_(GF6)_GX_AWD_(2015-07-09)_01.jpg",
    'subaru-impreza-sti~GR/GV': "3rd_generation_Subaru_Impreza_WRX_STI.jpg",
    'opel-astra~J': "Opel_Astra_Design_Edition_(J)_–_Frontansicht_(1),_14._August_2011,_Heiligenhaus.jpg",
    'mini-cooper~F56': "2015_MINI_Cooper_Hardtop_2_door_--_NHTSA_test_9062_-_front.jpg",
  };
  for (const c of CARS) {
    if (IMG[c.id]) c.img = IMG[c.id];
    for (const g of c.gens || []) if (IMG[`${c.id}~${g.code}`]) g.img = IMG[`${c.id}~${g.code}`];
  }

  // ---------- Index de recherche ----------
  const key = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '');
  const brandIndex = {};
  for (const [k, [name, , aliases]] of Object.entries(BRANDS)) for (const a of [k, key(name), ...aliases]) brandIndex[a] = k;
  const index = (c) => {
    const b = BRANDS[c.brand];
    c.brandName = b[0];
    c.country = b[1];
    c.name = `${b[0]} ${c.model}`;
    c.keys = [...new Set([key(c.model), ...c.alias.map(key)])].filter(Boolean);
    return c;
  };
  for (const c of CARS) index(c);

  // Modèle ajouté par l'IA (voiture hors catalogue reconnue par Gemini) : il rejoint le catalogue du joueur.
  // def = { id, brand (clé), brandName, country, model, cat, rarity, years }
  function addCar(def) {
    const have = CARS.find((c) => c.id === def.id);
    if (have) return have;
    if (!BRANDS[def.brand]) {
      BRANDS[def.brand] = [def.brandName || def.brand, def.country || '', []];
      brandIndex[def.brand] = def.brand;
      const k2 = key(def.brandName);
      if (k2 && !brandIndex[k2]) brandIndex[k2] = def.brand;
    }
    const c = { id: def.id, brand: def.brand, model: def.model, alias: [], cat: CATEGORIES[def.cat] ? def.cat : 'daily', rarity: def.rarity, years: def.years || '', ai: true };
    CARS.push(index(c));
    return c;
  }

  // ---------- Fiches techniques vérifiées (clé = marque + modèle normalisés) ----------
  // Chaque fiche vaut pour une génération (années de début from–to) ; valeurs reprises des sources citées, rien d'estimé
  const SPECS = {
    audiq7: [{
      from: 2015, to: 2026, gen: '4M',
      rows: [
        ['Génération', '4M · 2015–2026 · restylages 2020 et 2024'],
        ['Plateforme', 'Volkswagen Group MLB Evo (Touareg III, Cayenne III, Bentayga, Urus, Q8)'],
        ['Moteurs', '45 TDI · V6 3.0 diesel · 231 ch · 500 Nm\n50 TDI · V6 3.0 diesel · 286 ch · 600 Nm\n55 TFSI · V6 3.0 essence · 340 ch · 450 Nm\n55 TFSI e · V6 3.0 hybride rechargeable · 381 ch\n60 TFSI e · V6 3.0 hybride rechargeable · 456 ch\nSQ7 TFSI · V8 4.0 biturbo essence · 507 ch · 770 Nm'],
        ['0 à 100 km/h', '7,1 s (45 TDI) à 4,3 s (SQ7 TFSI)'],
        ['Boîte de vitesses', 'automatique 8 rapports (ZF 8HP), quattro'],
        ['Dimensions', '5 052 × 1 968 × 1 741 mm · empattement 2 994 mm'],
        ['Poids', '1 910 à 2 445 kg'],
        ['Prix neuf', 'France, 2024 : dès 89 500 € (50 TDI S line) · SQ7 : 130 500 €'],
      ],
      src: [['Wikipédia (en) : Audi Q7', 'https://en.wikipedia.org/wiki/Audi_Q7#Second_generation_(Typ_4M;_2015)'], ["L'argus : Audi Q7 2024", 'https://www.largus.fr/actualite-automobile/audi-q7-2024-quoi-de-neuf-pour-le-suv-restyle-30031889.html']],
    }],
  };
  // Fiche d'une voiture : par id du catalogue ou par marque + modèle, puis par année de début
  function specOf(c, gen) {
    const list = SPECS[c.id] || SPECS[key(`${(BRANDS[c.brand] || [c.brand])[0]} ${c.model}`)];
    if (!list) return null;
    const y = parseInt(String((gen && gen.years) || c.years || '').match(/\d{4}/), 10);
    return list.find((s) => (gen && s.gen === gen.code) || (y >= s.from && y <= s.to)) || (list.length === 1 && !y ? list[0] : null);
  }

  root.CARDEX = { BRANDS, CATEGORIES, CARS, key, brandIndex, addCar, specOf };
  if (typeof module !== 'undefined') module.exports = root.CARDEX;
})(typeof window !== 'undefined' ? window : globalThis);
