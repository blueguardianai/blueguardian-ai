// "Solutions" page: the 3D Innovation Lab and the Save Symphonia Bay strategy game, from the team's presentation.
import { t, lang } from './i18n.js';
import { openModel } from './model.js';
import { line, plot } from './charts.js';
import { CYCLE, PROTOTYPES, SOURCES, METERS, ROLES, EVENTS, INCOME, MODES, LEVELS, change, course, origins, pictures } from './ideas-data.js';

const L = pair => pair[lang === 'el' ? 0 : 1];
const $ = s => document.querySelector(s);
const icon = name => `<svg class="i" aria-hidden="true"><use href="#i-${name}"/></svg>`;

// ---------- from the data to a solution ----------

const LITTER = SOURCES.flatMap(s => s.kinds); // the rows of img/litter.webp (scripts/litter.mjs), with five looks in each
const pct = v => (v < .01 ? '<1%' : `${Math.round(v * 100)}%`);
const lab3d = id => { const p = PROTOTYPES.find(p => p.id === id); return `<button type="button" class="way-model" data-model="${id}"><img src="img/lab-${id}.jpg" alt=""><span><b>${L(p.name)}</b><small>${L(p.does)}</small></span></button>`; };

// The ways of what was counted: each a strip of sand as long as its share, with the litter that came this way lying on it,
// and what stops it there. greece: the same for the measured beaches, to compare with.
export function waysHtml({ ways, n }, greece) {
  const each = n && n <= 50 ? 1 / n : .02;
  return `<ol class="ways-list">${ways.map((s, i) => {
    const all = pictures(s, Math.max(1, Math.round(s.share / each))), there = greece?.ways.find(g => g.id === s.id);
    return `<li style="--v:${(s.share / ways[0].share).toFixed(3)};--i:${i}">
      <div class="way-from"><header${there ? ' class="two"' : ''}><b>${pct(s.share)}</b><h3>${L(s.name)}</h3>${there ? `<small>${t('wayGreece', { pct: pct(there.share) })}</small>` : ''}</header>
        <div class="way-sand" role="img" aria-label="${s.kinds.map(([k, v]) => `${t('it_' + k)} ${pct(v)}`).join(', ')}">${all.map((k, j) => `<i style="--row:${LITTER.indexOf(k)};--look:${j % 5};--j:${j}"></i>`).join('')}</div>
        <p>${L(s.way)}</p></div>
      <div class="way-stop">${s.models.map(lab3d).join('') || `<a class="way-none" href="https://www.tinkercad.com/" target="_blank" rel="noopener">${icon('bulb')}<span>${t('wayNone')}</span></a>`}
        <p><b>${t('wayToday')}</b> ${L(s.today)}</p></div></li>`;
  }).join('')}</ol>`;
}

// The card of the Lab: app.js says which beaches there are and what was counted there. It stays when the Lab is drawn again.
const card = Object.assign(document.createElement('section'), { className: 'card ways', id: 'ways' });
export function showWays({ choices, key, counted, greece, pick }) {
  const from = origins(counted), all = greece && origins(greece);
  card.innerHTML = `<header><div><h2>${t('wayTitle')}</h2><p class="hint">${t('wayHint')}</p></div><select id="way-site" aria-label="${t('fBeach')}">${choices}</select></header>
    ${waysHtml(from, all)}
    <p class="hint">${t(from.n && from.n <= 50 ? 'wayEach' : 'wayEach2')} ${from.other >= .005 ? t('wayOther', { pct: pct(from.other) }) : ''} ${t('wayNote')}</p>
    <div class="callout small" style="--c:var(--c-blue)">${icon('flag')}<span>${t('wayEu')}</span></div>
    <p class="hint">${t('waySources')} <a href="https://www.noaa.gov/explainers/what-is-marine-debris" target="_blank" rel="noopener">NOAA</a> · <a href="https://fidra.org.uk/projects/cotton-buds/" target="_blank" rel="noopener">Fidra</a> · <a href="https://eur-lex.europa.eu/eli/dir/2019/904/oj" target="_blank" rel="noopener">${t('wayDirective')}</a></p>`;
  const sel = card.querySelector('select');
  sel.value = key;
  sel.onchange = () => pick(sel.value);
  card.querySelectorAll('[data-model]').forEach(b => { b.onclick = () => openModel(b.dataset.model); });
}

