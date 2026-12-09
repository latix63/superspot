// =====================================================================
//  SUPERSPOT — données du jeu
//  Ajoute tes propres spots ici, le jeu les prend en compte
//  automatiquement.
// =====================================================================

// Lieux de départ : endroits connus pour leurs voitures de luxe.
// prestige = multiplicateur de score pour les photos prises là-bas.
// points  = plusieurs points de départ possibles (lat, lng), tirés au hasard.
const SPOTS = [
  { id: 'monaco', name: 'Monaco', place: 'Place du Casino', country: 'MC', prestige: 1.3,
    points: [[43.7393, 7.4278], [43.7347, 7.4214], [43.7405, 7.4290], [43.7462, 7.4352]] },
  { id: 'london', name: 'Londres', place: 'Knightsbridge & Mayfair', country: 'GB', prestige: 1.25,
    points: [[51.4995, -0.1633], [51.4952, -0.1593], [51.5072, -0.1527], [51.5098, -0.1459]] },
  { id: 'dubai', name: 'Dubaï', place: 'Downtown & JBR', country: 'AE', prestige: 1.25,
    points: [[25.1944, 55.2747], [25.0780, 55.1338], [25.1972, 55.2796]] },
  { id: 'beverly', name: 'Beverly Hills', place: 'Rodeo Drive', country: 'US', prestige: 1.2,
    points: [[34.0678, -118.4010], [34.0696, -118.4053], [34.0665, -118.3996]] },
  { id: 'sttropez', name: 'Saint-Tropez', place: 'Le Port', country: 'FR', prestige: 1.2,
    points: [[43.2722, 6.6386], [43.2715, 6.6400]] },
  { id: 'paris', name: 'Paris', place: 'Avenue Montaigne & Vendôme', country: 'FR', prestige: 1.15,
    points: [[48.8663, 2.3046], [48.8674, 2.3294], [48.8698, 2.3076]] },
  { id: 'cannes', name: 'Cannes', place: 'La Croisette', country: 'FR', prestige: 1.15,
    points: [[43.5510, 7.0225], [43.5487, 7.0335]] },
  { id: 'marbella', name: 'Marbella', place: 'Puerto Banús', country: 'ES', prestige: 1.15,
    points: [[36.4874, -4.9524], [36.4866, -4.9540]] },
  { id: 'courchevel', name: 'Courchevel', place: 'Courchevel 1850', country: 'FR', prestige: 1.15,
    points: [[45.4153, 6.6345]] },
  { id: 'geneve', name: 'Genève', place: 'Quai du Mont-Blanc', country: 'CH', prestige: 1.1,
    points: [[46.2096, 6.1484], [46.2045, 6.1460]] },
  { id: 'miami', name: 'Miami', place: 'Ocean Drive', country: 'US', prestige: 1.1,
    points: [[25.7797, -80.1301], [25.7740, -80.1330]] },
  { id: 'newyork', name: 'New York', place: 'Fifth Avenue', country: 'US', prestige: 1.1,
    points: [[40.7629, -73.9740], [40.7614, -73.9776]] },
  { id: 'tokyo', name: 'Tokyo', place: 'Ginza', country: 'JP', prestige: 1.1,
    points: [[35.6717, 139.7650], [35.6700, 139.7630]] },
  { id: 'maranello', name: 'Maranello', place: 'Usine Ferrari', country: 'IT', prestige: 1.1,
    points: [[44.5320, 10.8638]] },
  { id: 'zurich', name: 'Zurich', place: 'Bahnhofstrasse', country: 'CH', prestige: 1.05,
    points: [[47.3713, 8.5390], [47.3690, 8.5393]] },
];

