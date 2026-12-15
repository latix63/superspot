// =====================================================================
//  SUPERSPOT MONUMENTS — liste des monuments
//  lat/lng : centre du monument ; r : distance maximale d'une photo valable (m) ;
//  w / h : largeur et hauteur approximatives (m), pour savoir s'il est dans le cadre.
//  story : petit bout d'histoire ; hints : 3 indices, du plus vague au plus précis.
//  Textes en français et en anglais ; les autres langues affichent l'anglais.
// =====================================================================
(function (root) {
  const MONUMENTS = [
    {
      id: 'eiffel', cc: 'fr', lat: 48.85826, lng: 2.29451, r: 900, w: 125, h: 330,
      name: { fr: 'Tour Eiffel', en: 'Eiffel Tower' }, city: { fr: 'Paris', en: 'Paris' },
      story: {
        fr: 'Construite en deux ans pour l\'Exposition universelle de 1889, elle devait être démontée au bout de vingt ans. Les antennes de radio l\'ont sauvée : elle est restée la plus haute construction du monde jusqu\'en 1930.',
        en: 'Built in two years for the 1889 World\'s Fair, it was meant to be taken down after twenty years. Radio antennas saved it, and it remained the tallest structure in the world until 1930.',
      },
      hints: {
        fr: ['Elle se dresse sur la rive gauche de la Seine, à l\'ouest de la ville.', 'Elle domine un long jardin rectangulaire, avec une école militaire à l\'autre bout.', 'Cherche le pont d\'Iéna, face au Trocadéro.'],
        en: ['It rises on the Left Bank of the Seine, in the west of the city.', 'It overlooks a long rectangular park with a military school at the far end.', 'Look for the Pont d\'Iéna, facing the Trocadéro.'],
      },
    },
    {
      id: 'arc-triomphe', cc: 'fr', lat: 48.87378, lng: 2.29504, r: 450, w: 45, h: 50,
      name: { fr: 'Arc de Triomphe', en: 'Arc de Triomphe' }, city: { fr: 'Paris', en: 'Paris' },
      story: {
        fr: 'Napoléon l\'a commandé en 1806 après Austerlitz, mais il n\'a été achevé qu\'en 1836, bien après sa chute. Sous sa voûte brûle la flamme du Soldat inconnu, ravivée chaque soir depuis 1923.',
        en: 'Napoleon ordered it in 1806 after Austerlitz, but it was only finished in 1836, long after his fall. The flame of the Unknown Soldier, rekindled every evening since 1923, burns beneath its vault.',
      },
      hints: {
        fr: ['Il trône au sommet de la plus célèbre avenue de Paris.', 'Douze avenues partent en étoile de la place qui l\'entoure.', 'Place Charles-de-Gaulle, en haut des Champs-Élysées.'],
        en: ['It stands at the top of the most famous avenue in Paris.', 'Twelve avenues radiate like a star from the square around it.', 'Place Charles-de-Gaulle, at the top of the Champs-Élysées.'],
      },
    },
    {
      id: 'sacre-coeur', cc: 'fr', lat: 48.88671, lng: 2.34310, r: 600, w: 60, h: 130,
      name: { fr: 'Basilique du Sacré-Cœur', en: 'Sacré-Cœur Basilica' }, city: { fr: 'Paris', en: 'Paris' },
      story: {
        fr: 'Sa pierre de travertin blanchit toute seule à la pluie : elle sécrète du calcaire. La basilique coiffe la butte la plus haute de Paris, ancien repaire de peintres et de moulins.',
        en: 'Its travertine stone whitens by itself in the rain because it releases calcite. The basilica crowns the highest hill in Paris, once home to painters and windmills.',
      },
      hints: {
        fr: ['Elle est au nord de la ville, tout en haut d\'une colline.', 'Il faut monter : c\'est le quartier des artistes et de la place du Tertre.', 'Montmartre, au-dessus du square Louise-Michel.'],
        en: ['It is in the north of the city, at the very top of a hill.', 'You will have to climb: this is the artists\' quarter around Place du Tertre.', 'Montmartre, above the Square Louise-Michel.'],
      },
    },
    {
      id: 'notre-dame', cc: 'fr', lat: 48.85297, lng: 2.34989, r: 450, w: 50, h: 69,
      name: { fr: 'Cathédrale Notre-Dame', en: 'Notre-Dame Cathedral' }, city: { fr: 'Paris', en: 'Paris' },
      story: {
        fr: 'Commencée en 1163, elle a mis près de deux siècles à sortir de terre. Ravagée par un incendie en 2019, elle a rouvert ses portes en décembre 2024 avec une flèche reconstruite à l\'identique.',
        en: 'Started in 1163, it took nearly two centuries to build. Ravaged by fire in 2019, it reopened in December 2024 with a spire rebuilt exactly as before.',
      },
      hints: {
        fr: ['Elle est en plein centre, sur une île au milieu de la Seine.', 'Le point zéro des routes de France est gravé sur son parvis.', 'Île de la Cité, à l\'est du Pont-Neuf.'],
        en: ['It is right in the center, on an island in the Seine.', 'Point zero of all French roads is set in the square in front of it.', 'Île de la Cité, east of the Pont Neuf.'],
      },
    },
    {
      id: 'colosseum', cc: 'it', lat: 41.89021, lng: 12.49223, r: 450, w: 188, h: 48,
      name: { fr: 'Colisée', en: 'Colosseum' }, city: { fr: 'Rome', en: 'Rome' },
      story: {
        fr: 'Inauguré en l\'an 80 par l\'empereur Titus avec cent jours de jeux, il pouvait accueillir 50 000 spectateurs. On pouvait même le couvrir d\'une immense toile tendue par des marins.',
        en: 'Opened in the year 80 by Emperor Titus with a hundred days of games, it held 50,000 spectators. It could even be covered by a huge awning worked by sailors.',
      },
      hints: {
        fr: ['Il se trouve au sud-est du centre historique, près des ruines antiques.', 'Une grande avenue le relie à la place de Venise en longeant les forums.', 'Au bout de la via dei Fori Imperiali, près de l\'arc de Constantin.'],
        en: ['It is south-east of the historic center, near the ancient ruins.', 'A wide avenue links it to Piazza Venezia along the forums.', 'At the end of Via dei Fori Imperiali, near the Arch of Constantine.'],
      },
    },
    {
      id: 'trevi', cc: 'it', lat: 41.90093, lng: 12.48331, r: 70, w: 50, h: 26,
      name: { fr: 'Fontaine de Trevi', en: 'Trevi Fountain' }, city: { fr: 'Rome', en: 'Rome' },
      story: {
        fr: 'Elle est alimentée par un aqueduc construit en 19 av. J.-C. Chaque année, environ 1,5 million d\'euros de pièces y sont jetés, puis reversés aux plus démunis.',
        en: 'It is fed by an aqueduct built in 19 BC. Every year about 1.5 million euros in coins are thrown in, then given to people in need.',
      },
      hints: {
        fr: ['Elle se cache dans les ruelles du centre, entre le Panthéon et le Quirinal.', 'Elle est adossée à un palais et occupe presque toute une petite place.', 'Piazza di Trevi, tout près de la via del Corso.'],
        en: ['It hides in the narrow streets of the center, between the Pantheon and the Quirinal.', 'It is built against a palace and fills almost all of a small square.', 'Piazza di Trevi, very close to Via del Corso.'],
      },
    },
    {
      id: 'pisa', cc: 'it', lat: 43.72298, lng: 10.39659, r: 350, w: 16, h: 56,
      name: { fr: 'Tour de Pise', en: 'Leaning Tower of Pisa' }, city: { fr: 'Pise', en: 'Pisa' },
      story: {
        fr: 'Elle a commencé à pencher dès 1178, pendant la construction du deuxième étage, à cause d\'un sol trop mou. Des travaux l\'ont redressée de 44 cm entre 1990 et 2001.',
        en: 'It started to lean in 1178, while the second floor was being built, because the ground was too soft. Works straightened it by 44 cm between 1990 and 2001.',
      },
      hints: {
        fr: ['Elle est au nord-ouest de la vieille ville, contre les remparts.', 'Elle partage une grande pelouse avec une cathédrale et un baptistère.', 'Piazza dei Miracoli.'],
        en: ['It is in the north-west of the old town, against the city walls.', 'It shares a large lawn with a cathedral and a baptistery.', 'Piazza dei Miracoli.'],
      },
    },
    {
      id: 'duomo-florence', cc: 'it', lat: 43.77310, lng: 11.25596, r: 400, w: 90, h: 114,
      name: { fr: 'Dôme de Florence', en: 'Florence Cathedral' }, city: { fr: 'Florence', en: 'Florence' },
      story: {
        fr: 'Pendant plus d\'un siècle, personne ne savait comment couvrir son immense trou. Brunelleschi a relevé le défi en 1420 avec une coupole en briques montée sans échafaudage au sol.',
        en: 'For over a century nobody knew how to cover its huge opening. Brunelleschi took up the challenge in 1420 with a brick dome built without scaffolding from the ground.',
      },
      hints: {
        fr: ['Elle est au cœur de la ville, au nord du fleuve Arno.', 'Sa coupole rouge dépasse tous les toits ; un campanile se dresse à côté.', 'Piazza del Duomo.'],
        en: ['It is in the heart of the city, north of the Arno river.', 'Its red dome rises above every roof, with a bell tower beside it.', 'Piazza del Duomo.'],
      },
    },
    {
      id: 'duomo-milan', cc: 'it', lat: 45.46420, lng: 9.19190, r: 350, w: 93, h: 108,
      name: { fr: 'Cathédrale de Milan', en: 'Milan Cathedral' }, city: { fr: 'Milan', en: 'Milan' },
      story: {
        fr: 'Il a fallu près de six siècles pour la terminer. Ses toits sont hérissés de 135 flèches et plus de 3 000 statues ; la plus haute porte une Vierge dorée, la Madonnina.',
        en: 'It took almost six centuries to finish. Its roofs bristle with 135 spires and over 3,000 statues; the tallest carries a golden Virgin, the Madonnina.',
      },
      hints: {
        fr: ['Elle est en plein centre, là où convergent les rues commerçantes.', 'Une galerie couverte de verre s\'ouvre sur la même place.', 'Piazza del Duomo, à côté de la galerie Victor-Emmanuel-II.'],
        en: ['It is right in the center, where the shopping streets meet.', 'A glass-roofed arcade opens onto the same square.', 'Piazza del Duomo, next to the Galleria Vittorio Emanuele II.'],
      },
    },
    {
      id: 'sagrada', cc: 'es', lat: 41.40363, lng: 2.17436, r: 700, w: 90, h: 172,
      name: { fr: 'Sagrada Família', en: 'Sagrada Família' }, city: { fr: 'Barcelone', en: 'Barcelona' },
      story: {
        fr: 'Gaudí y a consacré 43 ans de sa vie, et le chantier, financé par les dons et les visiteurs, dure depuis 1882. Sa tour de Jésus, 172,5 m, en fait l\'église la plus haute du monde.',
        en: 'Gaudí devoted 43 years of his life to it, and the work, funded by donations and visitors, has been going on since 1882. Its tower of Jesus, 172.5 m, makes it the tallest church in the world.',
      },
      hints: {
        fr: ['Elle se trouve dans le quartier quadrillé de l\'Eixample, au nord de la vieille ville.', 'Ses tours ressemblent à des épis ou à des châteaux de sable ; des grues l\'entourent.', 'Entre la carrer de Mallorca et la carrer de Provença, à côté d\'un petit étang.'],
        en: ['It stands in the grid-shaped Eixample district, north of the old town.', 'Its towers look like ears of corn or sandcastles, often with cranes around.', 'Between Carrer de Mallorca and Carrer de Provença, next to a small pond.'],
      },
    },
    {
      id: 'big-ben', cc: 'gb', lat: 51.50073, lng: -0.12463, r: 600, w: 12, h: 96,
      name: { fr: 'Big Ben', en: 'Big Ben' }, city: { fr: 'Londres', en: 'London' },
      story: {
        fr: 'Big Ben, c\'est en réalité le nom de la cloche de 13,7 tonnes ; la tour s\'appelle Elizabeth Tower depuis 2012. Son horloge est réglée en ajoutant ou retirant de vieux pennies sur le balancier.',
        en: 'Big Ben is really the name of the 13.7-tonne bell; the tower has been called the Elizabeth Tower since 2012. Its clock is adjusted by adding or removing old pennies on the pendulum.',
      },
      hints: {
        fr: ['Elle est au bord de la Tamise, au cœur du pouvoir politique.', 'Elle se dresse au bout d\'un palais gothique où siège le Parlement.', 'Au pied du pont de Westminster.'],
        en: ['It stands on the Thames, at the heart of political power.', 'It rises at the end of a Gothic palace where Parliament sits.', 'At the foot of Westminster Bridge.'],
      },
    },
    {
      id: 'tower-bridge', cc: 'gb', lat: 51.50546, lng: -0.07536, r: 800, w: 244, h: 65,
      name: { fr: 'Tower Bridge', en: 'Tower Bridge' }, city: { fr: 'Londres', en: 'London' },
      story: {
        fr: 'Ses deux tabliers se lèvent encore environ 800 fois par an pour laisser passer les bateaux. En 1952, un bus à impériale a sauté par-dessus l\'ouverture quand le pont a commencé à se lever !',
        en: 'Its two bascules still rise about 800 times a year to let ships through. In 1952 a double-decker bus jumped the gap when the bridge started to open!',
      },
      hints: {
        fr: ['C\'est un pont sur la Tamise, à l\'est de la City.', 'Il est tout près d\'une forteresse médiévale qui garde les joyaux de la Couronne.', 'À côté de la Tour de Londres.'],
        en: ['It is a bridge over the Thames, east of the City.', 'It stands right next to a medieval fortress holding the Crown Jewels.', 'Next to the Tower of London.'],
      },
    },
    {
      id: 'brandenburg', cc: 'de', lat: 52.51627, lng: 13.37770, r: 400, w: 65, h: 26,
      name: { fr: 'Porte de Brandebourg', en: 'Brandenburg Gate' }, city: { fr: 'Berlin', en: 'Berlin' },
      story: {
        fr: 'Pendant la guerre froide, elle se trouvait dans la zone interdite au pied du Mur, inaccessible aux deux camps. Sa réouverture en décembre 1989 est devenue le symbole de la réunification.',
        en: 'During the Cold War it stood in the no-go zone at the foot of the Wall, out of reach for both sides. Its reopening in December 1989 became the symbol of reunification.',
      },
      hints: {
        fr: ['Elle est au centre, au bord d\'un immense parc boisé.', 'Elle ouvre sur une avenue plantée de tilleuls ; le Reichstag est tout proche.', 'Pariser Platz, au début de l\'avenue Unter den Linden.'],
        en: ['It is in the center, on the edge of a huge wooded park.', 'It opens onto an avenue lined with linden trees; the Reichstag is very close.', 'Pariser Platz, at the start of Unter den Linden.'],
      },
    },
    {
      id: 'cologne', cc: 'de', lat: 50.94128, lng: 6.95826, r: 700, w: 86, h: 157,
      name: { fr: 'Cathédrale de Cologne', en: 'Cologne Cathedral' }, city: { fr: 'Cologne', en: 'Cologne' },
      story: {
        fr: 'Le chantier commencé en 1248 s\'est arrêté pendant plus de 300 ans : une grue en bois est restée sur la tour sud jusqu\'en 1868. Achevée en 1880, elle a été la plus haute construction du monde pendant quatre ans.',
        en: 'Work began in 1248 and then stopped for more than 300 years; a wooden crane stayed on the south tower until 1868. Completed in 1880, it was the tallest building in the world for four years.',
      },
      hints: {
        fr: ['Elle est sur la rive gauche du Rhin, au cœur de la vieille ville.', 'Elle est collée à la gare centrale.', 'Près du pont Hohenzollern, couvert de cadenas d\'amoureux.'],
        en: ['It is on the left bank of the Rhine, in the heart of the old town.', 'It stands right next to the main railway station.', 'Near the Hohenzollern Bridge, covered in love locks.'],
      },
    },
    {
      id: 'atomium', cc: 'be', lat: 50.89496, lng: 4.34153, r: 700, w: 50, h: 102,
      name: { fr: 'Atomium', en: 'Atomium' }, city: { fr: 'Bruxelles', en: 'Brussels' },
      story: {
        fr: 'Construit pour l\'Exposition universelle de 1958, il représente un cristal de fer agrandi 165 milliards de fois. Il ne devait rester que six mois.',
        en: 'Built for the 1958 World\'s Fair, it represents an iron crystal magnified 165 billion times. It was only supposed to stay for six months.',
      },
      hints: {
        fr: ['Il est au nord de la ville, loin du centre historique.', 'Il est sur le plateau du Heysel, près d\'un grand stade et des halls d\'exposition.', 'Au bout du boulevard du Centenaire.'],
        en: ['It is in the north of the city, far from the historic center.', 'It stands on the Heysel plateau, near a large stadium and exhibition halls.', 'At the end of Boulevard du Centenaire.'],
      },
    },
    {
      id: 'acropolis', cc: 'gr', lat: 37.97153, lng: 23.72575, r: 900, w: 70, h: 110,
      name: { fr: 'Parthénon', en: 'Parthenon' }, city: { fr: 'Athènes', en: 'Athens' },
      story: {
        fr: 'Dédié à Athéna en 438 av. J.-C., il a été église, mosquée, puis poudrière : en 1687, un boulet vénitien l\'a fait exploser. Ses colonnes sont légèrement bombées pour paraître parfaitement droites.',
        en: 'Dedicated to Athena in 438 BC, it became a church, a mosque, then a gunpowder store: in 1687 a Venetian cannonball blew it up. Its columns bulge slightly so they look perfectly straight.',
      },
      hints: {
        fr: ['Il domine la ville du haut d\'un rocher.', 'Il faut le viser vers le haut depuis les rues piétonnes qui font le tour de la colline.', 'Rue Dionysiou Areopagitou, au sud de l\'Acropole.'],
        en: ['It overlooks the city from the top of a rock.', 'Aim upwards from the pedestrian streets that circle the hill.', 'Dionysiou Areopagitou street, south of the Acropolis.'],
      },
    },
    {
      id: 'hagia-sophia', cc: 'tr', lat: 41.00858, lng: 28.98000, r: 500, w: 80, h: 55,
      name: { fr: 'Sainte-Sophie', en: 'Hagia Sophia' }, city: { fr: 'Istanbul', en: 'Istanbul' },
      story: {
        fr: 'Construite en seulement cinq ans par l\'empereur Justinien, elle a été inaugurée en 537. Sa coupole est restée la plus grande du monde pendant près de mille ans.',
        en: 'Built in just five years by Emperor Justinian, it was inaugurated in 537. Its dome remained the largest in the world for almost a thousand years.',
      },
      hints: {
        fr: ['Elle est sur la péninsule historique, côté Europe.', 'Elle fait face à une autre grande mosquée aux six minarets, de l\'autre côté d\'un jardin.', 'Place Sultanahmet.'],
        en: ['It stands on the historic peninsula, on the European side.', 'It faces another great mosque with six minarets across a garden.', 'Sultanahmet Square.'],
      },
    },
    {
      id: 'saint-basil', cc: 'ru', lat: 55.75253, lng: 37.62308, r: 500, w: 50, h: 65,
      name: { fr: 'Cathédrale Saint-Basile', en: 'Saint Basil\'s Cathedral' }, city: { fr: 'Moscou', en: 'Moscow' },
      story: {
        fr: 'Ivan le Terrible l\'a fait bâtir en 1555 pour fêter la prise de Kazan. Ses neuf églises sont coiffées de bulbes colorés, et la légende dit que l\'architecte aurait eu les yeux crevés pour qu\'il ne refasse jamais rien d\'aussi beau.',
        en: 'Ivan the Terrible had it built in 1555 to celebrate the capture of Kazan. Its nine churches are topped with colorful onion domes, and legend says the architect was blinded so he could never build anything as beautiful.',
      },
      hints: {
        fr: ['Elle est au cœur de la ville, près de la Moskova.', 'Elle ferme le bout d\'une immense place pavée, au pied des murs rouges d\'une forteresse.', 'Place Rouge, à côté du Kremlin.'],
        en: ['It is in the heart of the city, near the Moskva river.', 'It closes off one end of a huge cobbled square below the red walls of a fortress.', 'Red Square, next to the Kremlin.'],
      },
    },
    {
      id: 'burj-khalifa', cc: 'ae', lat: 25.19720, lng: 55.27437, r: 1500, w: 60, h: 828,
      name: { fr: 'Burj Khalifa', en: 'Burj Khalifa' }, city: { fr: 'Dubaï', en: 'Dubai' },
      story: {
        fr: 'Avec 828 m, c\'est le plus haut gratte-ciel du monde depuis 2010. Au sommet, on peut voir le soleil se coucher, prendre l\'ascenseur et le regarder se coucher une deuxième fois.',
        en: 'At 828 m, it has been the tallest skyscraper in the world since 2010. You can watch the sunset at the bottom, take the lift, and watch it set a second time at the top.',
      },
      hints: {
        fr: ['Il est le long de la grande autoroute qui traverse la ville parallèlement à la mer.', 'Il se dresse au bord d\'un lac artificiel où dansent des fontaines, à côté d\'un énorme centre commercial.', 'Downtown Dubai, à côté du Dubai Mall.'],
        en: ['It stands along the big highway that crosses the city parallel to the sea.', 'It rises beside an artificial lake with dancing fountains, next to a huge mall.', 'Downtown Dubai, next to the Dubai Mall.'],
      },
    },
    {
      id: 'petronas', cc: 'my', lat: 3.15785, lng: 101.71165, r: 1000, w: 100, h: 452,
      name: { fr: 'Tours Petronas', en: 'Petronas Towers' }, city: { fr: 'Kuala Lumpur', en: 'Kuala Lumpur' },
      story: {
        fr: 'Plus hautes tours du monde de 1998 à 2004, elles sont reliées par une passerelle au 41e étage. Leur plan reprend une étoile à huit branches de l\'art islamique.',
        en: 'The tallest buildings in the world from 1998 to 2004, they are linked by a skybridge on the 41st floor. Their floor plan is based on an eight-pointed Islamic star.',
      },
      hints: {
        fr: ['Elles sont dans le quartier d\'affaires, au nord-est du vieux centre.', 'Deux tours jumelles argentées au bord d\'un grand parc avec un lac.', 'KLCC, Jalan Ampang.'],
        en: ['They are in the business district, north-east of the old center.', 'Two silver twin towers beside a large park with a lake.', 'KLCC, Jalan Ampang.'],
      },
    },
    {
      id: 'marina-bay-sands', cc: 'sg', lat: 1.28344, lng: 103.86070, r: 1200, w: 340, h: 200,
      name: { fr: 'Marina Bay Sands', en: 'Marina Bay Sands' }, city: { fr: 'Singapour', en: 'Singapore' },
      story: {
        fr: 'Ses trois tours portent un « bateau » de 340 m posé à 200 m de haut, avec une piscine à débordement de 150 m. Il a coûté environ 8 milliards de dollars à son ouverture en 2010.',
        en: 'Its three towers carry a 340-metre "ship" 200 m up, with a 150-metre infinity pool. It cost about 8 billion dollars when it opened in 2010.',
      },
      hints: {
        fr: ['Il est au bord de la baie, face aux gratte-ciel du quartier des affaires.', 'Trois tours reliées en haut par une plateforme ; une fleur de lotus géante est à côté.', 'Bayfront Avenue, près des jardins Gardens by the Bay.'],
        en: ['It stands on the bay, facing the skyscrapers of the financial district.', 'Three towers joined at the top by a platform, with a giant lotus flower next door.', 'Bayfront Avenue, near Gardens by the Bay.'],
      },
    },
    {
      id: 'tokyo-tower', cc: 'jp', lat: 35.65858, lng: 139.74543, r: 900, w: 90, h: 333,
      name: { fr: 'Tour de Tokyo', en: 'Tokyo Tower' }, city: { fr: 'Tokyo', en: 'Tokyo' },
      story: {
        fr: 'Inspirée de la tour Eiffel, elle mesure 333 m, 9 de plus que son modèle de l\'époque. Elle est peinte en orange et blanc pour respecter les règles de la sécurité aérienne.',
        en: 'Inspired by the Eiffel Tower, it is 333 m tall, 9 more than its model at the time. It is painted orange and white to meet air safety rules.',
      },
      hints: {
        fr: ['Elle est dans le quartier de Minato, au sud du palais impérial.', 'Elle se dresse à côté d\'un grand parc et d\'un temple bouddhiste.', 'Parc Shiba, près du temple Zōjō-ji.'],
        en: ['It is in the Minato district, south of the Imperial Palace.', 'It rises next to a large park and a Buddhist temple.', 'Shiba Park, near Zōjō-ji temple.'],
      },
    },
    {
      id: 'sydney-opera', cc: 'au', lat: -33.85678, lng: 151.21530, r: 1200, w: 180, h: 65,
      name: { fr: 'Opéra de Sydney', en: 'Sydney Opera House' }, city: { fr: 'Sydney', en: 'Sydney' },
      story: {
        fr: 'Son architecte danois, Jørn Utzon, a gagné le concours en 1957 avec un simple croquis, puis a quitté le projet avant la fin. Ses voiles sont couvertes de plus d\'un million de tuiles.',
        en: 'Its Danish architect, Jørn Utzon, won the competition in 1957 with a simple sketch, then left the project before it was finished. Its sails are covered with over a million tiles.',
      },
      hints: {
        fr: ['Il est sur une presqu\'île qui avance dans le port.', 'Ses toits blancs en forme de voiles font face à un grand pont en arc métallique.', 'Bennelong Point, à côté du Circular Quay.'],
        en: ['It stands on a point jutting into the harbour.', 'Its white sail-shaped roofs face a large steel arch bridge.', 'Bennelong Point, next to Circular Quay.'],
      },
    },
    {
      id: 'golden-gate', cc: 'us', lat: 37.81993, lng: -122.47826, r: 1500, w: 1280, h: 227,
      name: { fr: 'Golden Gate Bridge', en: 'Golden Gate Bridge' }, city: { fr: 'San Francisco', en: 'San Francisco' },
      story: {
        fr: 'Inauguré en 1937, il a été le plus long pont suspendu du monde. Sa couleur, « orange international », devait seulement servir de sous-couche, mais l\'architecte l\'a trouvée parfaite dans le brouillard.',
        en: 'Opened in 1937, it was the longest suspension bridge in the world. Its "International Orange" color was only meant to be a primer, but the architect found it perfect in the fog.',
      },
      hints: {
        fr: ['Il est au nord-ouest de la ville, là où la baie rejoint l\'océan.', 'Il part d\'un ancien terrain militaire boisé, le Presidio.', 'Fort Point et la Golden Gate Bridge Plaza.'],
        en: ['It is in the north-west of the city, where the bay meets the ocean.', 'It starts from a wooded former army base, the Presidio.', 'Fort Point and the Golden Gate Bridge Plaza.'],
      },
    },
    {
      id: 'empire-state', cc: 'us', lat: 40.74844, lng: -73.98566, r: 700, w: 60, h: 443,
      name: { fr: 'Empire State Building', en: 'Empire State Building' }, city: { fr: 'New York', en: 'New York' },
      story: {
        fr: 'Construit en à peine 410 jours en pleine crise de 1929, il a été le plus haut immeuble du monde pendant près de 40 ans. Son mât était prévu pour amarrer des dirigeables.',
        en: 'Built in just 410 days during the Great Depression, it was the tallest building in the world for almost 40 years. Its mast was designed to moor airships.',
      },
      hints: {
        fr: ['Il est au milieu de Manhattan, entre le sud et Central Park.', 'Il est à deux pas d\'un grand magasin célèbre et de la 5e Avenue.', 'À l\'angle de la 5e Avenue et de la 34e Rue.'],
        en: ['It is in the middle of Manhattan, between downtown and Central Park.', 'It is a short walk from a famous department store and Fifth Avenue.', 'At the corner of Fifth Avenue and 34th Street.'],
      },
    },
    {
      id: 'space-needle', cc: 'us', lat: 47.62051, lng: -122.34931, r: 900, w: 40, h: 184,
      name: { fr: 'Space Needle', en: 'Space Needle' }, city: { fr: 'Seattle', en: 'Seattle' },
      story: {
        fr: 'Dessinée pour l\'Exposition universelle de 1962, elle a été construite en seulement 400 jours. Elle résiste à des vents de 320 km/h, et son restaurant tourne sur lui-même.',
        en: 'Designed for the 1962 World\'s Fair, it was built in only 400 days. It can withstand 320 km/h winds, and its restaurant level rotates.',
      },
      hints: {
        fr: ['Elle est au nord du centre-ville.', 'Elle est dans un grand parc culturel, avec un monorail et un musée aux formes folles.', 'Seattle Center, près du musée MoPOP.'],
        en: ['It is north of downtown.', 'It stands in a large cultural park with a monorail and a strangely shaped museum.', 'Seattle Center, near the MoPOP museum.'],
      },
    },
    {
      id: 'cn-tower', cc: 'ca', lat: 43.64257, lng: -79.38706, r: 1200, w: 40, h: 553,
      name: { fr: 'Tour CN', en: 'CN Tower' }, city: { fr: 'Toronto', en: 'Toronto' },
      story: {
        fr: 'Avec 553 m, elle a été la plus haute structure autoportante du monde de 1975 à 2007. Son antenne a été posée par un hélicoptère géant en 55 morceaux.',
        en: 'At 553 m it was the tallest free-standing structure in the world from 1975 to 2007. Its antenna was put in place by a giant helicopter in 55 pieces.',
      },
      hints: {
        fr: ['Elle est au sud du centre-ville, près du lac Ontario.', 'Elle est collée à un stade au toit rétractable et à un aquarium.', 'Bremner Boulevard, à côté du Rogers Centre.'],
        en: ['It is south of downtown, near Lake Ontario.', 'It stands next to a stadium with a retractable roof and an aquarium.', 'Bremner Boulevard, next to the Rogers Centre.'],
      },
    },
    {
      id: 'gateway-arch', cc: 'us', lat: 38.62470, lng: -90.18478, r: 900, w: 192, h: 192,
      name: { fr: 'Gateway Arch', en: 'Gateway Arch' }, city: { fr: 'Saint-Louis', en: 'St. Louis' },
      story: {
        fr: 'Haute et large de 192 m, c\'est la plus haute arche du monde. Elle célèbre la ville comme « porte de l\'Ouest » des pionniers ; de petites capsules montent jusqu\'au sommet.',
        en: 'At 192 m high and wide, it is the tallest arch in the world. It celebrates the city as the pioneers\' "Gateway to the West"; small pods carry visitors to the top.',
      },
      hints: {
        fr: ['Elle est au bord d\'un grand fleuve, à l\'est du centre-ville.', 'Elle est dans un parc national qui longe le Mississippi.', 'Au bout de Market Street, face au vieux palais de justice.'],
        en: ['It stands on a big river, east of downtown.', 'It is in a national park along the Mississippi.', 'At the end of Market Street, facing the Old Courthouse.'],
      },
    },
    {
      id: 'washington-monument', cc: 'us', lat: 38.88948, lng: -77.03524, r: 1200, w: 17, h: 169,
      name: { fr: 'Washington Monument', en: 'Washington Monument' }, city: { fr: 'Washington', en: 'Washington, D.C.' },
      story: {
        fr: 'Commencé en 1848, il est resté inachevé 23 ans faute d\'argent puis à cause de la guerre de Sécession. On voit encore la différence de couleur du marbre, au tiers de sa hauteur.',
        en: 'Started in 1848, it stood unfinished for 23 years because of money problems and then the Civil War. You can still see the change in marble color a third of the way up.',
      },
      hints: {
        fr: ['C\'est un obélisque blanc au centre de la capitale.', 'Il se trouve au milieu d\'une immense esplanade entre le Capitole et le Lincoln Memorial.', 'National Mall, au sud de la Maison-Blanche.'],
        en: ['It is a white obelisk in the middle of the capital.', 'It stands in the middle of a huge esplanade between the Capitol and the Lincoln Memorial.', 'National Mall, south of the White House.'],
      },
    },
    {
      id: 'frontenac', cc: 'ca', lat: 46.81188, lng: -71.20507, r: 800, w: 100, h: 80,
      name: { fr: 'Château Frontenac', en: 'Château Frontenac' }, city: { fr: 'Québec', en: 'Quebec City' },
      story: {
        fr: 'Ce n\'est pas un château mais un hôtel, ouvert en 1893 par une compagnie de chemin de fer. Il serait l\'hôtel le plus photographié du monde.',
        en: 'It is not a castle but a hotel, opened in 1893 by a railway company. It is said to be the most photographed hotel in the world.',
      },
      hints: {
        fr: ['Il domine le fleuve Saint-Laurent du haut d\'une falaise.', 'Il est dans la vieille ville fortifiée, au-dessus d\'un quartier aux rues pavées.', 'Terrasse Dufferin.'],
        en: ['It overlooks the St. Lawrence River from the top of a cliff.', 'It stands in the walled old town, above a district of cobbled streets.', 'Dufferin Terrace.'],
      },
    },
    {
      id: 'harbour-bridge', cc: 'au', lat: -33.85232, lng: 151.21076, r: 1500, w: 1150, h: 134,
      name: { fr: 'Pont du port de Sydney', en: 'Sydney Harbour Bridge' }, city: { fr: 'Sydney', en: 'Sydney' },
      story: {
        fr: 'Surnommé « le cintre » par les habitants, il a été ouvert en 1932. Il faut dix ans et 30 000 litres de peinture pour le repeindre entièrement.',
        en: 'Nicknamed "the Coathanger" by locals, it opened in 1932. Repainting it completely takes ten years and 30,000 litres of paint.',
      },
      hints: {
        fr: ['Il enjambe le port, entre le centre et la rive nord.', 'Son arc métallique gris fait face à un opéra aux toits blancs.', 'Le quartier historique des Rocks, à son pied sud.'],
        en: ['It spans the harbour between downtown and the North Shore.', 'Its grey steel arch faces an opera house with white roofs.', 'The historic Rocks district, at its southern end.'],
      },
    },
  ];
  if (typeof module !== 'undefined' && module.exports) module.exports = MONUMENTS;
  else root.MONUMENTS = MONUMENTS;
})(typeof window !== 'undefined' ? window : globalThis);