// ---------- 3D Innovation Lab ----------

const both = pair => lang === 'el' ? `<b>${pair[1]}</b><span>${pair[0]}</span>` : `<b>${pair[1]}</b>`; // slide style: English name, Greek under it

// Progress per prototype: how many cycle steps are done, and which version this is. Kept in this browser only.
let lab = {};
try { lab = JSON.parse(localStorage.lab ?? '{}'); } catch {}
const opened = new Set(); // on a phone each project's details are folded: the ones a visitor unfolded
const saveLab = () => { try { localStorage.lab = JSON.stringify(lab); } catch {} };

export function renderLab() {
  const box = $('#lab-view'), roomy = innerWidth > 560;
  box.innerHTML = `
    <div class="card lab-hero">
      <img src="img/lab-team.jpg" alt="">
      <div>
        <h2>3D Innovation Lab${L(['<small>Εργαστήριο Τρισδιάστατης Καινοτομίας</small>', ''])}</h2>
        <p>${L(['Δεν θέλουμε το BlueGuardian AI απλώς να μας δείχνει ότι υπάρχει ένα πρόβλημα. Θέλουμε τα δεδομένα να μας οδηγούν και σε πιθανές λύσεις. Γι’\u00a0αυτό στο <b>3D Innovation Lab</b> σχεδιάζουμε <b>prototypes</b>, δηλαδή πρωτότυπες κατασκευές.',
          'We don\'t want BlueGuardian AI to only show us that there is a problem. We want the data to lead us to possible solutions too. That is why in the <b>3D Innovation Lab</b> we design <b>prototypes</b>.'])}</p>
        <p class="hint">${L(['Χρησιμοποιούμε εργαλεία όπως το Tinkercad και 3D εκτυπωτές για να σχεδιάσουμε και να κατασκευάσουμε τις ιδέες μας.', 'We use tools like Tinkercad and 3D printers to design and build our ideas.'])}</p>
        <a class="btn primary" href="https://www.tinkercad.com/" target="_blank" rel="noopener">${L(['Άνοιγμα Tinkercad', 'Open Tinkercad'])}${icon('arrow')}</a>
      </div>
    </div>
    <i class="ways-spot"></i>
    <div class="protos">${PROTOTYPES.map(p => {
      const s = lab[p.id] ?? { done: 0, version: 1 };
      return `<article class="card proto" style="--c:var(--c-${p.c})">
        <header>${both(p.name).replace('<b>', '<b role="heading" aria-level="3">')}${s.version > 1 ? `<small>v${s.version}</small>` : ''}</header>
        <button type="button" class="shot" data-model="${p.id}" aria-label="${t('modelOpen')}: ${p.name[1]}"><img src="img/lab-${p.id}.jpg" alt="" loading="lazy"><span class="why-btn">${icon('cube')}${t('modelOpen')}</span></button>
        <p class="does">${L(p.does)}</p>
        <details data-id="${p.id}"${roomy || opened.has(p.id) ? ' open' : ''}><summary>${L(['Πώς το φτιάχνουμε και το δοκιμάζουμε', 'How we build and test it'])}</summary>
        <p class="hint">${L(p.make)}</p>
        <p class="hint">${L(p.test)}</p>
        <a class="btn stl" href="lab/${p.id}.stl" download="blueguardian-${p.id}.stl">${icon('download')}${t('modelFile')}</a>
        <div class="progress" role="group" aria-label="${L(['Πρόοδος', 'Progress'])}">${CYCLE.map((c, i) =>
          `<button class="${i < s.done ? 'done' : i === s.done ? 'next' : ''}" style="--c:var(--c-${c.c})" data-proto="${p.id}" data-step="${i}" aria-pressed="${i < s.done}" title="${L(c.name)}" aria-label="${L(c.name)}"><img src="img/cy-${c.id}.svg" alt=""></button>`).join('')}</div>
        ${s.done === CYCLE.length ? `<button class="btn" data-again="${p.id}">${L(['Νέα έκδοση, νέος κύκλος', 'New version, new cycle'])}</button>` : ''}
        </details>
      </article>`;
    }).join('')}</div>
    <div class="card cycle-card">
      <h3 class="pill">${L(['Ακολουθούμε έναν κύκλο:', 'We follow a cycle:'])}</h3>
      <ol class="cycle">${CYCLE.map(c => `<li style="--c:var(--c-${c.c})"><img src="img/cy-${c.id}.svg" alt="">${both(c.name)}</li>`).join('')}</ol>
      <div class="cycle-foot">
        <p class="loop">${icon('refresh')}<span>${L(['Και αν η πρώτη μας ιδέα δεν λειτουργήσει; <b>Τη βελτιώνουμε και ξαναδοκιμάζουμε.</b>', 'And if our first idea doesn\'t work? <b>We improve it and test again.</b>'])}</span></p>
        <figure class="kid"><img src="img/lab-kid.jpg" alt=""><figcaption>${L(['Νέες ιδέες για πιο καθαρές θάλασσες!', 'New ideas for cleaner seas!'])}</figcaption></figure>
      </div>
    </div>`;
  box.querySelector('.ways-spot').replaceWith(card);
  box.querySelectorAll('.proto details').forEach(d => d.ontoggle = () => opened[d.open ? 'add' : 'delete'](d.dataset.id));
  box.querySelectorAll('.protos [data-model]').forEach(b => { b.onclick = () => openModel(b.dataset.model); });
  const redraw = (id, step) => { // the keyboard goes on from this step
    saveLab();
    renderLab();
    box.querySelector(`[data-proto="${id}"][data-step="${step}"]`).focus({ preventScroll: true });
  };
  // Clicking a step marks everything up to it done; clicking the last done step undoes it.
  box.querySelectorAll('[data-step]').forEach(b => b.onclick = () => {
    const s = lab[b.dataset.proto] ??= { done: 0, version: 1 };
    const n = +b.dataset.step + 1;
    s.done = s.done === n ? n - 1 : n;
    redraw(b.dataset.proto, b.dataset.step);
  });
  box.querySelectorAll('[data-again]').forEach(b => b.onclick = () => {
    const s = lab[b.dataset.again];
    s.done = 0;
    s.version++;
    redraw(b.dataset.again, 0);
  });
}

