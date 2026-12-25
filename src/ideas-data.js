// Data of the "Solutions" page (3D Innovation Lab and the Save Symphonia Bay game), shared by the app (ideas.js)
// and the website build (scripts/build-web.mjs). Plain data only: no DOM, no language state. Text is [Greek, English].

// Colours follow the presentation slides: each step, prototype, role and indicator keeps its slide colour.
export const CYCLE = [
  { id: 'design', name: ['Σχεδιάζουμε', 'Design'], c: 'blue' },
  { id: 'build', name: ['Κατασκευάζουμε', 'Build'], c: 'green' },
  { id: 'test', name: ['Δοκιμάζουμε', 'Test'], c: 'orange' },
  { id: 'measure', name: ['Μετράμε', 'Measure'], c: 'red' },
  { id: 'improve', name: ['Βελτιώνουμε', 'Improve'], c: 'purple' },
];

// kind: what the project tackles (litter, data = measurements, life = sea life); the website filters by it.
export const PROTOTYPES = [
  { id: 'river-gate', kind: 'litter', c: 'blue', name: ['Έξυπνο Φράγμα Ποταμού', 'Smart River Gate'],
    does: ['Συγκρατεί τα απορρίμματα πριν φτάσουν στη θάλασσα.', 'Holds back litter before it reaches the sea.'],
    make: ['Στο Tinkercad: ένα πλαίσιο από κύβους και μια σχάρα με κάθετες ράβδους. Το νερό περνά, τα πλαστικά μένουν πίσω.', 'In Tinkercad: a frame of boxes and a grille of upright bars. Water flows through, plastics stay behind.'],
    test: ['Δοκιμή: σε ένα κανάλι με νερό, μετρήστε πόσα από 20 κομματάκια συγκρατεί.', 'Test: in a channel of water, count how many of 20 small pieces it holds back.'] },
  { id: 'waste-collector', kind: 'litter', c: 'green', name: ['Πλωτός Συλλέκτης Απορριμμάτων', 'Floating Waste Collector'],
    does: ['Συλλέγει απορρίμματα από την επιφάνεια της θάλασσας.', 'Collects litter from the surface of the sea.'],
    make: ['Στο Tinkercad: δύο κύλινδροι για πλωτήρες και ανάμεσά τους ένα καλάθι με τρύπες.', 'In Tinkercad: two cylinders as floats, with a basket full of holes between them.'],
    test: ['Δοκιμή: σε μια λεκάνη με νερό, μετρήστε πόσα κομματάκια μαζεύει σε ένα λεπτό.', 'Test: in a basin of water, count how many pieces it collects in one minute.'] },
  { id: 'coastal-station', kind: 'data', c: 'orange', name: ['Έξυπνος Παράκτιος Σταθμός', 'Smart Coastal Station'],
    does: ['Κάνει περιβαλλοντικές μετρήσεις στην ακτή.', 'Takes environmental measurements on the shore.'],
    make: ['Στο Tinkercad: ένα αδιάβροχο κουτί για micro:bit ή Arduino, με στήριγμα για ηλιακό πάνελ και αισθητήρες.', 'In Tinkercad: a waterproof box for a micro:bit or Arduino, with a mount for a solar panel and sensors.'],
    test: ['Δοκιμή: συγκρίνετε τις μετρήσεις του με ένα θερμόμετρο και καταγράψτε τες στην εφαρμογή.', 'Test: compare its readings with a thermometer and record them in the app.'] },
  { id: 'sand-sieve', kind: 'litter', c: 'purple', name: ['Κόσκινο Μικροπλαστικών', 'Microplastic Sand Sieve'],
    does: ['Ξεχωρίζει τα μικροπλαστικά από την άμμο της παραλίας.', 'Separates microplastics from beach sand.'],
    make: ['Στο Tinkercad: ένα τετράγωνο πλαίσιο με λαβές και πάτο από πλέγμα με τρύπες 1 έως 5 mm.', 'In Tinkercad: a square frame with handles and a mesh bottom with 1 to 5 mm holes.'],
    test: ['Δοκιμή: κοσκινίστε ένα κουβαδάκι άμμο και μετρήστε τα κομμάτια που μένουν πάνω στο πλέγμα.', 'Test: sieve one small bucket of sand and count the pieces left on the mesh.'] },
  { id: 'reef-module', kind: 'life', c: 'pink', name: ['Τεχνητός Ύφαλος', 'Artificial Reef Module'],
    does: ['Δίνει καταφύγιο στα ψάρια και επιφάνεια για να μεγαλώσει θαλάσσια ζωή.', 'Gives fish shelter and a surface for sea life to grow on.'],
    make: ['Στο Tinkercad: εξάγωνα κομμάτια με στρογγυλές τρύπες που στοιβάζονται. Το τελικό φτιάχνεται από πηλό ή τσιμέντο, όχι από πλαστικό.', 'In Tinkercad: hexagonal pieces with round holes that stack. The final one is made of clay or concrete, not plastic.'],
    test: ['Δοκιμή: σε ένα ενυδρείο, ελέγξτε ότι στέκεται σταθερά και ότι το νερό περνά από όλες τις τρύπες.', 'Test: in an aquarium, check that it stands steady and that water flows through every hole.'] },
  { id: 'turtle-guard', kind: 'life', c: 'green', name: ['Προστατευτικό Φωλιάς Χελώνας', 'Turtle Nest Guard'],
    does: ['Προστατεύει τα αυγά της Caretta caretta από ποδοπάτημα και ζώα.', 'Protects loggerhead turtle eggs from trampling and animals.'],
    make: ['Στο Tinkercad: ένας θόλος από πλέγμα, με ανοίγματα αρκετά μεγάλα για να βγουν τα χελωνάκια, και μια πινακίδα.', 'In Tinkercad: a mesh dome with gaps big enough for the hatchlings to get out, and a sign.'],
    test: ['Δοκιμή: ελέγξτε ότι ένα αντικείμενο 5 cm, όσο ένα χελωνάκι, περνά από τα ανοίγματα. Τις πραγματικές φωλιές τις προστατεύουν μόνο εθελοντές με άδεια.', 'Test: check that a 5 cm object, the size of a hatchling, passes through the gaps. Real nests are protected only by licensed volunteers.'] },
  { id: 'recycling-bin', kind: 'litter', c: 'blue', name: ['Έξυπνος Κάδος Ανακύκλωσης', 'Smart Recycling Bin'],
    does: ['Μετρά τι ανακυκλώνει το σχολείο και το δείχνει σε οθόνη LED.', 'Counts what the school recycles and shows it on an LED display.'],
    make: ['Στο Tinkercad: τρεις θήκες με χρωματιστά καπάκια και μια βάση για micro:bit στο μπροστινό μέρος.', 'In Tinkercad: three compartments with coloured lids and a micro:bit holder on the front.'],
    test: ['Δοκιμή: για μία εβδομάδα, συγκρίνετε τον μετρητή του micro:bit με μέτρημα στο χέρι.', 'Test: for one week, compare the micro:bit count with a count by hand.'] },
  { id: 'oil-boom', kind: 'litter', c: 'orange', name: ['Πλωτό Φράγμα Πετρελαίου', 'Oil Containment Boom'],
    does: ['Περικλείει μια πετρελαιοκηλίδα ώστε να μην απλωθεί.', 'Surrounds an oil spill so it cannot spread.'],
    make: ['Στο Tinkercad: πλωτήρες στη σειρά, ενωμένοι με αρθρώσεις ώστε να σχηματίζουν κύκλο.', 'In Tinkercad: a row of floats joined with hinges so they can form a ring.'],
    test: ['Δοκιμή: σε μια λεκάνη, ρίξτε λίγο μαγειρικό λάδι μέσα στον κύκλο, κάντε κύματα και δείτε αν μένει μέσα.', 'Test: in a basin, pour a little cooking oil inside the ring, make waves and see if it stays inside.'] },
  { id: 'drain-filter', kind: 'litter', c: 'purple', name: ['Φίλτρο Φρεατίου', 'Storm Drain Filter'],
    does: ['Πιάνει τα σκουπίδια του δρόμου πριν η βροχή τα πάει στη θάλασσα.', 'Catches street litter before the rain carries it to the sea.'],
    make: ['Στο Tinkercad: ένα καλάθι από πλέγμα που χωρά κάτω από τη σχάρα του φρεατίου και βγαίνει για άδειασμα.', 'In Tinkercad: a mesh basket that fits under the drain grate and lifts out for emptying.'],
    test: ['Δοκιμή: ρίξτε νερό με φύλλα και καπάκια στη σχάρα και μετρήστε πόσα κράτησε το καλάθι.', 'Test: pour water with leaves and bottle caps through the grate and count how many the basket kept.'] },
  { id: 'smart-buoy', kind: 'data', c: 'red', name: ['Έξυπνη Σημαδούρα', 'Smart Buoy'],
    does: ['Μετρά τη θερμοκρασία και τη θολότητα του νερού στη θάλασσα και στέλνει τα δεδομένα.', 'Measures water temperature and cloudiness at sea and sends the data.'],
    make: ['Στο Tinkercad: ένα αδιάβροχο σώμα σημαδούρας με θήκη για micro:bit, μικρό ηλιακό πάνελ και κεραία.', 'In Tinkercad: a waterproof buoy body with a micro:bit holder, a small solar panel and an antenna.'],
    test: ['Δοκιμή: αφήστε τη να επιπλέει μία ώρα σε μια λεκάνη. Μένει όρθια; Μπαίνει νερό μέσα;', 'Test: leave it floating for an hour in a basin. Does it stay upright? Does water get in?'] },
  { id: 'fish-camera', kind: 'data', c: 'blue', name: ['Υποβρύχια Κάμερα Ψαριών', 'Underwater Fish Camera'],
    does: ['Τραβά φωτογραφίες ψαριών για να τις αναγνωρίσει η BlueVision AI.', 'Takes photos of fish for BlueVision AI to identify.'],
    make: ['Στο Tinkercad: ένα αδιάβροχο κουτί με διάφανο παράθυρο για την κάμερα, πάνω σε τρίποδο που βαραίνει με πέτρες.', 'In Tinkercad: a waterproof box with a clear window for the camera, on a tripod weighed down with stones.'],
    test: ['Δοκιμή: σε ένα ενυδρείο, μετρήστε πόσες από 10 φωτογραφίες είναι αρκετά καθαρές για την AI.', 'Test: in an aquarium, count how many of 10 photos are clear enough for the AI.'] },
  { id: 'eco-mooring', kind: 'life', c: 'green', name: ['Οικολογική Αγκυροβόληση', 'Eco Mooring'],
    does: ['Δένει τα σκάφη χωρίς οι άγκυρες να ξεριζώνουν την Ποσειδωνία.', 'Moors boats without anchors tearing up the seagrass.'],
    make: ['Στο Tinkercad: μια βίδα με έλικα που μπαίνει στην άμμο, με κρίκο για το σχοινί της σημαδούρας.', 'In Tinkercad: a helical screw that twists into the sand, with a ring for the buoy rope.'],
    test: ['Δοκιμή: βιδώστε τη σε ένα κουτί με άμμο και μετρήστε με δυναμόμετρο πόση δύναμη χρειάζεται για να βγει.', 'Test: screw it into a box of sand and measure with a spring scale how much force it takes to pull out.'] },
];

