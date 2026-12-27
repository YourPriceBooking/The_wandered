import type { TripType } from '@/utils/guideCatalog';

// Reviewed map stops for existing routes, small places and translated titles.
// The CMS remains authoritative for publication, links, bylines, titles and photos.
// New city guides are also discovered from the public archive without adding a row here.
export type Route = { stops: string[]; types: TripType[]; aliases?: string };
export const guideStops: Record<string, Route> = {
  // Four nights at Uluṟu and a new stop in the Daintree
  '6b2ad4c71eb376f88f540980': { stops: ['uluru', 'daintree', '2172797'], types: ['outdoors'], aliases: 'Northern Territory Daintree Queensland' },
  // Singapore to Malaysia by Train: The 2026–2027 Travel Guide
  '6b2a83e71eb376f88f536dea': { stops: ['1880252', '1732752', '1735161'], types: ['transit'], aliases: 'Woodlands Malaysia Singapore' },
  // A Road Trip in the Lofoten Islands
  '6b19220bfde2876380e352bd': { stops: ['7626400', '3135020'], types: ['road', 'outdoors'], aliases: 'Lofoten Islands' },
  // 23 Interesting Places in Kyiv
  '6b141339fde2876380da2f16': { stops: ['703448'], types: ['city', 'culture'], aliases: 'Kyiv Kiev Київ Kijów' },
  // Your First Trip to Australia: A 10–14 Day Itinerary Without a Car
  '6b11689ea46be544b80a2cb2': { stops: ['2147714', '2158177', '2172797'], types: ['transit', 'city'], aliases: 'Great Ocean Road Blue Mountains' },
  // Lorient to Île de Groix: Five Days in Brittany, From Football to Fer
  '6b101266a46be544b807f5b3': { stops: ['2997577', '2983990'], types: ['transit', 'outdoors'], aliases: 'Brittany Île de Groix' },
  // Seven States and Washington, D.C.: A Two-Week Road Trip from Richmon
  '6b0ecf93a46be544b80690d1': { stops: ['big-meadows', '4781708', '4887398'], types: ['road', 'outdoors'], aliases: 'Skyline Drive Shenandoah Washington DC Virginia' },
  // Two Weeks in Kenya
  '6b0d9e1ea46be544b80508d5': { stops: ['184745'], types: ['outdoors'], aliases: 'Maasai Mara Mount Kenya' },
  // 48 Hours in Montréal Without a Car
  '6b093e5f5effd9f1ed1de479': { stops: ['6077243'], types: ['city', 'transit'], aliases: 'Mount Royal Québec' },
  // Kyiv’s Puppet Theatre: A Castle on the Hill and a Family Day Out
  '6b0817245effd9f1ed1d3c6e': { stops: ['703448'], types: ['family', 'culture'], aliases: 'Kyiv Kiev Київ Kijów' },
  // Kyiv Theatres: 10 Venues and Ticket Tips
  '6b0541ad5effd9f1ed1bf0ce': { stops: ['703448'], types: ['city', 'culture'], aliases: 'Kyiv Kiev Київ Kijów' },
  // New York City in a Day: A Free Statue of Liberty View
  '6b01b410e75e067d2857903f': { stops: ['5128581'], types: ['city', 'transit'], aliases: 'Statue of Liberty Staten Island NYC New York' },
  // New York City Museums and Galleries: Where to Go in 2027
  '6b01b2cae75e067d28578f41': { stops: ['5128581'], types: ['city', 'culture'], aliases: 'Manhattan NYC New York' },
  // Public Transport in New York City: 2027 Guide
  '6b01affee75e067d28578ed4': { stops: ['5128581'], types: ['transit', 'city'], aliases: 'JFK NYC New York' },
  // 8 Days on the River in the Grand Canyon
  '6a8aee6de75e067d2851b9f0': { stops: ['5296409', '5294810'], types: ['outdoors'], aliases: 'Grand Canyon Arizona' },
  // A Solo Trip to Malta
  '69ea32587796bdb88d388efa': { stops: ['2562305', '2562746'], types: ['solo', 'city'], aliases: 'Mdina' },
  // A Strange but Fascinating Road Trip Across Northwestern Saudi Arabia
  '69e9290edb21b74c90ce5f47': { stops: ['108841'], types: ['road'], aliases: 'AlUla Wadi Disah Umluj' },
  // Christiania
  '6956cb8ea64bf06ba06a7c22': { stops: ['2618425'], types: ['city', 'culture'], aliases: 'Christiania Copenhagen' },
  // Canada on a Budget: How to Travel the Great White North Without Brea
  '689262ec6e835a771c2f2472': { stops: ['6173331', '6167865', '6077243'], types: ['budget'] },
  // Everest Base Camp: A Guide to Trekking to the World's Highest Point
  '6714c98c6e835a771c2926b4': { stops: ['1283240'], types: ['outdoors'], aliases: 'Everest Base Camp Lukla' },
  // Safari in East African parks
  '6705477d6e835a771c28e3fe': { stops: ['184745'], types: ['outdoors'], aliases: 'Kenya Tanzania Serengeti' },
  // Camino de Santiago: a transformative journey to the tomb of Saint Ja
  '6702f22e6e835a771c28cbe7': { stops: ['3109642'], types: ['outdoors', 'transit'], aliases: 'Camino de Santiago' },
  // Tour of Patagonia’s national parks: Chile, Argentina
  '66ffc9de6e835a771c28c36f': { stops: ['3874958', '3858677'], types: ['outdoors'], aliases: 'Patagonia Torres del Paine Los Glaciares' },
  // Transformative Travel: Machu Picchu, Peru
  '66fdcb4b6e835a771c28b6a1': { stops: ['3941584'], types: ['outdoors', 'culture'], aliases: 'Machu Picchu Inca Trail' },
  // Transformative travel: Galapagos Islands
  '66fd92d9ffbdb8e8c2f93beb': { stops: ['3652764'], types: ['outdoors'], aliases: 'Galápagos Baltra' },
  // The ultimate guide to adventure tourism in Canada: Extreme sports, w
  '66f18952ffbdb8e8c2f8bcd0': { stops: ['6180144', '6173331'], types: ['outdoors'], aliases: 'British Columbia West Coast Trail' },
  // What are eco-hotels, and where can you find them in Canada?
  '66f17010ffbdb8e8c2f8b915': { stops: ['6325494'], types: ['stays'], aliases: 'Hôtel de Glace' },
  // Radomysl Castle: history, cultural heritage, and travel guide
  '66f0638effbdb8e8c2f8a24d': { stops: ['695912'], types: ['culture'], aliases: 'Radomysl Castle' },
  // Top Routes, Destinations, and Tips in New York
  '669b735464ce58ef2d9eac27': { stops: ['5128581', '5128723'], types: ['city', 'outdoors'], aliases: 'Adirondacks Finger Lakes NYC New York' },
  // Exploring Dracula's castle: a hauntingly historic tourist destinatio
  '66509348bd4ad8cfab66dae4': { stops: ['683890', '683844'], types: ['culture'], aliases: 'Bran Castle Transylvania Dracula' },
  // 23 цікаві місця в Києві
  '6b141560fde2876380da3ed5': { stops: ['703448'], types: ['city', 'culture'], aliases: 'Kyiv Kiev Київ Kijów' },
  // Ляльковий театр у Києві: сімейний день у замку на горі
  '6b0ea002a46be544b806521f': { stops: ['703448'], types: ['family', 'culture'], aliases: 'Kyiv Kiev Київ Kijów' },
  // Оперета, опера та балет у Києві: три сцени для музичного вечора
  '6b06b2075effd9f1ed1c958c': { stops: ['703448'], types: ['culture'], aliases: 'Kyiv Kiev Київ Kijów' },
  // Театри Києва: 10 сцен, афіші та квитки
  '6b053a0e5effd9f1ed1bebe5': { stops: ['703448'], types: ['culture'], aliases: 'Kyiv Kiev Київ Kijów' },
  // Christiania (Копенгаген): повний гід — історія, атмосфера, де зупини
  '68d6d5f6ca022d561a4162fc': { stops: ['2618425'], types: ['city', 'culture'], aliases: 'Christiania Copenhagen' },
  // Вільний театр "Нектар" у Чернігові, що варто знати
  '67a880346e835a771c2a98b8': { stops: ['710735'], types: ['culture'] },
  // Еверест Бейс Кемп: гайд для трекінгу до найвищої точки світу
  '6713e9906e835a771c29247d': { stops: ['1283011'], types: ['outdoors'], aliases: 'Everest Base Camp Lukla' },
  // Генеральна бібліотека сімейної історії в Солт-Лейк-Сіті і FamilySear
  '6707db0f6e835a771c28f311': { stops: ['5780993'], types: ['culture'], aliases: 'Salt Lake City' },
  // Дендрологічний парк "Софіївка" - чудо України
  '66fa91bdffbdb8e8c2f91a79': { stops: ['690688'], types: ['outdoors'] },
  // Тустань — середньовічна фортеця на скелях
  '66f9ac70ffbdb8e8c2f916de': { stops: ['693679'], types: ['culture', 'outdoors'], aliases: 'Tustan Urych' },
  // Подорож до Актовського каньйону - "український Гранд-Каньйон"
  '66f55634ffbdb8e8c2f8f147': { stops: ['713751'], types: ['outdoors'] },
  // Бакота, Україна -  місто під водою
  '66f2d9f4ffbdb8e8c2f8d13e': { stops: ['706950'], types: ['outdoors'], aliases: 'Bakota' },
  // Радомишльський замок: історія, культурна спадщина та поради для манд
  '66f06147ffbdb8e8c2f8a213': { stops: ['695912'], types: ['culture'], aliases: 'Radomysl Castle' },
  // Kuchnia polska w Warszawie: gdzie zjeść i ile to kosztuje
  '6b1561dffde2876380dc824e': { stops: ['756135'], types: ['food', 'city'], aliases: 'Warsaw Варшава Warszawa' },
  // 23 ciekawe miejsca w Kijowie: od Podola po Peczersk
  '6b1413b0fde2876380da30c1': { stops: ['703448'], types: ['city', 'culture'], aliases: 'Kyiv Kiev Київ Kijów' },
  // Muzea w Warszawie za darmo: kiedy warto zaplanować wizytę
  '6b126e30a46be544b80b92ae': { stops: ['756135'], types: ['culture', 'budget'], aliases: 'Warsaw Варшава Warszawa' },
  // Warszawa poza utartym szlakiem: podwórka, murale i parki
  '6b0546a95effd9f1ed1bfab2': { stops: ['756135'], types: ['city', 'culture'], aliases: 'Warsaw Варшава Warszawa' },
  // Everest Base Camp: przewodnik po trekkingu do najwyższego punktu Świ
  '6713f1136e835a771c2924f3': { stops: ['1283011'], types: ['outdoors'], aliases: 'Everest Base Camp Lukla' },
  // FamilySearch: Jak odkryć swoje korzenie – przewodnik po Bibliotece H
  '6707f1676e835a771c28f468': { stops: ['5780993'], types: ['culture'], aliases: 'Salt Lake City' },
  // Zamek w Radomyślu: historia, dziedzictwo kulturowe i przewodnik tury
  '66f06692ffbdb8e8c2f8a2a6': { stops: ['695912'], types: ['culture'], aliases: 'Radomysl Castle' },
};
