// "Solutions" page, Quiz: ten questions about beach litter, drawn from the bank below. The first option is
// the right one (shown shuffled). Some numbers come from the reference beaches (preset/beaches.json).
import { lang } from './i18n.js';

const L = pair => pair[lang === 'el' ? 0 : 1];
const $ = s => document.querySelector(s);
const icon = name => `<svg class="i" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const ROUND = 10;

// Facts from the reference surveys, for the questions that use them. Null until loaded.
let facts = null;
const factsReady = fetch('./preset/beaches.json').then(r => r.json()).then(rows => {
  const latest = [...Map.groupBy(rows, r => r.site).values()].map(rs => rs.reduce((a, b) => (b.visited_at > a.visited_at ? b : a)));
  const sum = key => rows.reduce((acc, r) => { for (const [k, x] of Object.entries(r[key] ?? {})) acc[k] = (acc[k] ?? 0) + x; return acc; }, {});
  const items = sum('items'), mats = sum('materials');
  const all = o => Object.values(o).reduce((a, b) => a + b, 0);
  const phs = rows.map(r => r.ph).filter(x => x != null);
  facts = {
    beaches: latest.length, over: latest.filter(r => r.litter > 20).length,
    butts: Math.round((items.butts / all(items)) * 100), plastic: Math.round((mats.plastic / all(mats)) * 100),
    ph: (phs.reduce((a, b) => a + b, 0) / phs.length).toFixed(2),
  };
}).catch(() => {});

// Each question: q, options (right one first), why. Functions get the facts above.
const BANK = [
  { q: ['Ποιο αντικείμενο βρίσκεται πιο συχνά στις ελληνικές παραλίες;', 'Which item is found most often on Greek beaches?'],
    a: [['Αποτσίγαρα', 'Cigarette butts'], ['Πλαστικά μπουκάλια', 'Plastic bottles'], ['Γυάλινα μπουκάλια', 'Glass bottles'], ['Κουτάκια αναψυκτικών', 'Drink cans']],
    why: f => [`Είναι το ${f.butts}% όλων των αντικειμένων στις έρευνες των ελληνικών παραλιών.`, `They are ${f.butts}% of all items in the surveys of Greek beaches.`] },
  { q: ['Ποιο είναι το όριο της ΕΕ για μια καθαρή παραλία;', 'What is the EU limit for a clean beach?'],
    a: [['20 αντικείμενα ανά 100 m', '20 items per 100 m'], ['100 αντικείμενα ανά 100 m', '100 items per 100 m'], ['500 αντικείμενα ανά 100 m', '500 items per 100 m'], ['Κανένα αντικείμενο', 'No items at all']],
    why: () => ['Το όρισε η ΕΕ το 2020, με την Οδηγία για τη θαλάσσια στρατηγική (MSFD).', 'The EU set it in 2020, under the Marine Strategy Framework Directive (MSFD).'] },
  { q: f => [`Πόσες από τις ${f.beaches} ελληνικές παραλίες αναφοράς είναι πάνω από το όριο της ΕΕ;`, `How many of the ${f.beaches} Greek reference beaches are above the EU limit?`],
    a: f => [[`${f.over}`, `${f.over}`], [`${Math.round(f.beaches / 2)}`, `${Math.round(f.beaches / 2)}`], ['10', '10'], ['Καμία', 'None']],
    why: () => ['Στην τελευταία μέτρηση κάθε παραλίας. Δείτε τις όλες στον κοινό χάρτη.', 'At the latest record of each beach. See them all on the common map.'] },
  { q: ['Τι ποσοστό των απορριμμάτων στις ελληνικές παραλίες είναι πλαστικό;', 'What share of the litter on Greek beaches is plastic?'],
    a: f => [[`Περίπου ${f.plastic}%`, `About ${f.plastic}%`], ['Περίπου 50%', 'About 50%'], ['Περίπου 25%', 'About 25%'], ['Περίπου 10%', 'About 10%']],
    why: () => ['Το πλαστικό είναι ελαφρύ, φθηνό και δεν λιώνει στη θάλασσα: γι’ αυτό μαζεύεται.', 'Plastic is light and cheap and does not break down in the sea: so it piles up.'] },
  { q: ['Πόσο μένει στη θάλασσα ένα πλαστικό μπουκάλι;', 'How long does a plastic bottle last in the sea?'],
    a: [['Περίπου 450 χρόνια', 'About 450 years'], ['Περίπου 10 χρόνια', 'About 10 years'], ['Περίπου 1 χρόνο', 'About 1 year'], ['Περίπου 50 χρόνια', 'About 50 years']],
    why: () => ['Εκτίμηση της NOAA. Και τότε δεν εξαφανίζεται: γίνεται μικροπλαστικά.', 'A NOAA estimate. Even then it does not go away: it turns into microplastics.'] },
  { q: ['Πόσο μένει στη θάλασσα μια πετονιά ψαρέματος;', 'How long does fishing line last in the sea?'],
    a: [['Περίπου 600 χρόνια', 'About 600 years'], ['Περίπου 6 μήνες', 'About 6 months'], ['Περίπου 20 χρόνια', 'About 20 years'], ['Περίπου 60 χρόνια', 'About 60 years']],
    why: () => ['Εκτίμηση της NOAA. Τα χαμένα δίχτυα και οι πετονιές παγιδεύουν ψάρια, χελώνες και πουλιά.', 'A NOAA estimate. Lost nets and lines trap fish, turtles and birds.'] },
  { q: ['Πόσο μένει στη θάλασσα ένα κουτάκι αλουμινίου;', 'How long does an aluminium can last in the sea?'],
    a: [['Περίπου 200 χρόνια', 'About 200 years'], ['Περίπου 2 χρόνια', 'About 2 years'], ['Περίπου 20 χρόνια', 'About 20 years'], ['Περίπου 2.000 χρόνια', 'About 2,000 years']],
    why: () => ['Εκτίμηση της NOAA. Το αλουμίνιο όμως ανακυκλώνεται ξανά και ξανά.', 'A NOAA estimate. Aluminium can be recycled again and again, though.'] },
  { q: ['Πόσο μένει στη θάλασσα ένα ποτήρι από φελιζόλ;', 'How long does a polystyrene foam cup last in the sea?'],
    a: [['Περίπου 50 χρόνια', 'About 50 years'], ['Περίπου 1 εβδομάδα', 'About 1 week'], ['Περίπου 1 χρόνο', 'About 1 year'], ['Περίπου 1.000 χρόνια', 'About 1,000 years']],
    why: () => ['Εκτίμηση της NOAA. Το φελιζόλ θρυμματίζεται εύκολα σε μικρά λευκά κομμάτια.', 'A NOAA estimate. Foam crumbles easily into small white pieces.'] },
  { q: ['Από τι είναι φτιαγμένο το φίλτρο ενός τσιγάρου;', 'What is a cigarette filter made of?'],
    a: [['Από πλαστικό (οξική κυτταρίνη)', 'Plastic (cellulose acetate)'], ['Από βαμβάκι', 'Cotton'], ['Από χαρτί', 'Paper'], ['Από ξύλο', 'Wood']],
    why: () => ['Είναι πλαστικό και αφήνει τοξικές ουσίες στο νερό.', 'It is a plastic, and it releases toxic substances into the water.'] },
  { q: ['Τα μικροπλαστικά είναι κομμάτια μικρότερα από:', 'Microplastics are pieces smaller than:'],
    a: [['5 χιλιοστά', '5 millimetres'], ['5 εκατοστά', '5 centimetres'], ['50 εκατοστά', '50 centimetres'], ['1 μέτρο', '1 metre']],
    why: () => ['Πολλά δεν φαίνονται καν με γυμνό μάτι, και τα τρώνε ψάρια και μύδια.', 'Many cannot even be seen by eye, and fish and mussels eat them.'] },
  { q: ['Ποιο ζώο μπερδεύει τις πλαστικές σακούλες με μέδουσες;', 'Which animal mistakes plastic bags for jellyfish?'],
    a: [['Η θαλάσσια χελώνα Caretta caretta', 'The loggerhead turtle, Caretta caretta'], ['Το δελφίνι', 'The dolphin'], ['Το χταπόδι', 'The octopus'], ['Ο γλάρος', 'The gull']],
    why: () => ['Γεννά τα αυγά της σε ελληνικές παραλίες, όπως στη Ζάκυνθο και την Κρήτη.', 'It lays its eggs on Greek beaches, such as on Zakynthos and Crete.'] },
  { q: ['Από πού έρχονται τα περισσότερα θαλάσσια απορρίμματα;', 'Where does most marine litter come from?'],
    a: [['Από τη στεριά: παραλίες, ποτάμια, φρεάτια', 'From land: beaches, rivers, storm drains'], ['Από τα πλοία μόνο', 'Only from ships'], ['Από άλλες χώρες μόνο', 'Only from other countries'], ['Από τον βυθό', 'From the sea floor']],
    why: () => ['Όσα πετιούνται στον δρόμο ή στην παραλία τα παρασύρουν η βροχή, ο αέρας και τα ποτάμια στη θάλασσα.', 'What is dropped in the street or on the beach is carried to the sea by rain, wind and rivers.'] },
  { q: ['Τι pH έχει η επιφάνεια της θάλασσας γύρω από την Ελλάδα;', 'What is the pH of the sea surface around Greece?'],
    a: [['Περίπου 8,1 (λίγο βασικό)', 'About 8.1 (slightly basic)'], ['7 (ουδέτερο)', '7 (neutral)'], ['Περίπου 5 (όξινο)', 'About 5 (acidic)'], ['Περίπου 11', 'About 11']],
    why: f => [`Στις καταγραφές μας ο μέσος όρος είναι ${f.ph.replace('.', ',')}. Πέφτει σιγά σιγά, καθώς η θάλασσα απορροφά διοξείδιο του άνθρακα.`, `In our records the average is ${f.ph}. It is slowly falling as the sea absorbs carbon dioxide.`] },
  { q: ['Πόσο πιο ζεστή είναι σήμερα η θάλασσα στις ελληνικές παραλίες από ό,τι τη δεκαετία του 1980;', 'How much warmer is the sea at Greek beaches today than it was in the 1980s?'],
    a: [['Περίπου 1,3 °C', 'About 1.3 °C'], ['Περίπου 0,1 °C', 'About 0.1 °C'], ['Περίπου 6 °C', 'About 6 °C'], ['Δεν έχει αλλάξει', 'It has not changed']],
    why: () => ['Τόσο δείχνει το Copernicus για τις 65 παραλίες του χάρτη, κατά μέσο όρο. Το πιο ζεστό νερό κρατά λιγότερο οξυγόνο.', 'That is what Copernicus shows for the 65 beaches on the map, on average. Warmer water holds less oxygen.'] },
  { q: ['Γιατί μετράμε στα ίδια 100 m της παραλίας κάθε φορά;', 'Why do we count on the same 100 m of beach every time?'],
    a: [['Για να συγκρίνονται σωστά οι μετρήσεις', 'So the counts compare fairly'], ['Γιατί είναι πιο γρήγορο', 'Because it is quicker'], ['Γιατί το ζητά η AI', 'Because the AI asks for it'], ['Δεν έχει σημασία', 'It does not matter']],
    why: () => ['Με την ίδια μέθοδο και στο ίδιο κομμάτι, μια αλλαγή στον αριθμό σημαίνει αλλαγή στην παραλία.', 'With the same method and stretch, a change in the number means a change on the beach.'] },
  { q: ['Βρίσκετε μια σύριγγα στην παραλία. Τι κάνετε;', 'You find a syringe on the beach. What do you do?'],
    a: [['Δεν την αγγίζω και ειδοποιώ τον εκπαιδευτικό', 'Leave it and tell the teacher'], ['Τη μαζεύω με γάντια', 'Pick it up with gloves'], ['Τη θάβω στην άμμο', 'Bury it in the sand'], ['Την πετάω στη θάλασσα', 'Throw it in the sea']],
    why: () => ['Τα αιχμηρά αντικείμενα τα μαζεύουν μόνο ενήλικες με ειδικό εξοπλισμό.', 'Only adults with the right equipment pick up sharp objects.'] },
  { q: ['Ποιο από αυτά ΔΕΝ περιέχει πλαστικό;', 'Which of these does NOT contain plastic?'],
    a: [['Ένα γυάλινο μπουκάλι', 'A glass bottle'], ['Μια τσίχλα', 'Chewing gum'], ['Ένα υγρό μαντηλάκι', 'A wet wipe'], ['Ένα φίλτρο τσιγάρου', 'A cigarette filter']],
    why: () => ['Οι περισσότερες τσίχλες, τα υγρά μαντηλάκια και τα φίλτρα έχουν πλαστικό μέσα τους.', 'Most chewing gum, wet wipes and filters have plastic in them.'] },
  { q: ['Κάποιος ρίχνει μια μπατονέτα στην τουαλέτα. Πώς φτάνει σε μια παραλία;', 'Somebody flushes a cotton bud down the toilet. How does it get to a beach?'],
    a: [['Περνά από τις σχάρες του βιολογικού καθαρισμού και βγαίνει στη θάλασσα', 'It slips through the screens of the sewage works and out to sea'], ['Δεν φτάνει ποτέ: διαλύεται στο νερό', 'It never does: it dissolves in water'], ['Τη μεταφέρουν τα πουλιά', 'Birds carry it there'], ['Μόνο με τα πλοία', 'Only by ship']],
    why: () => ['Είναι λεπτή και ελαφριά. Γι’ αυτό οι πλαστικές μπατονέτες δεν πωλούνται πια στην ΕΕ, από το 2021.', 'It is thin and light. That is why plastic cotton buds have not been sold in the EU since 2021.'] },
  { q: ['Από πόσο ψηλά φωτογραφίζει την ακτή ο δορυφόρος Sentinel-2 του Copernicus;', 'From how high does the Copernicus satellite Sentinel-2 photograph the coast?'],
    a: [['Από 786 χιλιόμετρα', '786 kilometres'], ['Από 10 χιλιόμετρα, όπως ένα αεροπλάνο', '10 kilometres, like a plane'], ['Από 100 μέτρα, όπως ένα drone', '100 metres, like a drone'], ['Από τη Σελήνη', 'From the Moon']],
    why: () => ['Κάθε κουκκίδα της φωτογραφίας του είναι 10 μέτρα: βλέπει την παραλία, όχι τα απορρίμματα. Αυτά τα μετράμε εμείς.', 'Every dot of its photo is 10 metres: it sees the beach, not the litter. That is for us to count.'] },
  { q: ['Τι είναι το ψηφιακό δίδυμο μιας παραλίας;', 'What is the digital twin of a beach?'],
    a: [['Ένα μοντέλο της που αλλάζει με κάθε μέτρηση', 'A model of it that changes with every measurement'], ['Μια άλλη παραλία που της μοιάζει', 'Another beach that looks like it'], ['Μια φωτογραφία της', 'A photo of it'], ['Ένα παιχνίδι για το κινητό', 'A game for the phone']],
    why: () => ['Δείχνει πώς ήταν η παραλία σε κάθε επίσκεψη, πριν και μετά τη δράση.', 'It shows how the beach was at every visit, before and after the action.'] },
  { q: ['Μια παραλία έχει 5 απορρίμματα ανά 100 m, και κάθε 2 μέρες έρχεται 1 ακόμη. Σε πόσες μέρες φτάνει τα 20, το όριο της ΕΕ;', 'A beach has 5 pieces of litter per 100 m, and 1 more arrives every 2 days. After how many days does it reach 20, the EU limit?'],
    a: [['Σε 30 μέρες', '30 days'], ['Σε 15 μέρες', '15 days'], ['Σε 40 μέρες', '40 days'], ['Σε 10 μέρες', '10 days']],
    why: () => ['Λείπουν 20 − 5 = 15, και το καθένα θέλει 2 μέρες: 15 × 2 = 30. Έτσι υπολογίζει το Ψηφιακό Δίδυμο κάθε πότε χρειάζεται καθαρισμός.', 'It is 20 − 5 = 15 short, and each takes 2 days: 15 × 2 = 30. The Digital Twin works out in the same way how often a beach needs a clean-up.'] },
  { q: ['Η AI λέει «πλαστικό», αλλά η φωτογραφία δείχνει φύκια. Τι κάνουμε;', 'The AI says "plastic", but the photo shows seaweed. What do we do?'],
    a: [['Τη διορθώνουμε, και το θυμάται στις επόμενες', 'We correct it, and it remembers that for the next ones'], ['Τίποτα: η AI δεν κάνει λάθος', 'Nothing: the AI is never wrong'], ['Σβήνουμε τη φωτογραφία', 'We delete the photo'], ['Αλλάζουμε παραλία', 'We go to another beach']],
    why: () => ['Τον τελευταίο λόγο τον έχει ο άνθρωπος. Οι φωτογραφίες που μοιάζουν με μια διορθωμένη γέρνουν προς τη σωστή κατηγορία.', 'A person has the last word. Photos that look like a corrected one lean towards the right category.'] },
];

// { i: question, qs: [{ n: its place in the bank, order, picked: 0 is right }] }. Kept in this tab, as the game is (ideas.js).
let quiz = null;
try { quiz = JSON.parse(sessionStorage.quiz ?? 'null'); } catch {}
const shuffle = xs => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const val = (x, f) => (typeof x === 'function' ? x(f) : x);
const needsFacts = q => [q.q, q.a, q.why].some(x => typeof x === 'function' && x.length);
function start() {
  const bank = [...BANK.keys()].filter(n => facts || !needsFacts(BANK[n])); // without data, skip data questions
  quiz = { i: 0, qs: shuffle(bank).slice(0, ROUND).map(n => ({ n, order: shuffle([0, 1, 2, 3]) })) };
  turn();
}
const turn = () => renderQuiz().then(() => $('#quiz-view h2').focus()); // the button that was pressed is gone: the keyboard goes on from the new title

export async function renderQuiz() {
  const box = $('#quiz-view');
  await factsReady;
  if (quiz?.qs.some(({ n }) => !BANK[n] || (!facts && needsFacts(BANK[n])))) quiz = null; // from another version of the app
  try { sessionStorage.quiz = JSON.stringify(quiz); } catch {}
  if (!quiz) {
    let best = 0;
    try { best = +(localStorage.quizBest ?? 0); } catch {}
    box.innerHTML = `
      <div class="card quiz-intro">
        <h2>${L(['Κουίζ: απορρίμματα στη θάλασσα', 'Quiz: litter in the sea'])}</h2>
        <p>${L([`${ROUND} ερωτήσεις για το τι βρίσκουμε στις παραλίες, πόσο μένει στη θάλασσα και τι μπορούμε να κάνουμε. Παίξτε μόνοι ή σε ζευγάρια.`,
          `${ROUND} questions about what we find on beaches, how long it lasts in the sea and what we can do. Play alone or in pairs.`])}</p>
        ${best ? `<p class="hint">${L(['Καλύτερο σκορ σε αυτή τη συσκευή', 'Best score on this device'])}: <b>${best}/${ROUND}</b></p>` : ''}
        <div class="row"><button class="btn primary big" id="quiz-start">${L(['Ξεκινάμε', 'Start'])}${icon('arrow')}</button></div>
      </div>`;
    $('#quiz-start').onclick = start;
    return;
  }
  const score = quiz.qs.filter(q => q.picked === 0).length;
  if (quiz.i >= quiz.qs.length) {
    let best = 0;
    try { best = Math.max(+(localStorage.quizBest ?? 0), score); localStorage.quizBest = best; } catch {}
    const missed = quiz.qs.filter(q => q.picked).map(q => BANK[q.n]);
    const msg = score >= 9 ? ['Φύλακας της θάλασσας!', 'Guardian of the sea!'] : score >= 6 ? ['Πολύ καλά!', 'Well done!'] : ['Δοκιμάστε ξανά: κάθε φορά οι ερωτήσεις αλλάζουν.', 'Try again: the questions change each time.'];
    box.innerHTML = `
      <div class="card quiz-end">
        <p class="quiz-score"><b>${score}</b>/${quiz.qs.length}</p>
        <h2 tabindex="-1">${L(msg)}</h2>
        <p class="hint">${L(['Καλύτερο σκορ', 'Best score'])}: ${best}/${ROUND}</p>
        <div class="row"><button class="btn primary" id="quiz-again">${L(['Ξανά', 'Play again'])}</button>
          <a class="btn" href="../data.html">${L(['Τι λένε τα δεδομένα', 'What the data says'])}</a></div>
      </div>
      ${missed.length ? `<div class="card quiz-missed"><h2>${L(['Αξίζει να θυμάστε', 'Worth remembering'])}</h2>
        <ul>${missed.map(q => `<li><b>${L(val(q.q, facts))}</b><em>${icon('check')}${L(val(q.a, facts)[0])}</em>${L(q.why(facts))}</li>`).join('')}</ul></div>` : ''}`;
    $('#quiz-again').onclick = start;
    return;
  }
  const now = quiz.qs[quiz.i], { n, order, picked } = now, q = BANK[n], opts = val(q.a, facts), done = picked != null;
  box.innerHTML = `
    <div class="card quiz-q">
      <p class="round">${L(['Ερώτηση', 'Question'])} ${quiz.i + 1} / ${quiz.qs.length} · ${L(['Σωστές', 'Correct'])}: ${score}</p>
      <div class="quiz-bar" style="--v:${(quiz.i / quiz.qs.length).toFixed(3)}"><i></i></div>
      <h2 tabindex="-1">${L(val(q.q, facts))}</h2>
      <div class="quiz-opts">${order.map(k => `<button type="button" class="quiz-opt${done && k === 0 ? ' right' : ''}${done && k === picked && k ? ' wrong' : ''}" data-k="${k}"${done ? ' disabled' : ''}>
        ${done && k === 0 ? icon('check') : done && k === picked ? icon('x') : ''}<span>${L(opts[k])}</span></button>`).join('')}</div>
      ${done ? `<p class="quiz-why ${picked === 0 ? 'right' : 'wrong'}" id="quiz-why"><b>${L(picked === 0 ? ['Σωστά!', 'Right!'] : ['Όχι ακριβώς.', 'Not quite.'])}</b>${picked ? `<span class="vh"> ${L(['Σωστό', 'The right answer'])}: ${L(opts[0])}.</span>` : ''} ${L(q.why(facts))}</p>
        <div class="row"><button class="btn primary" id="quiz-next" aria-describedby="quiz-why">${L(quiz.i + 1 < quiz.qs.length ? ['Επόμενη', 'Next'] : ['Το σκορ μου', 'My score'])}${icon('arrow')}</button></div>` : ''}
    </div>`;
  box.querySelectorAll('.quiz-opt:not([disabled])').forEach(b => b.onclick = () => {
    now.picked = +b.dataset.k;
    renderQuiz().then(() => $('#quiz-next')?.focus());
  });
  const next = $('#quiz-next');
  if (next) next.onclick = () => { quiz.i++; turn(); };
}