// Where the litter comes from: every kind the app counts (ITEM_KEYS in app.js) with its usual way to the sea, the designs of
// the Lab that stop it there, and what everybody can do today. from: its name inside a sentence. `other` has no known origin, so it is in none of them.
export const SOURCES = [
  { id: 'smoke', kinds: ['butts', 'packs', 'lighters'], models: ['drain-filter'], name: ['Κάπνισμα', 'Smoking'], from: ['από το κάπνισμα', 'from smoking'],
    way: ['Τα αποτσίγαρα πέφτουν στην άμμο ή στον δρόμο, και η βροχή τα κατεβάζει στη θάλασσα από τα φρεάτια.', 'Butts are dropped on the sand or in the street, and the rain washes them into the sea through the storm drains.'],
    today: ['Τασάκια στην είσοδο της παραλίας.', 'Ashtrays at the entrance to the beach.'] },
  { id: 'food', kinds: ['caps', 'straws', 'wrappers', 'bottles', 'bags', 'cups', 'sticks', 'glass', 'paper', 'cans'], models: ['river-gate', 'recycling-bin'], name: ['Φαγητό, ποτό, ψώνια', 'Food, drink, shopping'], from: ['από φαγητό, ποτό και ψώνια', 'from food, drink and shopping'],
    way: ['Ό,τι μένει πίσω στην παραλία ή στον δρόμο, το παίρνουν ο αέρας και η βροχή.', 'What is left behind on the beach or in the street is taken by the wind and the rain.'],
    today: ['Παγούρι αντί για πλαστικό μπουκάλι.', 'A refillable bottle instead of a plastic one.'] },
  { id: 'broken', kinds: ['pieces', 'foam', 'sheets'], models: ['sand-sieve'], name: ['Σπασμένα πλαστικά', 'Broken plastics'], from: ['από πλαστικά που έσπασαν', 'from plastics that broke up'],
    way: ['Ο ήλιος και τα κύματα έσπασαν μεγαλύτερα πλαστικά και φελιζόλ. Από πού ήρθαν, δεν φαίνεται πια.', 'The sun and the waves broke up bigger plastics and polystyrene. Where they came from can no longer be seen.'],
    today: ['Μαζεύουμε τα μεγάλα κομμάτια πριν σπάσουν.', 'Pick up the big pieces before they break.'] },
  { id: 'fishing', kinds: ['string'], models: ['waste-collector'], name: ['Ψάρεμα και σκάφη', 'Fishing and boats'], from: ['από ψάρεμα και σκάφη', 'from fishing and boats'],
    way: ['Σχοινιά και δίχτυα κόβονται ή πέφτουν στο νερό από βάρκες, λιμάνια και ιχθυοκαλλιέργειες.', 'Ropes and nets are cut loose or lost in the water from boats, harbours and fish farms.'],
    today: ['Ένας κάδος στο λιμάνι για παλιά σχοινιά και δίχτυα.', 'A bin at the harbour for old ropes and nets.'] },
  { id: 'toilet', kinds: ['buds'], models: [], name: ['Τουαλέτα', 'The toilet'], from: ['από την τουαλέτα', 'from the toilet'],
    way: ['Όσες μπατονέτες πέφτουν στη λεκάνη μπορεί να φτάσουν ως τη θάλασσα: είναι τόσο λεπτές, που περνούν από τις σχάρες του βιολογικού καθαρισμού.', 'Cotton buds that are flushed away can get as far as the sea: they are so thin that they slip through the screens of the sewage works.'],
    today: ['Οι μπατονέτες στον κάδο, ποτέ στη λεκάνη.', 'Cotton buds go in the bin, never down the toilet.'] },
];
// How much of what was counted came which way, the most first. beaches: what was counted at each, { kind: number }. Of
// several, each one counts the same, or the dirtiest would speak for all. n: how many pieces, if it is one beach.
export function origins(beaches) {
  const counted = beaches.map(b => [b, sum(b)]).filter(([, n]) => n > 0), part = k => counted.reduce((a, [b, n]) => a + (b[k] ?? 0) / n, 0) / counted.length;
  const ways = SOURCES.map(s => ({ ...s, kinds: s.kinds.map(k => [k, part(k)]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]) }))
    .map(s => ({ ...s, share: s.kinds.reduce((a, [, v]) => a + v, 0) })).filter(s => s.share > 0).sort((a, b) => b.share - a.share);
  return { ways, other: Math.max(0, 1 - ways.reduce((a, s) => a + s.share, 0)), beaches: counted.length, n: counted.length === 1 ? counted[0][1] : null };
}
// n pictures for a way: its kinds, each as often as its part in it (the largest remainders get what is left).
export function pictures({ kinds, share }, n) {
  const want = kinds.map(([k, v]) => [k, v / share * n]), out = want.map(([k, v]) => [k, Math.floor(v + 1e-9)]);
  const left = want.map(([, v], i) => [v - out[i][1], i]).sort((a, b) => b[0] - a[0]);
  for (let i = 0, missing = n - out.reduce((a, [, v]) => a + v, 0); i < missing; i++) out[left[i][1]][1]++;
  return out.flatMap(([k, v]) => Array(v).fill(k));
}

