/**
 * Canonical Luxembourg Nightlife Venues Catalog (Pubs, Bars, Clubs, Concert Halls & Festivals).
 * Used both to seed Firestore `locations` and to automatically match incoming synced events
 * (e.g. "Rockhal Main Hall" / "Rockhal Club" -> `loc_rockhal`) so Venue-first photo uploads
 * always surface matching events cleanly.
 */
export const LUXEMBOURG_VENUES = [
  // ---- 1. DISCO, CLUBS & LIVE CONCERT VENUES ----
  {
    id: 'loc_rockhal',
    name: 'Rockhal',
    categoryId: 1,
    address: "5 Avenue du Rock'n'Roll, Esch-Belval",
    aliases: ['rockhal', 'rockhal club', 'rockhal main hall', 'rockhal floor', 'rockhal box']
  },
  {
    id: 'loc_den-atelier',
    name: 'Den Atelier',
    categoryId: 1,
    address: '54 Rue de Hollerich, Lëtzebuerg',
    aliases: ['den atelier', 'atelier', 'atelier luxembourg']
  },
  {
    id: 'loc_melusina',
    name: 'Melusina',
    categoryId: 1,
    address: '145 Rue de la Tour Jacob, Clausen',
    aliases: ['melusina', 'club melusina', 'melusina club']
  },
  {
    id: 'loc_encore-luxembourg',
    name: 'Encore Luxembourg',
    categoryId: 1,
    address: '41 Rue de Bouillon, Hollerich',
    aliases: ['encore', 'encore luxembourg', 'encore club']
  },
  {
    id: 'loc_gotham',
    name: 'Gotham Luxembourg',
    categoryId: 1,
    address: '14 Avenue de la Faïencerie, Limpertsberg',
    aliases: ['gotham', 'gotham luxembourg', 'gotham club']
  },
  {
    id: 'loc_lenox',
    name: 'Lenox Club',
    categoryId: 1,
    address: '58 Rue du Fort Neipperg, Gare',
    aliases: ['lenox', 'lenox club']
  },
  {
    id: 'loc_kulturfabrik',
    name: 'Kulturfabrik (KuFa)',
    categoryId: 1,
    address: '116 Rue de Luxembourg, Esch-sur-Alzette',
    aliases: ['kulturfabrik', 'kufa', 'kulturfabrik esch']
  },
  {
    id: 'loc_rotondes',
    name: 'Rotondes',
    categoryId: 1,
    address: '3 Place des Rotondes, Bonnevoie',
    aliases: ['rotondes', 'les rotondes', 'klub rotondes']
  },
  {
    id: 'loc_de-gudde-wellen',
    name: 'De Gudde Wëllen',
    categoryId: 1,
    address: '17 Rue du Saint-Esprit, Stadt',
    aliases: ['de gudde wëllen', 'de gudde wellen', 'gudde wëllen', 'gudde wellen', 'dgw']
  },
  {
    id: 'loc_white-club',
    name: 'White Club',
    categoryId: 1,
    address: 'Clausen, Lëtzebuerg',
    aliases: ['white club', 'white luxembourg']
  },
  {
    id: 'loc_vantage',
    name: 'Vantage',
    categoryId: 1,
    address: '21 Rue de la Poste, Stadt',
    aliases: ['vantage', 'vantage club']
  },
  {
    id: 'loc_apoteca',
    name: 'Apoteca',
    categoryId: 1,
    address: '12 Rue de la Boucherie, Stadt',
    aliases: ['apoteca', 'apoteca bar', 'apoteca club']
  },
  {
    id: 'loc_hitch',
    name: 'Hitch',
    categoryId: 1,
    address: '21 Allée Scheffer, Limpertsberg',
    aliases: ['hitch', 'hitch luxembourg']
  },
  {
    id: 'loc_mamacita',
    name: 'Mamacita',
    categoryId: 1,
    address: '25 Allée Scheffer, Limpertsberg',
    aliases: ['mamacita', 'mamacita luxembourg']
  },
  {
    id: 'loc_m-club',
    name: 'M Club',
    categoryId: 1,
    address: '2 Rue de la Loge, Stadt',
    aliases: ['m club', 'm-club']
  },
  {
    id: 'loc_saumur',
    name: 'Saumur',
    categoryId: 1,
    address: 'Rives de Clausen, Clausen',
    aliases: ['saumur', 'saumur clausen']
  },
  {
    id: 'loc_club-5',
    name: 'Club 5',
    categoryId: 1,
    address: '5 Rue Chimay, Stadt',
    aliases: ['club 5', 'club5']
  },
  {
    id: 'loc_casino-2000',
    name: 'Casino 2000 (Chapito)',
    categoryId: 1,
    address: 'Rue Flammang, Mondorf-les-Bains',
    aliases: ['casino 2000', 'chapito', 'casino 2000 mondorf']
  },
  {
    id: 'loc_opderschmelz',
    name: 'Opderschmelz',
    categoryId: 1,
    address: '1A Rue du Centenaire, Dudelange',
    aliases: ['opderschmelz', 'ccrd opderschmelz']
  },
  {
    id: 'loc_batiment-4',
    name: 'Bâtiment 4',
    categoryId: 1,
    address: '66 Rue de Luxembourg, Esch-sur-Alzette',
    aliases: ['bâtiment 4', 'batiment 4', 'b4']
  },
  {
    id: 'loc_trifolion',
    name: 'Trifolion',
    categoryId: 1,
    address: '2 Porte Saint-Willibrord, Echternach',
    aliases: ['trifolion', 'trifolion echternach']
  },
  {
    id: 'loc_cube-521',
    name: 'Cube 521',
    categoryId: 1,
    address: '1-3 Driicht, Marnach',
    aliases: ['cube 521', 'cube521']
  },
  {
    id: 'loc_prabbeli',
    name: 'Prabbeli',
    categoryId: 1,
    address: '8 Rue de la Montagne, Wiltz',
    aliases: ['prabbeli', 'brandbau', 'cooperatives wiltz']
  },
  {
    id: 'loc_escher-theater',
    name: 'Escher Theater',
    categoryId: 1,
    address: "122 Rue de l'Alzette, Esch-sur-Alzette",
    aliases: ['escher theater', 'theatre esch', 'théâtre esch']
  },
  {
    id: 'loc_aalt-stadhaus',
    name: 'Aalt Stadhaus',
    categoryId: 1,
    address: '38 Avenue Charlotte, Differdange',
    aliases: ['aalt stadhaus', 'stadhaus differdange']
  },
  {
    id: 'loc_cape',
    name: 'CAPE Ettelbruck',
    categoryId: 1,
    address: '1 Place Marie-Adélaïde, Ettelbruck',
    aliases: ['cape', 'cape ettelbruck']
  },
  {
    id: 'loc_kinneksbond',
    name: 'Kinneksbond',
    categoryId: 1,
    address: "42 Route d'Arlon, Mamer",
    aliases: ['kinneksbond', 'kinneksbond mamer']
  },
  {
    id: 'loc_ancien-cinema',
    name: 'Ancien Cinéma',
    categoryId: 1,
    address: '23 Grand-Rue, Vianden',
    aliases: ['ancien cinema', 'ancien cinéma']
  },
  {
    id: 'loc_boos-beach-club',
    name: 'Boos Beach Club',
    categoryId: 1,
    address: '41 Rue de Luxembourg, Bridel',
    aliases: ['boos', 'boos beach club']
  },
  {
    id: 'loc_rives-de-clausen',
    name: 'Rives de Clausen',
    categoryId: 1,
    address: 'Rives de Clausen, Clausen',
    aliases: ['rives de clausen', 'clausen']
  },

  // ---- 2. CAFÉS, PUBS & BARS ----
  {
    id: 'loc_scotts-pub',
    name: "Scott's Pub",
    categoryId: 2,
    address: '4 Bisserweg, Grund',
    aliases: ["scott's", "scott's pub", 'scotts pub', 'scotts']
  },
  {
    id: 'loc_liquid-bar',
    name: 'Liquid Bar',
    categoryId: 2,
    address: '15-17 Rue Münster, Grund',
    aliases: ['liquid', 'liquid bar']
  },
  {
    id: 'loc_urban-bar',
    name: 'Urban Bar',
    categoryId: 2,
    address: '2 Rue de la Boucherie, Stadt',
    aliases: ['urban', 'urban bar']
  },
  {
    id: 'loc_tube-bar',
    name: 'Tube Bar',
    categoryId: 2,
    address: '21 Rue Philippe II, Stadt',
    aliases: ['tube', 'tube bar']
  },
  {
    id: 'loc_konrad',
    name: 'Konrad Café & Bar',
    categoryId: 2,
    address: '7 Rue du Nord, Stadt',
    aliases: ['konrad', 'konrad cafe', 'konrad bar']
  },
  {
    id: 'loc_crossfire',
    name: 'Crossfire – The Nordic Bar',
    categoryId: 2,
    address: '15 Rue Dicks, Gare',
    aliases: ['crossfire', 'nordic bar']
  },
  {
    id: 'loc_the-pyg',
    name: 'The Pyg',
    categoryId: 2,
    address: '19 Rives de Clausen, Clausen',
    aliases: ['the pyg', 'pyg', 'pygmalion']
  },
  {
    id: 'loc_rock-box',
    name: 'Rock Box',
    categoryId: 2,
    address: '21 Rives de Clausen, Clausen',
    aliases: ['rock box', 'rockbox']
  },
  {
    id: 'loc_king-wilma',
    name: 'King Wilma',
    categoryId: 2,
    address: '19 Rives de Clausen, Clausen',
    aliases: ['king wilma']
  },
  {
    id: 'loc_jakobs-house',
    name: "Jakob's House",
    categoryId: 2,
    address: '9 Rives de Clausen, Clausen',
    aliases: ["jakob's house", 'jakobs house']
  },
  {
    id: 'loc_oscars-bar',
    name: "Oscar's Bar",
    categoryId: 2,
    address: '9 Bisserweg, Grund',
    aliases: ["oscar's", "oscar's bar", 'oscars bar']
  },
  {
    id: 'loc_cafe-des-artistes',
    name: 'Café des Artistes',
    categoryId: 2,
    address: '22 Montée du Grund, Grund',
    aliases: ['cafe des artistes', 'café des artistes']
  },
  {
    id: 'loc_interview',
    name: 'Interview',
    categoryId: 2,
    address: '21 Rue Aldringen, Stadt',
    aliases: ['interview', 'cafe interview']
  },
  {
    id: 'loc_croque-bedaine',
    name: 'Le Croque Bedaine',
    categoryId: 2,
    address: '139 Avenue du Bois, Limpertsberg',
    aliases: ['croque bedaine', 'le croque bedaine']
  },
  {
    id: 'loc_go-ten',
    name: 'Go Ten Bar',
    categoryId: 2,
    address: '10 Rue du Marché-aux-Herbes, Stadt',
    aliases: ['go ten', 'goten']
  },
  {
    id: 'loc_octans',
    name: 'Octans Spirits & Cocktails',
    categoryId: 2,
    address: '10 Rue du Curé, Stadt',
    aliases: ['octans']
  },
  {
    id: 'loc_paname',
    name: 'Paname',
    categoryId: 2,
    address: '50 Rue Sainte-Zithe, Gare',
    aliases: ['paname']
  },
  {
    id: 'loc_bazaar',
    name: 'Bazaar',
    categoryId: 2,
    address: '46 Place Guillaume II, Stadt',
    aliases: ['bazaar', 'bazaar luxembourg']
  },
  {
    id: 'loc_mama-shelter',
    name: 'Mama Shelter Rooftop',
    categoryId: 2,
    address: '2 Rue du Fort Niedergruenewald, Kirchberg',
    aliases: ['mama shelter', 'mama shelter rooftop']
  },
  {
    id: 'loc_buvette',
    name: 'Buvette (Rotondes)',
    categoryId: 2,
    address: '3 Place des Rotondes, Bonnevoie',
    aliases: ['buvette', 'la buvette']
  },
  {
    id: 'loc_chiggeri',
    name: 'Chiggeri',
    categoryId: 2,
    address: '15 Rue du Nord, Stadt',
    aliases: ['chiggeri']
  },
  {
    id: 'loc_black-stuff',
    name: 'Black Stuff Irish Pub',
    categoryId: 2,
    address: '15 Val de Hamm, Hamm',
    aliases: ['black stuff', 'blackstuff']
  },
  {
    id: 'loc_eirelux',
    name: 'Eirelux',
    categoryId: 2,
    address: '40 Rue des Bruyères, Howald',
    aliases: ['eirelux']
  },
  {
    id: 'loc_ennert-de-steiler',
    name: 'Ennert de Steiler',
    categoryId: 2,
    address: '22 Rue de la Loge, Stadt',
    aliases: ['ennert de steiler']
  },
  {
    id: 'loc_beim-renert',
    name: 'Beim Renert',
    categoryId: 2,
    address: '2 Rue du Marché-aux-Herbes, Stadt',
    aliases: ['beim renert', 'renert']
  },
  {
    id: 'loc_dipso',
    name: 'Dipso',
    categoryId: 2,
    address: '76 Rue du Brill, Esch-sur-Alzette',
    aliases: ['dipso']
  },
  {
    id: 'loc_pitcher',
    name: 'Pitcher',
    categoryId: 2,
    address: "45 Rue de l'Alzette, Esch-sur-Alzette",
    aliases: ['pitcher', 'pitcher esch']
  },
  {
    id: 'loc_mesa-verde',
    name: 'Mesa Verde',
    categoryId: 2,
    address: '11 Rue du Saint-Esprit, Stadt',
    aliases: ['mesa verde']
  },
  {
    id: 'loc_bananabar',
    name: 'Bananabar',
    categoryId: 2,
    address: 'Diekirch',
    aliases: ['bananabar', 'banana bar']
  },
  {
    id: 'loc_cafe-de-paris',
    name: 'Café de Paris',
    categoryId: 2,
    address: "18 Place d'Armes, Stadt",
    aliases: ['cafe de paris', 'café de paris']
  },
  {
    id: 'loc_cafe-stuff',
    name: 'Café Stuff',
    categoryId: 2,
    address: 'Dudelange',
    aliases: ['cafe stuff', 'café stuff']
  },

  // ---- 3. BAALER & FESTER / 4. OPEN AIR & LIVE ----
  {
    id: 'loc_schueberfouer',
    name: 'Glacis / Schueberfouer',
    categoryId: 4,
    address: 'Champ du Glacis, Limpertsberg',
    aliases: ['glacis', 'schueberfouer', 'fouer']
  },
  {
    id: 'loc_luxexpo',
    name: 'Luxexpo The Box',
    categoryId: 4,
    address: '10 Circuit de la Foire Internationale, Kirchberg',
    aliases: ['luxexpo', 'the box', 'luxexpo the box']
  },
  {
    id: 'loc_abbaye-neumunster',
    name: 'neimënster (Abbaye)',
    categoryId: 4,
    address: '28 Rue Münster, Grund',
    aliases: ['neimenster', 'neimënster', 'abbaye de neumünster', 'neumunster']
  },
  {
    id: 'loc_stausei',
    name: 'Stauséi (Lac de la Haute-Sûre)',
    categoryId: 4,
    address: 'Esch-sur-Sûre / Insenborn',
    aliases: ['stausei', 'stauséi', 'lac de la haute-sure', 'insenborn']
  },
  {
    id: 'loc_kiermes-bal',
    name: 'Duerf-Bal / Kiermes Zelt',
    categoryId: 3,
    address: 'Lëtzebuerg',
    aliases: ['kiermes', 'bal zelt', 'duerfbal', 'fuesbal', 'niklosbal']
  }
];

