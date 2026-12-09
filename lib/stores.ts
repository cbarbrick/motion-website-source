// MOTION retail locations (wholesale directory). Coordinates are pre-geocoded so the
// store locator can sort by distance without an API call per store. If you add or move a
// store, update its lat/lng too (geocode the address — e.g. on maps.google.com, the URL
// shows the coordinates). Phone is optional; omit it when the store has none on file.
export interface Store {
  name: string
  street: string
  city: string
  state: string
  zip: string
  phone?: string
  lat: number
  lng: number
}

export const STORES: Store[] = [
  {
    name: 'Buds Tobacco & Vape',
    street: '2977 N Roan St',
    city: 'Johnson City', state: 'TN', zip: '37601',
    lat: 36.3470, lng: -82.3590,
  },
  {
    name: 'Stateline Market Mobil',
    street: '419 Hwy 23 S',
    city: 'Weber City', state: 'VA', zip: '24290',
    phone: '423-895-5957',
    lat: 36.6295, lng: -82.5710,
  },
  {
    name: 'Big Break',
    street: '498 US-23',
    city: 'Weber City', state: 'VA', zip: '24290',
    phone: '276-386-9075',
    lat: 36.6320, lng: -82.5720,
  },
  {
    name: 'Big Break Food',
    street: '81 US-23',
    city: 'Weber City', state: 'VA', zip: '24290',
    phone: '276-225-1245',
    lat: 36.6240, lng: -82.5680,
  },
  {
    name: 'Lake View Convenience Store',
    street: '4519 Bristol Hwy',
    city: 'Johnson City', state: 'TN', zip: '37601',
    phone: '423-282-6105',
    lat: 36.3760, lng: -82.3360,
  },
  {
    name: "Ian's Market 127 (Exxon)",
    street: '5923 Bristol Hwy',
    city: 'Piney Flats', state: 'TN', zip: '37686',
    lat: 36.4180, lng: -82.3060,
  },
  {
    name: 'Green Planet LLC',
    street: '3410 West End Ave',
    city: 'Nashville', state: 'TN', zip: '37203',
    phone: '615-900-7694',
    lat: 36.1435, lng: -86.8050,
  },


  // Minnesota (Bernick's distribution: Super One, Korner Store, Lucky Seven, Little Store, etc.)
  {
    name: 'Super One #801 Liquor',
    street: '707 Hwy 33 S',
    city: 'Cloquet', state: 'MN', zip: '55720',
    lat: 46.73192, lng: -92.46659,
  },
  {
    name: 'Hinckley Firehouse Liquor',
    street: '324 Fire Monument Rd',
    city: 'Hinckley', state: 'MN', zip: '55037',
    lat: 46.011, lng: -92.93498,
  },
  {
    name: 'Super One #811 Liquor',
    street: '208 N Central Ave',
    city: 'Duluth', state: 'MN', zip: '55807',
    lat: 46.7366, lng: -92.16612,
  },
  {
    name: 'Super One #808 Liquor',
    street: '5686 Miller Trunk Hwy',
    city: 'Duluth', state: 'MN', zip: '55811',
    lat: 46.83671, lng: -92.21773,
  },
  {
    name: 'Super One #537',
    street: '15 Aldrich Ave SW',
    city: 'Wadena', state: 'MN', zip: '56482',
    lat: 46.44114, lng: -95.13711,
  },
  {
    name: 'Super One #806 Liquor',
    street: '7895 Excelsior Rd #200',
    city: 'Baxter', state: 'MN', zip: '56425',
    lat: 46.35452, lng: -94.2391,
  },
  {
    name: 'Super One #535',
    street: '7895 Excelsior Rd #100',
    city: 'Baxter', state: 'MN', zip: '56425',
    lat: 46.35452, lng: -94.2391,
  },
  {
    name: 'Super One #555',
    street: '22418 State Hwy 6 Ste 100',
    city: 'Crosby', state: 'MN', zip: '',
    lat: 46.48218, lng: -93.95776,  // approx (city-level)
  },
  {
    name: 'Super One #575 Foods',
    street: '610 3rd St NW',
    city: 'Roseau', state: 'MN', zip: '56751',
    lat: 48.84797, lng: -95.77089,
  },
  {
    name: 'Super One Liquor',
    street: '22418 Hwy 18',
    city: 'Crosby', state: 'MN', zip: '',
    lat: 46.48218, lng: -93.95776,  // approx (city-level)
  },
  {
    name: 'Keyport Liquor',
    street: '2530 London Rd',
    city: 'Duluth', state: 'MN', zip: '55812',
    lat: 46.80815, lng: -92.06267,
  },
  {
    name: 'Super One Liquor',
    street: '1101 17th St S',
    city: 'Virginia', state: 'MN', zip: '55792',
    phone: '218-741-5024',
    // Corrected from the retailer's own address and embedded map (see docs/store-locator.md).
    lat: 47.50879, lng: -92.55120,
  },
  {
    name: 'Super One Liquor',
    street: '1101 E 37th St #14',
    city: 'Hibbing', state: 'MN', zip: '55746',
    lat: 47.40669, lng: -92.92721,
  },
  {
    name: 'Super One Liquor',
    street: '1606 Hwy 71',
    city: 'International Falls', state: 'MN', zip: '56649',
    lat: 48.58935, lng: -93.43978,
  },
  {
    name: 'Super One Foods',
    street: '1606 Hwy 71 Ste 200',
    city: 'International Falls', state: 'MN', zip: '56649',
    lat: 48.59364, lng: -93.43125,
  },
  {
    name: 'Knotty Pine Liquor',
    street: '417 N Broadway',
    city: 'Gilbert', state: 'MN', zip: '55741',
    lat: 47.48927, lng: -92.46461,
  },
  {
    name: 'The Outpost',
    street: '7031 Rice Lake Rd',
    city: 'Duluth', state: 'MN', zip: '55803',
    lat: 46.82281, lng: -92.1322,
  },
  {
    name: 'Super One #559 Foods',
    street: '205 8th St S',
    city: 'Walker', state: 'MN', zip: '56484',
    phone: '218-547-1624',
    lat: 47.1014, lng: -94.57826, // approximate city-level pin; directions use the verified street address
  },
  {
    name: 'Breakwall Bottle Shoppe',
    street: '1080 Hwy 61',
    city: 'Two Harbors', state: 'MN', zip: '55616',
    lat: 47.02375, lng: -91.69143,
  },
  {
    name: 'Little Store',
    street: '129 2nd Ave NE',
    city: 'Staples', state: 'MN', zip: '56479',
    lat: 46.35583, lng: -94.79902,
  },
  {
    name: 'Little Store',
    street: '202 Hwy 71 S',
    city: 'Eagle Bend', state: 'MN', zip: '56446',
    lat: 46.16675, lng: -95.03955,
  },
  {
    name: 'Little Store #04',
    street: '9670 E Hwy 2',
    city: 'Poplar', state: 'MN', zip: '',
    lat: 46.58663, lng: -94.69668,  // approx (city-level)
  },
  {
    name: 'Willeys Sports Shop',
    street: '46026 State Hwy 65',
    city: 'McGregor', state: 'MN', zip: '55760',
    lat: 46.6818, lng: -93.31685,
  },
  {
    name: 'Super One #538',
    street: '30585 Patriot Ave',
    city: 'Pequot Lakes', state: 'MN', zip: '56472',
    lat: 46.60302, lng: -94.30944,  // approx (city-level)
  },
  {
    name: 'Super One #536',
    street: '417 8th Ave NE',
    city: 'Brainerd', state: 'MN', zip: '56401',
    lat: 46.36417, lng: -94.17719,
  },
  {
    name: 'Little Store #3',
    street: '9050 Co Rd B',
    city: 'Hawthorne', state: 'MN', zip: '',
    lat: 45.00614, lng: -93.28651,  // approx (city-level)
  },
  {
    name: 'Super One Liquor Walker',
    street: '203 Minnesota Ave W',
    city: 'Walker', state: 'MN', zip: '56484',
    lat: 47.1014, lng: -94.57826,
  },
  {
    name: 'Little Store 05',
    street: '410 Hwy 6',
    city: 'Outing', state: 'MN', zip: '56662',
    lat: 46.81918, lng: -93.94415,
  },
  {
    name: '27 Liquors LLC',
    street: '2700 W Michigan St',
    city: 'Duluth', state: 'MN', zip: '55806',
    lat: 46.76037, lng: -92.13113,
  },
  {
    name: 'Super One #807 Liquor',
    street: '2202 E 2nd St #807',
    city: 'Superior', state: 'WI', zip: '54880',
    lat: 46.70514, lng: -92.04846,
  },
  {
    name: 'Presidents Korner Store',
    street: '3802 E 2nd St',
    city: 'Superior', state: 'WI', zip: '54880',
    lat: 46.68995, lng: -92.0262,
  },
  {
    name: 'Korner Store 200',
    street: '403 W Lake St',
    city: 'Chisholm', state: 'MN', zip: '55719',
    lat: 47.48938, lng: -92.88594,
  },
  {
    name: 'Lucky Seven Gen #33',
    street: '308 9th Ave W',
    city: 'Floodwood', state: 'MN', zip: '55736',
    lat: 46.92523, lng: -92.91901,
  },
  {
    name: 'Korner Store 700',
    street: '1301 Commonwealth Ave',
    city: 'Duluth', state: 'MN', zip: '55808',
    lat: 46.67045, lng: -92.22661,
  },
  {
    name: 'Korner Store 500',
    street: '401 Broadway St',
    city: 'Cloquet', state: 'MN', zip: '55720',
    lat: 46.72157, lng: -92.46261,
  },
  {
    name: 'Korner Store 561',
    street: '231 N Central Ave',
    city: 'Duluth', state: 'MN', zip: '55807',
    lat: 46.73679, lng: -92.16665,
  },
  {
    name: 'Korner Store 900',
    street: '88843 Warbler Ln',
    city: 'Sturgeon Lake', state: 'MN', zip: '55783',
    lat: 46.37399, lng: -92.7885,
  },
  {
    name: 'Korner Store 800',
    street: '1831 W Superior St',
    city: 'Duluth', state: 'MN', zip: '55806',
    lat: 46.76943, lng: -92.12181,
  },
  {
    name: 'Lucky Seven Gen #31',
    street: '203 Doddridge Ave',
    city: 'Cloquet', state: 'MN', zip: '55720',
    lat: 46.71313, lng: -92.46116,
  },
  {
    name: 'Lucky Seven Gen #32',
    street: '9303 Westgate Blvd',
    city: 'Proctor', state: 'MN', zip: '55810',
    lat: 46.72734, lng: -92.2182,
  },
  {
    name: 'Lucky Seven Gen #38',
    street: '1050 Hwy 73',
    city: 'Moose Lake', state: 'MN', zip: '55767',
    lat: 46.45437, lng: -92.76198,  // approx (city-level)
  },
  {
    name: 'Lucky Seven Gen #34',
    street: '3694 County Rd 6',
    city: 'Barnum', state: 'MN', zip: '55707',
    lat: 46.50506, lng: -92.67796,
  },
  {
    name: 'Lucky Seven Gen #37',
    street: '329 Fire Monument Rd',
    city: 'Hinckley', state: 'MN', zip: '55037',
    lat: 46.01158, lng: -92.9337,
  },
  {
    name: 'Super One #571',
    street: '5698 Miller Trunk Hwy',
    city: 'Duluth', state: 'MN', zip: '55811',
    lat: 46.80941, lng: -92.16621,
  },
  {
    name: 'Super One #576',
    street: '5401 Burning Tree Rd',
    city: 'Duluth', state: 'MN', zip: '55811',
    lat: 46.81029, lng: -92.17113,
  },
  {
    name: 'Super One #507',
    street: '707 Hwy 33 S',
    city: 'Cloquet', state: 'MN', zip: '55720',
    lat: 46.73192, lng: -92.46659,
  },
  {
    name: 'Super One #528',
    street: '1007 7th Ave',
    city: 'Two Harbors', state: 'MN', zip: '55616',
    lat: 47.02552, lng: -91.6788,
  },
  {
    name: 'Super One #457 Plaza',
    street: '15 S 13th Ave E',
    city: 'Duluth', state: 'MN', zip: '55802',
    lat: 46.79836, lng: -92.08226,
  },
  {
    name: 'Super One #509 Foods',
    street: '1111 17th St S',
    city: 'Virginia', state: 'MN', zip: '55792',
    phone: '218-741-7202',
    lat: 47.50879, lng: -92.55120, // approximate block-level pin; directions use the verified street address
  },
  {
    name: 'Super One #525 Foods',
    street: '1101 E 37th St',
    city: 'Hibbing', state: 'MN', zip: '55746',
    lat: 47.40737, lng: -92.92728,
  },
  {
    name: 'Super One #459 Foods',
    street: '601 4th St N',
    city: 'Virginia', state: 'MN', zip: '55792',
    lat: 47.52776, lng: -92.54293,
  },
  {
    name: 'Super One #565',
    street: '5300 Bristol St',
    city: 'Duluth', state: 'MN', zip: '55807',
    lat: 46.737, lng: -92.16418,
  },
  {
    name: 'Korner Store #100',
    street: '4704 Hermantown Rd',
    city: 'Duluth', state: 'MN', zip: '55811',
    lat: 46.78907, lng: -92.1753,
  },
  {
    name: 'Super One #530 Oaks',
    street: '1515 Oakes Ave',
    city: 'Superior', state: 'WI', zip: '54880',
    lat: 46.71993, lng: -92.10759,
  },
  {
    name: 'Woodland Marketplace',
    street: '4020 Woodland Ave',
    city: 'Duluth', state: 'MN', zip: '55803',
    lat: 46.85088, lng: -92.08122,
  },
  {
    name: 'Daves Oil Corp',
    street: '3045 County Rd 43',
    city: 'Willow River', state: 'MN', zip: '55795',
    lat: 46.32018, lng: -92.83831,  // approx (city-level)
  },
  {
    name: 'Super One #458 Kenwood',
    street: '1316 W Arrowhead Rd',
    city: 'Duluth', state: 'MN', zip: '55811',
    lat: 46.82117, lng: -92.09781,
  },
  {
    name: 'Super One #577',
    street: '2202 E 2nd St #577',
    city: 'Superior', state: 'WI', zip: '54880',
    lat: 46.70514, lng: -92.04846,
  },
  {
    name: 'Super One #455 Lakeside',
    street: '5928 E Superior St',
    city: 'Duluth', state: 'MN', zip: '55804',
    lat: 46.83807, lng: -92.01024,
  },
  {
    name: 'Super One #515 Foods',
    street: '2410 S Pokegama Ave',
    city: 'Grand Rapids', state: 'MN', zip: '55744',
    lat: 47.20871, lng: -93.52868,
  },
  {
    name: 'Super One #520 Foods',
    street: '503 NW 4th St',
    city: 'Grand Rapids', state: 'MN', zip: '55744',
    lat: 47.23602, lng: -93.53601,
  },
  {
    name: 'Garys Korner Store',
    street: '1331 Commonwealth Ave N',
    city: 'Duluth', state: 'MN', zip: '55808',
    lat: 46.67081, lng: -92.22661,
  },
  {
    name: 'Banning Junction',
    street: '60684 Hwy 23 E',
    city: 'Finlayson', state: 'MN', zip: '55735',
    lat: 46.17966, lng: -92.85411,
  },
  {
    name: 'Sathers Store',
    street: '47952 Hwy 65',
    city: 'McGregor', state: 'MN', zip: '',
    lat: 46.60772, lng: -93.29766,
  },
]

export const fullAddress = (s: Store) => `${s.street}, ${s.city}, ${s.state} ${s.zip}`

// Google Maps directions deep link (no API key needed for the link itself).
export const directionsUrl = (s: Store) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${s.name}, ${fullAddress(s)}`)}`

// Great-circle distance in miles (Haversine).
export function milesBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const toRad = (x: number) => (x * Math.PI) / 180
  const R = 3958.8
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}