export const METERS = [
  ['ocean', ['Υγεία Θάλασσας', 'Ocean Health'], 'blue'],
  ['bio', ['Βιοποικιλότητα', 'Biodiversity'], 'green'],
  ['community', ['Κοινότητα', 'Community'], 'pink'],
  ['economy', ['Γαλάζια Οικονομία', 'Blue Economy'], 'orange'],
];
// They go from 0 to 10. fx: what a card or a decision adds to them.
export const change = (m, fx) => { for (const k in fx) m[k] = Math.max(0, Math.min(10, m[k] + fx[k])); };

// Each role argues for the option that scores best by its own priorities, so the team doesn't always agree.
export const ROLES = [
  { name: ['Θαλάσσιος Επιστήμονας', 'Marine Scientist'], n: 1, c: 'blue', why: ['Προστατεύει τη θάλασσα και τη ζωή της.', 'Protects the sea and its life.'],
    score: (fx, cost) => 2 * (fx.ocean ?? 0) + 2 * (fx.bio ?? 0) - cost * .2 },
  { name: ['Ειδικός AI και Δεδομένων', 'AI & Data Specialist'], n: 2, c: 'purple', why: ['Κοιτάζει το συνολικό αποτέλεσμα στα δεδομένα.', 'Looks at the overall result in the data.'],
    score: (fx, cost) => sum(fx) - cost * .3 },
  { name: ['Υπεύθυνος Λήψης Αποφάσεων', 'Decision Maker'], n: 3, c: 'green', why: ['Προσέχει τον προϋπολογισμό και τον πιο αδύναμο δείκτη.', 'Watches the budget and the weakest indicator.'],
    score: (fx, cost, m) => 3 * (fx[weakest(m)] ?? 0) + sum(fx) - cost * .8 },
  { name: ['Εκπρόσωπος των Πολιτών', 'Citizens\' Representative'], n: 4, c: 'orange', why: ['Μιλά για τους κατοίκους και τις δουλειές τους.', 'Speaks for the residents and their jobs.'],
    score: (fx, cost) => 2 * (fx.community ?? 0) + 2 * (fx.economy ?? 0) - cost * .3 },
];

