// Delivery jobs per city: [id, native title, title, text, item, start place, stops]. The picture for an id is in art.js.
export const JOBS = {
  chennai: [
    ['idli', 'சூடான இட்லி', 'Hot idli for the platform', 'A night-train crew is waiting for breakfast. The train leaves on time, with or without it.', 'Idli', 'ripon', ['victoria', 'central']],
    ['kaapi', 'கடற்கரை காபி', 'Coffee along the Marina', 'Two flasks of filter coffee, two thirsty regulars by the sea.', 'Filter coffee', 'senate', ['vivek', 'light']],
    ['malli', 'கோயில் மல்லி', 'Jasmine for Kapaleeshwarar', 'Fresh garlands from the lighthouse stalls to the temple before the evening lamps.', 'Jasmine', 'light', ['santhome', 'kapali']],
    ['meen', 'சைதை மீன்', 'Saidapet market run', 'From the market to Anna Salai and back to the temple street before the ice melts.', 'Fresh fish', 'saimarket', ['saimetro', 'karani']],
    ['paper', 'காலை நாளிதழ்', 'Morning papers', 'From Theekkathir to Mosque Garden, then under the railway through the Jones Road underpass to the temple.', 'Newspapers', 'theek', ['mgarden', 'karani']],
    ['parcel', 'பாலம் தாண்டி', 'Across the Adyar', 'A parcel from Panagal Maaligai over Maraimalai Adigal Bridge to Little Mount.', 'Parcel', 'panagal', ['marmalong', 'littlemount']],
  ],
  berlin: [
    ['brot', 'Frische Schrippen', 'Rolls for Lepsiusstraße', 'Warm rolls from the town hall bakery to a third-floor breakfast.', 'Schrippen', 'rathaus', ['lep']],
    ['kino', 'Popcorn-Notfall', 'Popcorn emergency', 'The Titania-Palast has run out. The film starts any minute.', 'Popcorn', 'schloss', ['bierpinsel', 'titania']],
    ['orchidee', 'Eine Orchidee', 'An orchid from the glasshouse', 'From the Botanischer Garten to the villa and on to Lepsiusstraße. No sudden braking.', 'Orchidee', 'tropen', ['villa', 'lep']],
    ['noten', 'Noten für die Orgel', 'Music for two organs', 'The organist forgot the score, twice.', 'Noten', 'lep', ['matth', 'rosen']],
  ],
};
// The last card on the home screen: no parcel, no clock
export const FREE = {
  chennai: ['free', 'சும்மா ஒரு சுற்று', 'Just ride', 'No parcel and no clock. Look around, and collect the places you pass.', '', 'kapali', []],
  berlin: ['free', 'Einfach losfahren', 'Just ride', 'No parcel and no clock. Look around, and collect the places you pass.', '', 'lep', []],
};
export const LEVEL = { easy: { hearts: 5, time: 1.75, name: ['எளிது', 'Leicht', 'Easy'] }, medium: { hearts: 3, time: 1.3, name: ['நடுத்தரம்', 'Mittel', 'Medium'] }, hard: { hearts: 2, time: 1.03, name: ['கடினம்', 'Schwer', 'Hard'] } };
const K = 'cityride.stars';
export const stars = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } };
export const saveStars = (id, n) => { const s = stars(); if ((s[id] || 0) < n) { s[id] = n; try { localStorage.setItem(K, JSON.stringify(s)); } catch { /* private mode */ } } };