// ---------- Save Symphonia Bay ----------

const letter = i => L([['Α', 'Β'][i], ['A', 'B'][i]]);

let mode = 'classic', level = 'normal';
const setup = () => ({ rounds: MODES[mode].rounds, coins: MODES[mode].coins + LEVELS[level].coins, start: MODES[mode].start + LEVELS[level].start });

// null: no game. deck: the names of its event cards, log: which option was chosen in each round, start: where the
// indicators began. Kept in this tab: a reload, the other language or a phone that puts the page to sleep goes on
// with the same game.
let game = null;
try { game = JSON.parse(sessionStorage.game ?? 'null'); } catch {}
const event = n => EVENTS.find(e => e.id === game.deck[n]);
if (game && !(game.start && game.deck.every((_, n) => event(n)))) game = null; // from another version of the app
const keep = () => { try { sessionStorage.game = JSON.stringify(game); } catch {} };

const lost = () => METERS.some(([k]) => game.m[k] <= 0);
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const coins = n => `${n} ${L(n === 1 ? ['νόμισμα', 'coin'] : ['νομίσματα', 'coins'])}`;
const fxChips = (fx, cost) => [
  cost ? `<span class="fx ${cost < 0 ? 'up' : 'coin'}">${cost < 0 ? '+' : '−'}${coins(Math.abs(cost))}</span>` : `<span class="fx">${L(['Δωρεάν', 'Free'])}</span>`,
  ...METERS.filter(([k]) => fx[k]).map(([k, name]) => `<span class="fx ${fx[k] > 0 ? 'up' : 'down'}">${fx[k] > 0 ? '+' : '−'}${Math.abs(fx[k])} ${L(name)}</span>`),
].join('');