export const sum = fx => Object.values(fx).reduce((a, b) => a + b, 0);

export const weakest = m => METERS.map(([k]) => k).reduce((a, b) => (m[b] < m[a] ? b : a));

// The event cards: the eight of the board game, then eight more. `hit` happens as the card is drawn; then the team picks one option.
// A negative cost is income (tourism, tours). Balance (simulated on random decks): each mode can be won on 95%+ of decks; random choices save the bay about 1 in 10 games.
export const EVENTS = [
  { id: 'plastic', title: ['Έκτακτη Εμφάνιση Πλαστικών', 'Plastic Surge'], hit: { ocean: -1 },
    text: ['Μετά από δυνατό αέρα, η ακτή γέμισε πλαστικά μπουκάλια και σακούλες.', 'After a strong wind, the shore is covered in plastic bottles and bags.'],
    options: [
      { text: ['Καθαρισμός με εθελοντές και τον Πλωτό Συλλέκτη', 'Clean-up with volunteers and the Floating Collector'], cost: 2, fx: { ocean: 2, community: 1 } },
      { text: ['Το αφήνουμε για αργότερα', 'Leave it for later'], cost: 0, fx: { bio: -1, economy: -1 } }] },
  { id: 'storm', title: ['Ακραία Καταιγίδα', 'Extreme Storm'], hit: { ocean: -1, economy: -1 },
    text: ['Η καταιγίδα φέρνει απορρίμματα από το ποτάμι και χαλάει την προβλήτα.', 'The storm washes litter down the river and damages the pier.'],
    options: [
      { text: ['Κατασκευή του Έξυπνου Φράγματος Ποταμού', 'Build the Smart River Gate'], cost: 3, fx: { ocean: 2, bio: 1 } },
      { text: ['Γρήγορη επισκευή μόνο της προβλήτας', 'Quick repair of the pier only'], cost: 1, fx: { economy: 1 } }] },
  { id: 'oil', title: ['Πετρελαιοκηλίδα', 'Oil Spill'], hit: { ocean: -2, bio: -1 },
    text: ['Ένα πλοίο έχασε καύσιμα κοντά στον κόλπο.', 'A ship has leaked fuel near the bay.'],
    options: [
      { text: ['Πλωτά φράγματα και ειδικό συνεργείο καθαρισμού', 'Floating booms and an expert clean-up crew'], cost: 3, fx: { ocean: 2, bio: 1, community: 1 } },
      { text: ['Αφήνουμε τη θάλασσα να το διαλύσει', 'Let the sea break it up'], cost: 0, fx: { bio: -1, economy: -1, community: -1 } }] },
  { id: 'turtle', title: ['Φωλιά Χελώνας', 'Turtle Nest'], hit: {},
    text: ['Μια θαλάσσια χελώνα Caretta caretta γέννησε στην πιο πολυσύχναστη παραλία.', 'A loggerhead sea turtle has laid eggs on the busiest beach.'],
    options: [
      { text: ['Προστατεύουμε τη φωλιά και κλείνουμε ένα κομμάτι της παραλίας', 'Protect the nest and close part of the beach'], cost: 1, fx: { bio: 2, economy: -1 } },
      { text: ['Η παραλία μένει ανοιχτή για όλους', 'Keep the beach open to everyone'], cost: 0, fx: { bio: -2, economy: 1 } }] },
  { id: 'tourists', title: ['Τουριστική Έξαρση', 'Tourist Boom'], hit: { ocean: -1 },
    text: ['Διπλάσιοι επισκέπτες φέτος: περισσότερα έσοδα, αλλά και περισσότερα σκουπίδια.', 'Twice the visitors this year: more income, but more litter too.'],
    options: [
      { text: ['Όριο επισκεπτών και κάδοι ανακύκλωσης', 'A visitor limit and recycling bins'], cost: 1, fx: { ocean: 1, bio: 1 } },
      { text: ['Καλωσορίζουμε όλους και εισπράττουμε τέλη', 'Welcome everyone and collect fees'], cost: -3, fx: { economy: 2, ocean: -1, bio: -1 } }] },
  { id: 'discovery', title: ['Ανακάλυψη Νέας Βιοποικιλότητας', 'New Biodiversity Found'], hit: {},
    text: ['Δύτες βρήκαν ένα σπάνιο λιβάδι Ποσειδωνίας γεμάτο ζωή.', 'Divers have found a rare seagrass meadow full of life.'],
    options: [
      { text: ['Θαλάσσια προστατευόμενη περιοχή', 'A marine protected area'], cost: 2, fx: { bio: 2, ocean: 1, economy: -1 } },
      { text: ['Οικοτουριστικές βόλτες με σκάφος', 'Eco-tourism boat tours'], cost: -2, fx: { economy: 2, community: 1, bio: -1 } }] },
  { id: 'copernicus', title: ['Ειδοποίηση Copernicus', 'Copernicus Alert'], hit: {}, peek: true,
    text: ['Οι δορυφόροι Copernicus δείχνουν ζεστά νερά και άνθιση φυκιών που πλησιάζει τον κόλπο.', 'Copernicus satellites show warm water and an algae bloom heading for the bay.'],
    options: [
      { text: ['Δρούμε νωρίς: Έξυπνος Παράκτιος Σταθμός και λιγότερα λύματα', 'Act early: a Smart Coastal Station and less runoff'], cost: 2, fx: { ocean: 1, bio: 1 } },
      { text: ['Περιμένουμε να δούμε τι θα γίνει', 'Wait and see'], cost: 0, fx: { ocean: -2, bio: -1 } }] },
  { id: 'ai-error', title: ['Σφάλμα Τεχνητής Νοημοσύνης', 'AI Error'], hit: {},
    text: ['Η BlueVision AI πέρασε πλαστικά για φυσικά υλικά και η παραλία φαίνεται καθαρή ενώ δεν είναι.', 'BlueVision AI took plastics for natural materials, so the beach looks clean when it isn\'t.'],
    options: [
      { text: ['Οι μαθητές ελέγχουν και διορθώνουν τις φωτογραφίες', 'Students check and correct the photos'], cost: 1, fx: { community: 1, ocean: 1 } },
      { text: ['Εμπιστευόμαστε την AI', 'Trust the AI'], cost: 0, fx: { ocean: -2, community: -1 } }] },
  { id: 'heatwave', title: ['Θαλάσσιος Καύσωνας', 'Marine Heatwave'], hit: { bio: -1 },
    text: ['Το νερό ζεσταίνεται πολύ και τα ψάρια και η Ποσειδωνία υποφέρουν.', 'The water gets very warm, and the fish and seagrass suffer.'],
    options: [
      { text: ['Παύση αλιείας για έναν μήνα και παρακολούθηση με την Έξυπνη Σημαδούρα', 'Pause fishing for a month and watch the water with the Smart Buoy'], cost: 2, fx: { bio: 2, ocean: 1, economy: -1 } },
      { text: ['Συνεχίζουμε κανονικά', 'Carry on as usual'], cost: 0, fx: { bio: -1, economy: 1 } }] },
  { id: 'nets', title: ['Χαμένα Δίχτυα', 'Ghost Nets'], hit: { bio: -1 },
    text: ['Παλιά δίχτυα έχουν πιαστεί στα βράχια και παγιδεύουν ψάρια και χελώνες.', 'Old fishing nets are caught on the rocks, trapping fish and turtles.'],
    options: [
      { text: ['Δύτες τα βγάζουν και τα δίχτυα ανακυκλώνονται', 'Divers remove them and the nets are recycled'], cost: 2, fx: { bio: 2, community: 1 } },
      { text: ['Τα αφήνουμε εκεί', 'Leave them there'], cost: 0, fx: { bio: -1, ocean: -1 } }] },
  { id: 'sewage', title: ['Διαρροή Λυμάτων', 'Sewage Overflow'], hit: { ocean: -1 },
    text: ['Μετά τη βροχή, ο παλιός αγωγός ξεχείλισε στη θάλασσα.', 'After the rain, the old pipe overflowed into the sea.'],
    options: [
      { text: ['Φίλτρα Φρεατίων και επισκευή του αγωγού', 'Drain Filters and a pipe repair'], cost: 3, fx: { ocean: 2, community: 1 } },
      { text: ['Κλείνουμε την παραλία για μια εβδομάδα', 'Close the beach for a week'], cost: 0, fx: { ocean: 1, economy: -1, community: -1 } }] },
  { id: 'festival', title: ['Γιορτή της Θάλασσας', 'Sea Festival'], hit: {},
    text: ['Ο δήμος οργανώνει μεγάλη γιορτή στην παραλία.', 'The town is holding a big festival on the beach.'],
    options: [
      { text: ['Γιορτή χωρίς σκουπίδια, με κάδους ανακύκλωσης', 'A zero-waste festival with recycling bins'], cost: 1, fx: { community: 2, ocean: 1 } },
      { text: ['Μεγάλη γιορτή με χορηγούς', 'A big festival with sponsors'], cost: -2, fx: { economy: 2, community: 1, ocean: -1 } }] },
  { id: 'grant', title: ['Ευρωπαϊκή Χρηματοδότηση', 'EU Grant'], hit: {},
    text: ['Ανοίγει πρόγραμμα της ΕΕ για έργα στις ακτές.', 'An EU programme opens for coastal projects.'],
    options: [
      { text: ['Γράφουμε πρόταση με τα δεδομένα του BlueGuardian', 'Write a proposal using BlueGuardian data'], cost: -3, fx: { community: 1 } },
      { text: ['Ζητάμε χρήματα για νέα μαρίνα', 'Ask for money for a new marina'], cost: -4, fx: { economy: 2, bio: -1, ocean: -1 } }] },
  { id: 'jellyfish', title: ['Έξαρση Μεδουσών', 'Jellyfish Bloom'], hit: { economy: -1 },
    text: ['Εκατοντάδες μέδουσες έφτασαν στις παραλίες και οι λουόμενοι φεύγουν.', 'Hundreds of jellyfish have reached the beaches and swimmers are leaving.'],
    options: [
      { text: ['Δίχτυα στις ζώνες κολύμβησης και ενημέρωση των επισκεπτών', 'Nets around swimming areas and signs for visitors'], cost: 1, fx: { economy: 1, community: 1 } },
      { text: ['Δεν κάνουμε τίποτα', 'Do nothing'], cost: 0, fx: { economy: -1, community: -1 } }] },
  { id: 'invasive', title: ['Εισβολή Λαγοκέφαλου', 'Invasive Pufferfish'], hit: { bio: -1 },
    text: ['Ο τοξικός λαγοκέφαλος ήρθε από την Ερυθρά Θάλασσα και τρώει τα ντόπια ψάρια.', 'The toxic silver-cheeked toadfish came from the Red Sea and eats the local fish.'],
    options: [
      { text: ['Οι ψαράδες τον αλιεύουν και οι πολίτες τον καταγράφουν στην εφαρμογή', 'Fishers catch it and citizens log sightings in the app'], cost: 1, fx: { bio: 1, community: 1 } },
      { text: ['Περιμένουμε να φύγει μόνος του', 'Wait for it to leave on its own'], cost: 0, fx: { bio: -1, economy: -1 } }] },
  { id: 'cleanup', title: ['Ημέρα Καθαρισμού', 'Clean-up Day'], hit: {},
    text: ['Όλο το σχολείο θέλει να βοηθήσει στον καθαρισμό της ακτής.', 'The whole school wants to help clean the shore.'],
    options: [
      { text: ['Καθαρισμός και καταγραφή των απορριμμάτων στο BlueGuardian', 'Clean up and log the litter in BlueGuardian'], cost: 1, fx: { ocean: 2, community: 1 } },
      { text: ['Μόνο αφίσες ενημέρωσης', 'Awareness posters only'], cost: 0, fx: { community: 1 } }] },
];


export const INCOME = 1;
export const MODES = {
  mini: { name: ['Μικρό', 'Mini'], rounds: 5, coins: 3, start: 6 },
  classic: { name: ['Κλασικό', 'Classic'], rounds: 8, coins: 4, start: 5 },
  big: { name: ['Μεγάλο', 'Big'], rounds: 12, coins: 5, start: 5 },
};

export const LEVELS = {
  easy: { name: ['Εύκολο', 'Easy'], coins: 2, start: 1 },
  normal: { name: ['Κανονικό', 'Normal'], coins: 0, start: 0 },
  hard: { name: ['Δύσκολο', 'Hard'], coins: -2, start: 0 },
};

// How the bay did in a game: its indicators at the start and after every round, played again from the decisions.
export function course({ deck, log, round, start }) {
  const m = Object.fromEntries(METERS.map(([k]) => [k, start])), all = [{ ...m }];
  for (let n = 0; n <= round; n++) {
    const card = EVENTS.find(e => e.id === deck[n]);
    change(m, card.hit);
    change(m, card.options[log[n]]?.fx); // lost before the decision: there is none
    all.push({ ...m });
  }
  return all;
}
