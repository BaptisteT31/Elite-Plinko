const casinoRules = {
  roulette: {
    label: 'Roulette',
    sides: 13,
    offset: 0,
    bets: [
      ['Rouge', '6 / 13', 2, n => n > 0 && n % 2 === 1],
      ['Noir', '6 / 13', 2, n => n > 0 && n % 2 === 0],
      ['Zéro', '1 / 13', 12, n => n === 0]
    ]
  },
  dice: {
    label: 'Dés',
    sides: 6,
    offset: 1,
    bets: [
      ['1 à 3', '1 / 2', 2, n => n <= 3],
      ['4 à 6', '1 / 2', 2, n => n >= 4],
      ['Six', '1 / 6', 5, n => n === 6]
    ]
  }
};

const CASINO_START = 20;
let casinoChips = CASINO_START;

function createCasinoGame(id) {
  const rules = casinoRules[id];
  const panel = byId(`${id}-game`);
  const header = element('header', 'deck-header');
  const title = element('h3', '', rules.label);
  title.id = `${id}-title`;
  const balance = element('strong', 'casino-balance');
  header.append(title, balance);

  const board = element('div', 'casino-field');
  const display = element('div', id === 'roulette' ? 'casino-wheel' : 'casino-die');
  display.setAttribute('aria-hidden', 'true');
  board.append(display);
  if (id === 'roulette') {
    board.classList.add('has-wheel');
    const slice = 360 / rules.sides;
    const segments = [];
    for (let n = 0; n < rules.sides; n++) {
      const color = n === 0 ? '#1e7353' : n % 2 === 1 ? '#a33148' : '#182634';
      segments.push(`${color} ${n * slice}deg ${(n + 1) * slice}deg`);
      const mark = element('span', '', n);
      mark.style.setProperty('--angle', `${n * slice}deg`);
      display.append(mark);
    }
    display.style.background = `conic-gradient(from ${-slice / 2}deg, ${segments.join(',')})`;
  }

  const controls = element('div', 'casino-controls');
  const bets = element('div', 'casino-bets');
  bets.setAttribute('role', 'group');
  bets.setAttribute('aria-label', 'Pari');
  const choices = rules.bets.map(([label, odds, payout], index) => {
    const button = element('button', 'quiet-button casino-choice');
    button.type = 'button';
    button.append(element('strong', '', label), element('small', '', `${odds} · ×${payout}`));
    button.addEventListener('click', () => { selected = index; refresh(); });
    bets.append(button);
    return button;
  });
  const stakeLabel = element('label', 'casino-stake', 'Mise ');
  const stake = element('select');
  for (const amount of [1, 2, 5]) {
    const option = element('option', '', amount);
    option.value = amount;
    stake.append(option);
  }
  stakeLabel.append(stake);
  stake.addEventListener('change', refresh);
  controls.append(bets, stakeLabel);
  const note = element('p', 'casino-note', 'Jetons fictifs. Le multiplicateur inclut la mise.');
  const footer = element('footer', 'deck-footer');
  const status = element('p', '', 'Choisis ton pari.');
  status.setAttribute('role', 'status');
  const action = element('button', 'primary-button', 'Miser');
  action.type = 'button';
  footer.append(status, action);
  panel.append(header, board, controls, note, footer);

  let selected = 0;
  let busy = false;
  let rotation = 0;
  let timer;

  function refresh() {
    balance.textContent = `${casinoChips} jeton${casinoChips === 1 ? '' : 's'} fictif${casinoChips === 1 ? '' : 's'}`;
    choices.forEach((button, index) => {
      button.disabled = busy;
      button.setAttribute('aria-pressed', String(index === selected));
    });
    stake.disabled = busy;
    action.textContent = casinoChips === 0 && !busy ? 'Repartir avec 20' : id === 'roulette' ? 'Faire tourner' : 'Lancer le dé';
    action.disabled = busy || (casinoChips > 0 && Number(stake.value) > casinoChips);
  }

  function face(value) {
    display.dataset.face = value;
    display.replaceChildren(...Array.from({ length: 9 }, () => element('i')));
  }

  function reset() {
    clearTimeout(timer);
    display.classList.remove('is-rolling');
    busy = false;
    status.textContent = 'Choisis ton pari.';
    if (id === 'dice') face(1);
    else {
      rotation = 0;
      display.style.transition = 'none';
      display.style.transform = 'rotate(0deg)';
      void display.offsetWidth;
      display.style.transition = '';
    }
    refresh();
  }

  action.addEventListener('click', () => {
    if (busy) return;
    if (casinoChips === 0) {
      casinoChips = CASINO_START;
      stake.value = 1;
      refresh();
      return;
    }
    const amount = Number(stake.value);
    if (amount > casinoChips) return;
    const result = Math.floor(Math.random() * rules.sides) + rules.offset;
    const [, , payout, wins] = rules.bets[selected];
    const returned = wins(result) ? amount * payout : 0;
    casinoChips -= amount;
    busy = true;
    refresh();
    status.textContent = id === 'roulette' ? 'La roue tourne…' : 'Le dé roule…';
    if (id === 'roulette') {
      const target = (360 - result * 360 / rules.sides) % 360;
      rotation += 1080 + (target - rotation % 360 + 360) % 360;
      display.style.transform = `rotate(${rotation}deg)`;
    } else {
      display.classList.add('is-rolling');
      face(result);
    }
    const finish = () => {
      display.classList.remove('is-rolling');
      busy = false;
      const delta = returned - amount;
      status.textContent = `${result} · ${formatDelta(delta)} jeton${Math.abs(delta) === 1 ? '' : 's'}`;
      refresh();
    };
    // Settle once even if the player switches games before the animation ends.
    casinoChips += returned;
    timer = setTimeout(finish, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 750);
  });

  reset();
  return { reset, refresh };
}