function startGame() {
  const { rounds, coins, start } = setup();
  game = { deck: shuffle(EVENTS.map(e => e.id)).slice(0, rounds), round: 0, coins, start, m: { ocean: start, bio: start, community: start, economy: start }, log: [] };
  drawCard();
}
function drawCard() {
  if (game.round) game.coins += INCOME;
  game.picked = null;
  change(game.m, event(game.round).hit);
  game.over = lost();
  show();
}
function choose(i) {
  const o = event(game.round).options[i];
  game.picked = i;
  game.coins -= o.cost;
  change(game.m, o.fx);
  game.log.push(i);
  game.over = lost() || game.round === game.deck.length - 1;
  if (game.over) return show();
  renderGame();
  $('#game-next').focus(); // below the choices: comes into view
}
// Draws the game from its top: on a phone the button that was pressed is far below it. That button is gone: the keyboard, and
// who listens to a screen reader, goes on from the new title.
function show() {
  renderGame();
  const title = $('#game-view h2');
  title.tabIndex = -1;
  title.focus({ preventScroll: true });
  $('#game-view').firstElementChild.scrollIntoView({ block: 'nearest' });
}

const meters = () => `<div class="meters" id="game-meters">${METERS.map(([k, name, c]) =>
  `<div class="meter${game.m[k] <= 2 ? ' low' : ''}" style="--c:var(--c-${c})"><span><img src="img/ind-${k}.svg" alt="">${L(name)}</span><b>${game.m[k]}<small>/10</small></b><i style="--w:${game.m[k] * 10}%"></i></div>`).join('')}
  <div class="meter coins"><span><b class="euro">€</b>${L(['Πόροι', 'Resources'])}</span><b>${game.coins}<small> ${L(game.coins === 1 ? ['νόμισμα', 'coin'] : ['νομίσματα', 'coins'])}</small></b></div></div>`;

// The closing message of the slide, with the students around the board.
const agree = () => `<div class="callout agree" style="--c:var(--c-pink)"><span class="badge">!</span>
  <div><b>${L(['Και δεν συμφωνούμε πάντα!', 'And we don\'t always agree!'])}</b>
  <p>${L(['Έτσι καταλαβαίνουμε ότι <b>τα δεδομένα</b> μάς βοηθούν να αποφασίσουμε, αλλά <b>οι άνθρωποι</b> είναι αυτοί που τελικά παίρνουν τις αποφάσεις.', 'That is how we learn that <b>data</b> helps us decide, but in the end it is <b>people</b> who make the decisions.'])}</p></div>
  <img src="img/game-talk.jpg" alt=""></div>`;