function normalizeKey(str = '') {
  return String(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Resolve any raw venue/location text from an external event feed to our canonical
 * Luxembourg Venue record when a match exists.
 */
export function resolveCanonicalVenue(locationName = '', where = '', fallbackCategoryId = 1) {
  const haystack = normalizeKey(`${locationName} ${where}`);
  if (haystack) {
    for (const v of LUXEMBOURG_VENUES) {
      const candidates = [v.name, ...(v.aliases || [])].map(normalizeKey).filter(Boolean);
      for (const c of candidates) {
        if (haystack === c || haystack.includes(c) || (c.length >= 5 && c.includes(haystack) && haystack.length >= 5)) {
          return {
            id: v.id,
            name: v.name,
            categoryId: v.categoryId,
            address: v.address,
            matched: true
          };
        }
      }
    }
  }
  const cleanName = String(locationName || 'Lëtzebuerg').trim().slice(0, 60) || 'Lëtzebuerg';
  const slug = normalizeKey(cleanName).replace(/\s+/g, '-').slice(0, 48) || 'luxembourg';
  return {
    id: `loc_${slug}`,
    name: cleanName,
    categoryId: Number(fallbackCategoryId) || 1,
    address: String(where || 'Lëtzebuerg').trim().slice(0, 120),
    matched: false
  };
}