export function renderGame() {
  const box = $('#game-view');
  keep();
  if (!game || game.paused) {
    const { rounds, coins, start } = setup();
    const seg = (id, list, cur) => `<div class="seg" id="${id}">${Object.entries(list).map(([k, v]) => `<button data-k="${k}" class="${k === cur ? 'active' : ''}" aria-pressed="${k === cur}">${L(v.name)}${v.rounds ? ` · ${v.rounds}` : ''}</button>`).join('')}</div>`;
    const go = game
      ? `<button class="btn primary big game-go">${L(['Συνέχεια', 'Continue'])} · ${L(['γύρος', 'round'])} ${game.round + 1} / ${game.deck.length}${icon('arrow')}</button><button class="btn big game-start">${L(['Νέο παιχνίδι', 'New game'])}</button>`
      : `<button class="btn primary big game-start">${L(['Έναρξη παιχνιδιού', 'Start the game'])}${icon('arrow')}</button>`;
    box.innerHTML = `
      <div class="card game-hero">
        <div class="game-title"><img class="banner-art" src="img/game-banner.jpg" alt=""><h2>Save<br>Symphonia<br><b>Bay</b></h2></div>
        <p class="tagline">${L(['Ένα παιχνίδι στρατηγικής για καθαρότερες θάλασσες και πιο υγιείς κοινωνίες', 'A strategy game for cleaner seas and healthier communities'])}</p>
        <div class="row">${go}</div>
      </div>
      <p class="callout" style="--c:var(--c-blue)"><span class="badge">?</span><span>${L(['Όμως υπάρχει και ένα ακόμη ερώτημα. Ακόμη κι αν έχουμε όλα τα δεδομένα, <b>ποιος αποφασίζει τι πρέπει να κάνουμε;</b>', 'But there is one more question. Even when we have all the data, <b>who decides what we should do?</b>'])}</span></p>
      <div class="game-how">
        <ul class="deck" aria-label="${L(['Οι κάρτες γεγονότων', 'The event cards'])}">${EVENTS.map(e => `<li><img src="img/ev-${e.id}.jpg" alt="" loading="lazy">${L(e.title)}</li>`).join('')}</ul>
        <div class="card">
          <h3>${L(['Πώς παίζεται', 'How to play'])}</h3>
          <ul class="rules">
            <li>${L(['Παίζεται σε ομάδα, γύρω από μία οθόνη. Κάθε παίκτης παίρνει έναν ρόλο.', 'Play as a team around one screen. Each player takes a role.'])}</li>
            <li>${L([`${rounds} γύροι. Σε κάθε γύρο τραβάτε μία από τις ${EVENTS.length} κάρτες γεγονότων και διαλέγετε μία από δύο αποφάσεις.`, `${rounds} rounds. Each round you draw one of the ${EVENTS.length} event cards and pick one of two decisions.`])}</li>
            <li>${L([`Οι πόροι είναι λίγοι: ξεκινάτε με ${coins} νομίσματα και παίρνετε ${INCOME} σε κάθε γύρο. Οι δείκτες ξεκινούν από το ${start}.`, `Resources are scarce: you start with ${coins} coins and get ${INCOME} each round. The indicators start at ${start}.`])}</li>
            <li>${L(['Αν κάποιος δείκτης φτάσει στο 0, ο κόλπος χάνεται. Για να σωθεί, όλοι οι δείκτες πρέπει να τελειώσουν στο 5 ή πάνω.', 'If any indicator reaches 0, the bay is lost. To save it, every indicator must end at 5 or higher.'])}</li>
          </ul>
          <div class="game-modes">
            <span>${L(['Μέγεθος', 'Size'])}</span>${seg('game-mode', MODES, mode)}
            <span>${L(['Δυσκολία', 'Difficulty'])}</span>${seg('game-level', LEVELS, level)}
          </div>
        </div>
      </div>
      <h3 class="sub">${L(['Σε αυτό αναλαμβάνουμε διαφορετικούς ρόλους:', 'In it we take on different roles:'])}</h3>
      <div class="roles">${ROLES.map(r => `<div class="role" style="--c:var(--c-${r.c})"><img src="img/role-${r.n}.jpg" alt=""><b>${L(r.name)}</b><small>${L(r.why)}</small></div>`).join('')}</div>
      <h3 class="sub">${L(['Έχουμε περιορισμένους πόρους και πρέπει να πάρουμε αποφάσεις που επηρεάζουν:', 'We have limited resources and must make decisions that affect:'])}</h3>
      <div class="inds">${METERS.map(([k, name, c]) => `<span style="--c:var(--c-${c})"><img src="img/ind-${k}.svg" alt="">${L(name)}</span>`).join('')}</div>
      ${agree()}
      <div class="row">${go}</div>`;
    box.querySelectorAll('.game-start').forEach(b => b.onclick = startGame);
    box.querySelectorAll('.game-go').forEach(b => b.onclick = () => { game.paused = false; show(); });
    const pick = (id, set) => box.querySelectorAll(`#${id} button`).forEach(b => b.onclick = () => { set(b.dataset.k); renderGame(); $(`#${id} .active`).focus({ preventScroll: true }); });
    pick('game-mode', k => mode = k);
    pick('game-level', k => level = k);
    return;
  }

  if (game.over) return renderEnd(box);

  const c = event(game.round), done = game.picked != null, next = c.peek && event(game.round + 1);
  const budget = done ? game.coins + c.options[game.picked].cost : game.coins; // advice as it stood before the pick
  const advice = ROLES.map(r => {
    const ok = c.options.map(o => o.cost <= budget);
    const s = c.options.map((o, i) => (ok[i] ? r.score(o.fx, o.cost, game.m) : -Infinity));
    return { r, i: s[1] > s[0] ? 1 : 0 };
  });
  box.innerHTML = `
    <p class="round"><span>${L(['Γύρος', 'Round'])} ${game.round + 1} / ${game.deck.length}</span><button class="btn ghost" id="game-pause">${L(['Παύση', 'Pause'])}</button></p>
    ${meters()}
    <div class="card event">
      <img src="img/ev-${c.id}.jpg" alt="">
      <div><small class="pill">Event Card${L([' · Κάρτα γεγονότος', ''])}</small><h2>${L(c.title)}</h2><p>${L(c.text)}</p>
        ${Object.keys(c.hit).length ? `<div class="fxs">${METERS.filter(([k]) => c.hit[k]).map(([k, n]) => `<span class="fx down">−${-c.hit[k]} ${L(n)}</span>`).join('')}</div>` : ''}
        ${next ? `<p class="peek">${icon('globe')}${L(['Τα δεδομένα Copernicus δείχνουν και την επόμενη κάρτα:', 'Copernicus data also reveals the next card:'])} <b>${L(next.title)}</b></p>` : ''}</div>
    </div>
    <h3 class="sub">${L(['Τι προτείνει κάθε ρόλος', 'What each role suggests'])}</h3>
    <div class="roles compact">${advice.map(({ r, i }) => `<div class="role" style="--c:var(--c-${r.c})"><img src="img/role-${r.n}.jpg" alt=""><b>${L(r.name)}</b><small>${L(['Προτείνει', 'Suggests'])} <em class="opt">${letter(i)}</em></small></div>`).join('')}</div>
    ${new Set(advice.map(a => a.i)).size > 1 ? `<p class="callout small" style="--c:var(--c-pink)"><span class="badge">!</span><span>${L(['<b>Και δεν συμφωνούμε πάντα!</b> Συζητήστε και αποφασίστε μαζί.', '<b>And we don\'t always agree!</b> Talk it over and decide together.'])}</span></p>` : ''}
    <h3 class="sub">${L(['Η απόφασή σας', 'Your decision'])}</h3>
    <div class="choices">${c.options.map((o, i) => `
      <button class="choice${done && game.picked === i ? ' picked' : ''}" data-choice="${i}" ${done || o.cost > game.coins ? 'disabled' : ''}>
        <b><em>${letter(i)}</em>${L(o.text)}</b>
        <span class="fxs">${fxChips(o.fx, o.cost)}</span>
        ${o.cost > game.coins && !done ? `<small>${L(['Δεν φτάνουν οι πόροι', 'Not enough resources'])}</small>` : ''}
      </button>`).join('')}</div>
    ${done ? `<div class="row"><button class="btn primary" id="game-next" aria-describedby="game-meters">${L(['Επόμενος γύρος', 'Next round'])}${icon('arrow')}</button></div>` : ''}`;
  $('#game-pause').onclick = () => { game.paused = true; show(); };
  box.querySelectorAll('[data-choice]').forEach(b => b.onclick = () => choose(+b.dataset.choice));
  if (done) $('#game-next').onclick = () => { game.round++; drawCard(); };
}

function renderEnd(box) {
  const saved = !lost() && METERS.every(([k]) => game.m[k] >= 5);
  const zero = METERS.filter(([k]) => game.m[k] <= 0).map(([, name]) => L([`«${L(name)}»`, `"${L(name)}"`])), names = new Intl.ListFormat(lang).format(zero);
  const result = lost()
    ? [L(['Ο κόλπος χάθηκε', 'The bay was lost']), L([zero.length > 1 ? `Οι δείκτες ${names} έφτασαν στο 0.` : `Ο δείκτης ${names} έφτασε στο 0.`, `${names} reached 0.`]), 'bad']
    : saved
      ? [L(['Σώσατε τον Κόλπο της Symphonia!', 'You saved Symphonia Bay!']), L(['Όλοι οι δείκτες τελείωσαν στο 5 ή πάνω.', 'Every indicator ended at 5 or higher.']), 'good']
      : [L(['Ο κόλπος σώθηκε εν μέρει', 'The bay was partly saved']), L(['Κανένας δείκτης δεν χάθηκε, αλλά κάποιοι έμειναν κάτω από το 5.', 'No indicator was lost, but some stayed below 5.']), 'warm'];
  const score = METERS.reduce((n, [k]) => n + game.m[k], 0), after = course(game), goal = L(['Στόχος: 5 ή πάνω', 'Goal: 5 or higher']);
  const early = game.log.length <= game.round && event(game.round); // the card that ended it before there was a decision
  box.innerHTML = `
    <div class="card end ${result[2]}">
      <h2>${result[0]}</h2><p>${result[1]}</p>
      <p class="score">${L(['Βαθμολογία', 'Score'])} <b>${score}</b> / 40</p>
      <div class="row"><button class="btn primary" id="game-again">${L(['Νέο παιχνίδι', 'Play again'])}</button></div>
    </div>
    ${meters()}
    <div class="card">
      <h2>${L(['Πώς πήγε ο κόλπος', 'How the bay did'])}</h2>
      <p class="hint">${L(['Κάθε δείκτης μετά από κάθε γύρο. Η πράσινη ζώνη είναι ο στόχος: 5 ή πάνω.', 'Every indicator after each round. The green zone is the goal: 5 or higher.'])}</p>
      <div class="course">${METERS.map(([k, name, c]) => `<figure style="--c:var(--c-${c})"><figcaption><img src="img/ind-${k}.svg" alt="">${L(name)}</figcaption><div class="plot"></div></figure>`).join('')}</div>
    </div>
    <div class="card">
      <h2>${L(['Οι αποφάσεις σας', 'Your decisions'])}</h2>
      <p class="hint">${L(['Ποια θα αλλάζατε αν παίζατε ξανά;', 'Which one would you change if you played again?'])}</p>
      <ol class="log">${game.log.map((i, n) => `<li><b>${L(event(n).title)}</b> · ${L(event(n).options[i].text)} <span class="fxs">${fxChips(event(n).options[i].fx, event(n).options[i].cost)}</span></li>`).join('')}
        ${early ? `<li><b>${L(early.title)}</b> · ${L(['Ο κόλπος χάθηκε πριν προλάβετε να αποφασίσετε.', 'The bay was lost before you could decide.'])}</li>` : ''}</ol>
    </div>
    ${agree()}`;
  box.querySelectorAll('.course .plot').forEach((e, i) => {
    const [k, name] = METERS[i], points = after.map((m, n) => ({ at: n, value: m[k], label: `${n}`, say: `${n ? `${L(['Γύρος', 'Round'])} ${n}` : L(['Αρχή', 'Start'])}: ${m[k]}` }));
    plot(e, width => line(points, { width, height: 118, range: [0, 10], band: { from: 5, to: 10, label: goal }, name: L(name) }), points);
  });
  $('#game-again').onclick = startGame;
}
