/*
 * Menu drawer: My bets, How to play, Game rules, Provably fair and Game limits.
 * Limits and fairness data come from the game server (live.config, live.fairness, the round's
 * seed hash), so the pages always show what the server actually enforces.
 */
'use strict';

const menuEl = $('menu'), menuScrim = $('menuScrim'), menuBtn = $('menuBtn'), menuBody = $('menuBody'),
  menuTitle = $('menuTitle'), menuBack = $('menuBack'), menuClose = $('menuClose');
const RTP = 97; // 3% house edge: this game's "Rng" settings in GameEngineAPI appsettings.json
let menuPage = null, menuReturnFocus = null;

const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ICON = {
  bets: '<path d="M4 8a2 2 0 0 0 0 4v4h16v-4a2 2 0 0 1 0-4V4H4z"/><path d="M10 6v2M10 12v2"/>',
  how: '<path d="M3 5h6a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H3zM21 5h-6a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h7z"/>',
  rules: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3"/>',
  fair: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  limits: '<path d="M4 18a8 8 0 1 1 16 0"/><path d="m12 18 4-5"/>',
  fish: '<path d="M3 12c3-5 9-6 13-3l5-3v12l-5-3c-4 3-10 2-13-3z"/><circle cx="8" cy="11" r="1"/>',
};
const PAGES = [
  ['bets', 'My bets', '#ff5c8a', 'Your wins, losses and profit'],
  ['fish', 'Fish you can catch', '#2fb7c9', 'Every catch, when it shows up and how rare'],
  ['how', 'How to play', '#4fb3ff', 'Bet, watch the haul, cash out'],
  ['rules', 'Game rules', '#f2c45a', 'Rounds, payouts and auto cash-out'],
  ['fair', 'Provably fair', '#2fd39a', 'Check every crash point'],
  ['limits', 'Game limits', '#ffa53a', 'Bets, max win and RTP'],
];
const svg = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;

/* ---- values from the server (with this game's defaults until the first snapshot) ---- */
function cfg() {
  const c = live.config || {};
  const n = (v, d) => (v == null || isNaN(Number(v)) ? d : Number(v));
  return {
    minBet: n(c.minBet, 1), maxBet: n(c.maxBet, 10000), maxWin: n(c.maxWin, 500000), maxMult: n(c.maxMultiplier, 1000),
    slots: n(c.slots, 2), minAuto: n(c.minAutoCashOut, 1.01), betSec: n(c.bettingMs, 6000) / 1000, crashSec: n(c.crashedMs, 3000) / 1000,
    rate: n(c.growthRate, RATE),
  };
}
const secsTo = (m, rate) => Math.log(m) / rate;
const big = (v) => Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 });

/* ---- pages ---- */
// the header's logo, without its <defs> (the copy reuses the header's gradient, so no duplicate ids)
function logoCopy() {
  const src = document.querySelector('.brand .logo'); if (!src) return '';
  const c = src.cloneNode(true); c.querySelector('defs')?.remove(); c.setAttribute('class', 'mh-logo');
  return c.outerHTML;
}
function pageHome() {
  const c = cfg();
  const hero = `<div class="m-hero">${logoCopy()}<div><small>Crash World</small><b>FLYING FISH <i>CATCHER</i></b></div>` +
    `<div class="m-chips"><span>RTP <b>${RTP}%</b></span><span>Up to <b>${big(c.maxMult)}×</b></span><span><b>${c.slots}</b> bets a round</span></div></div>`;
  const list = `<ul class="menu-list">${PAGES.map(([k, name, col, sub]) =>
    `<li><button type="button" data-page="${k}" style="--c:${col}"><span class="mi">${svg(k)}</span><span class="mt"><b>${name}</b><small>${sub}</small></span>` +
    '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button></li>').join('')}</ul>`;
  const foot = `<div class="m-foot"><div class="m-live"><div><small>Balance</small><b data-live="bal">${bal == null ? '—' : fmt(bal)}</b></div>` +
    `<div><small>Round</small><b data-live="round">${game.round ? game.round.toLocaleString('en-US') : '–'}</b></div></div>` +
    '<p>Every crash point is drawn by the game server.</p>' +
    '<svg class="m-waves" viewBox="0 0 400 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 22c40-14 80 14 120 0s80-14 120 0 80 14 160-4v42H0z" fill="rgba(47,183,201,.18)"/><path d="M0 34c50-12 90 12 140 0s90-12 140 0 70 10 120-2v28H0z" fill="rgba(47,183,201,.28)"/></svg></div>';
  return `<div class="m-home">${hero}${list}${foot}</div>`;
}

function betsTable(rows) {
  const won = rows.filter((b) => b.at), staked = rows.reduce((t, b) => t + b.stake, 0), paid = rows.reduce((t, b) => t + (b.at ? b.win : 0), 0);
  const net = paid - staked;
  const stats = `<div class="m-stats"><div><small>Bets</small><b>${rows.length}</b></div><div><small>Won</small><b>${won.length}</b></div>` +
    `<div><small>Net</small><b class="${net >= 0 ? 'pos' : 'neg'}">${net >= 0 ? '+' : '−'}${fmt(Math.abs(net))}</b></div></div>`;
  const body = rows.map((b) => `<li class="${b.at ? 'won' : 'lost'}"><span class="who"><span>Round ${Number(b.round).toLocaleString('en-US')}${b.slot ? ' · ' + esc(b.slot) : ''}</span></span>` +
    `<span class="bet">${fmt(b.stake)}</span><span class="at">${b.at ? b.at.toFixed(2) + '×' : b.crash ? b.crash.toFixed(2) + '×' : '–'}</span>` +
    `<span class="win">${b.at ? '+' + fmt(b.win) : '−' + fmt(b.stake)}</span></li>`).join('');
  return stats + '<ol class="list m-bets"><li class="head"><span>Round</span><span>Bet</span><span>At</span><span>Result</span></li>' +
    (body || '<li class="empty">No bets yet. Your bets show here after each round.</li>') + '</ol>';
}
function pageBets() {
  // Show this session's bets straight away, then the server's history (it outlives a reload).
  const local = myBets.map((b) => ({ round: b.round, slot: b.slot, stake: b.stake, at: b.at, win: b.win, crash: b.crash }));
  live.client.getMyBets().then((list) => {
    if (menuPage !== 'bets' || !Array.isArray(list)) return;
    const rows = list
      .filter((b) => b.roundId !== game.round || live.status === 'CRASHED') // the bet in play isn't settled yet
      .map((b) => ({ round: b.roundId, stake: Number(b.amount), at: b.cashedOutAt != null ? Number(b.cashedOutAt) : null, win: Number(b.win || 0), crash: null }));
    const box = menuBody.querySelector('[data-bets]'); if (box) box.innerHTML = betsTable(rows);
  }).catch(() => { /* older server without GetMyBets: keep this session's list */ });
  return `<p class="m-lead">Your latest settled bets in Flying Fish Catcher.</p><div data-bets>${betsTable(local)}</div>`;
}

function pageHow() {
  const c = cfg();
  const step = (n, t, d) => `<li><span class="n">${n}</span><div><b>${t}</b><p>${d}</p></div></li>`;
  return '<p class="m-lead">The crew reel in flying fish and the multiplier climbs with every catch. Cash out before the ship drops its sea mine.</p>' +
    '<ol class="m-steps">' +
    step(1, 'Place your bet', `Each round opens with a ${c.betSec}-second betting window. Set a stake on Bet 1, Bet 2 or both, then tap <em>Place bet</em>.`) +
    step(2, 'Watch the haul', 'When betting closes the trawler starts hauling and the multiplier rises from 1.00×. The longer the haul lasts, the higher it goes.') +
    step(3, 'Cash out in time', 'Tap <em>Cash out</em> to bank your stake × the current multiplier. When the sea mine drops the round is over, and any bet still riding is lost.') +
    step(4, 'Let it run for you', `<em>Auto cash out</em> banks a bet the moment it reaches your target (from ${c.minAuto.toFixed(2)}×). <em>Auto bet</em> places the same stake every round.`) +
    '</ol>' +
    '<div class="m-note"><b>Tip</b> Press <kbd>Space</kbd> to place or cash out Bet 1. Use both slips to play it safe with one bet and chase a big haul with the other.</div>';
}

function pageRules() {
  const c = cfg();
  const li = (t) => `<li>${t}</li>`;
  return '<ul class="m-rules">' +
    li(`Each round has three parts: <b>betting</b> (${c.betSec} s), the <b>haul</b> while the multiplier climbs, and the <b>mine</b>, when the round ends and the result shows for ${c.crashSec} s.`) +
    li('Bets are only taken during the betting window. You can cancel a bet until the haul starts.') +
    li(`You can have up to <b>${c.slots}</b> bets in a round. Each one cashes out on its own.`) +
    li('A cash-out pays <b>stake × multiplier</b> at the moment it is processed by the game server.') +
    li(`The multiplier starts at 1.00× and grows over time: about 2× after ${secsTo(2, c.rate).toFixed(1)} s, 5× after ${secsTo(5, c.rate).toFixed(1)} s and 10× after ${secsTo(10, c.rate).toFixed(1)} s.`) +
    li('A round can end at any point, even straight away at 1.00×. A bet that is not cashed out when the mine drops is lost.') +
    li(`Auto cash-out runs on the game server, so it still pays if you lose connection. A bet without one stays in play and is settled when the round ends.`) +
    li(`Winnings are capped at <b>${big(c.maxWin)}</b> per round, and the multiplier at <b>${big(c.maxMult)}×</b>.`) +
    li(`The return to player (RTP) is <b>${RTP}%</b>.`) +
    li('The fish, sea creatures, crew and the other names in <em>All bets</em> are animation only. They never change the result.') +
    li('Every crash point is drawn by the game server before the round starts. A malfunction voids all pays and plays.') +
    '</ul>';
}

function pageFair() {
  const f = live.fairness || {};
  const hash = live.seedHash || f.currentServerSeedHash, rev = revealedSeed();
  const prev = rev && rev.seed;
  const code = (v) => (v ? `<code>${esc(v)}</code>` : '<code class="na">Not available yet</code>');
  return `<p class="m-lead">Every crash point comes from the game server's random number generator (EasyRNG) and is fixed before the round starts, so it can't be changed once bets are in.</p>` +
    '<h3 class="m-h">How it works</h3><ol class="m-rules m-num">' +
    '<li>The server picks a secret <b>server seed</b> and shows you its <b>SHA-256 hash</b> first.</li>' +
    '<li>Each round\'s crash point is worked out from that seed and the round number (the <b>nonce</b>).</li>' +
    '<li>When the seed is replaced, the old one is revealed. Hash it yourself: it must match the hash you saw before, which proves the results weren\'t changed.</li></ol>' +
    '<h3 class="m-h">This round</h3>' +
    `<div class="m-kv"><small>Round</small><b>${game.round ? game.round.toLocaleString('en-US') : '–'}</b></div>` +
    (live.nonce != null ? `<div class="m-kv"><small>Nonce</small><b>${esc(live.nonce)}</b></div>` : '') +
    `<div class="m-field"><small>Server seed hash</small>${code(hash)}</div>` +
    `<h3 class="m-h">Previous seed</h3><div class="m-field"><small>Revealed server seed${rev && rev.at ? ' · ' + esc(rev.at) : ''}</small>${code(prev)}</div>` +
    (prev ? `<div class="m-field"><small>Its hash, shown before it was revealed</small>${code(rev.hash)}</div>` +
      '<button class="m-btn" type="button" data-verify>Check it (SHA-256)</button><div class="m-field" data-out hidden><small>SHA-256 of the revealed seed</small><code></code><p class="m-ok"></p></div>'
      : '<p class="m-lead">The seed changes every 1,000 rounds; the old one shows here once it has been replaced.</p>');
}
/** The last server seed the game server revealed: { seed, hash, at } or null. */
function revealedSeed() {
  const p = live.fairness && live.fairness.previousServerSeed;
  if (!p) return null;
  if (typeof p === 'string') return { seed: p, hash: null, at: null };
  const at = p.revealedAt ? new Date(p.revealedAt) : null;
  return { seed: p.serverSeed, hash: p.serverSeedHash, at: at && !isNaN(at) ? at.toLocaleString() : null };
}

// The crew's catches. Rarity follows pickKind() in 03-creatures.js; fish are scenery and never change a payout.
const CATCHES = [
  ['flyer', 'Common', 'Any multiplier'],
  ['mahi', 'Common', 'Any multiplier'],
  ['puffer', 'Uncommon', 'Any multiplier'],
  ['snapper', 'Rod catch', 'Sipho\u2019s rod'],
  ['tuna', 'Uncommon', 'More from 1.5\u00d7'],
  ['sail', 'Rare', 'From 3\u00d7, a frenzy at 8\u00d7'],
  ['gold', 'Very rare', 'Rare, common from 15\u00d7'],
];
const RARITY_COLOUR = { Common: '#7af2c6', Uncommon: '#9fd8ff', 'Rod catch': '#d8b46f', Rare: '#ffb35c', 'Very rare': '#ffd27a' };
function pageFish() {
  const guide = Object.fromEntries(SEA_GUIDE.map(([k, n, d, w]) => [k, { n, d, w }]));
  const caught = (k) => (game.catches && game.catches[k]) || 0;
  const total = CATCHES.reduce((t, [k]) => t + caught(k), 0);
  const row = (k, rarity, when) => {
    const g = guide[k] || { n: KINDS[k] ? KINDS[k].name : k, d: '' };
    const c = RARITY_COLOUR[rarity] || '#9fd8ff', n = caught(k);
    return `<li><span class="fi">${ICONS[k] ? `<img src="${ICONS[k]}" alt="">` : ''}</span><div class="ft"><b>${esc(g.n)}</b><small>${esc(g.d)}</small>` +
      `<span class="fc"><em style="--c:${c}">${esc(rarity)}</em><em>${esc(when)}</em></span></div><span class="fn"><b>${n}</b><small>caught</small></span></li>`;
  };
  const extra = SEA_GUIDE.filter(([k]) => !CATCHES.some(([c]) => c === k)).map(([k, n, d, w]) =>
    `<li><span class="fi">${ICONS[k] ? `<img src="${ICONS[k]}" alt="">` : ''}</span><div class="ft"><b>${esc(n)}</b><small>${esc(d)}</small><span class="fc"><em>${esc(/^\d/.test(w) ? 'From ' + w : w)}</em></span></div></li>`).join('');
  return `<p class="m-lead">The crew haul these in while the multiplier climbs. Rarer fish show up as it gets higher.</p>` +
    `<div class="m-stats"><div><small>Kinds of fish</small><b>${CATCHES.length}</b></div><div><small>Caught this session</small><b>${total}</b></div><div><small>Rarest</small><b>Golden</b></div></div>` +
    `<ul class="m-fish">${CATCHES.map(([k, r, w]) => row(k, r, w)).join('')}</ul>` +
    `<div class="m-note"><b>Good to know</b> Catches are part of the show. They don\u2019t change your winnings: a cash-out always pays your stake \u00d7 the multiplier.</div>` +
    `<h3 class="m-h">You might also see</h3><ul class="m-fish m-fish-sm">${extra}</ul>`;
}

function pageLimits() {
  const c = cfg();
  const row = (k, v) => `<div class="m-kv"><small>${k}</small><b>${v}</b></div>`;
  return '<p class="m-lead">Set by the game server for Flying Fish Catcher.</p><div class="m-card">' +
    row('Minimum bet', fmt(c.minBet)) + row('Maximum bet', fmt(c.maxBet)) + row('Maximum win per round', fmt(c.maxWin)) +
    row('Maximum multiplier', `${big(c.maxMult)}×`) + row('Bets per round', c.slots) + row('Lowest auto cash-out', `${c.minAuto.toFixed(2)}×`) +
    row('Betting window', `${c.betSec} s`) + row('Return to player', `${RTP}%`) + '</div>';
}

const RENDER = { bets: pageBets, fish: pageFish, how: pageHow, rules: pageRules, fair: pageFair, limits: pageLimits };

/* ---- open, close, navigate ---- */
function menuOpen() { return !menuEl.hidden; }
function showMenuPage(k) {
  menuPage = k || null;
  const p = PAGES.find(([key]) => key === k);
  menuTitle.textContent = p ? p[1] : 'Menu';
  menuBack.hidden = !p;
  menuBody.innerHTML = p ? `<div class="m-page">${RENDER[k]()}</div>` : pageHome();
  menuBody.scrollTop = 0;
  (p ? menuBack : menuBody.querySelector('button'))?.focus();
}
function openMenu(k) {
  menuReturnFocus = document.activeElement;
  menuEl.hidden = menuScrim.hidden = false;
  menuBtn.setAttribute('aria-expanded', 'true');
  requestAnimationFrame(() => { menuEl.classList.add('open'); menuScrim.classList.add('open'); });
  showMenuPage(k);
}
function closeMenu() {
  menuEl.classList.remove('open'); menuScrim.classList.remove('open');
  menuBtn.setAttribute('aria-expanded', 'false');
  setTimeout(() => { if (!menuEl.classList.contains('open')) menuEl.hidden = menuScrim.hidden = true; }, 220);
  menuPage = null;
  (menuReturnFocus && menuReturnFocus.focus ? menuReturnFocus : menuBtn).focus();
}

menuBtn.addEventListener('click', () => (menuOpen() ? closeMenu() : openMenu()));
menuClose.addEventListener('click', closeMenu);
menuScrim.addEventListener('click', closeMenu);
menuBack.addEventListener('click', () => showMenuPage(null));
menuBody.addEventListener('click', async (e) => {
  const go = e.target.closest('[data-page]'); if (go) { showMenuPage(go.dataset.page); return; }
  if (e.target.closest('[data-verify]')) {
    const rev = revealedSeed(), out = menuBody.querySelector('[data-out]');
    if (!rev || !rev.seed || !out) return;
    const ok = out.querySelector('.m-ok');
    try {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rev.seed));
      const got = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
      out.querySelector('code').textContent = got;
      const match = rev.hash && got === String(rev.hash).toLowerCase();
      ok.textContent = rev.hash ? (match ? '✓ Matches the hash shown before. The results were not changed.' : '✗ Does not match the hash shown before.') : '';
      ok.className = 'm-ok ' + (match ? 'pos' : 'neg');
    } catch (err) { out.querySelector('code').textContent = 'Your browser can’t hash here. Use any SHA-256 tool.'; ok.textContent = ''; }
    out.hidden = false;
  }
});
document.addEventListener('keydown', (e) => {
  if (!menuOpen()) return;
  if (e.key === 'Escape') { e.preventDefault(); if (menuPage) showMenuPage(null); else closeMenu(); return; }
  if (e.key === 'Tab') { // keep focus inside the drawer
    const f = [...menuEl.querySelectorAll('button:not([hidden]), [href], [tabindex]:not([tabindex="-1"])')].filter((x) => x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});
// keep the open page current (limits arrive with the first snapshot, the seed hash changes every
// round); it only redraws when something changed, and never over a hash the player just checked
setInterval(() => {
  if (menuOpen() && !menuPage) { // home: just refresh the live balance and round
    const b = menuBody.querySelector('[data-live="bal"]'), r = menuBody.querySelector('[data-live="round"]');
    if (b) b.textContent = bal == null ? '—' : fmt(bal);
    if (r) r.textContent = game.round ? game.round.toLocaleString('en-US') : '–';
    return;
  }
  if (!menuOpen() || !['fair', 'limits', 'rules', 'fish'].includes(menuPage)) return;
  if (menuBody.querySelector('[data-out]:not([hidden])')) return;
  const html = `<div class="m-page">${RENDER[menuPage]()}</div>`;
  if (menuBody.innerHTML === html) return;
  const y = menuBody.scrollTop; menuBody.innerHTML = html; menuBody.scrollTop = y;
}, 2000);

/* ---- scroll fades: fade an edge only when there's more content past it ---- */
function updateFade(el, topToo) {
  const more = el.scrollHeight - el.clientHeight > 2;
  const f = [];
  if (more && topToo && el.scrollTop > 2) f.push('top');
  if (more && el.scrollTop + el.clientHeight < el.scrollHeight - 2) f.push('bottom');
  const v = f.join(' ');
  if ((el.getAttribute('data-fade') || '') !== v) { if (v) el.setAttribute('data-fade', v); else el.removeAttribute('data-fade'); }
}
for (const el of [menuBody, ...document.querySelectorAll('.pane')]) {
  const top = el === menuBody; // the bets lists keep their sticky column headers, so they only fade at the bottom
  el.addEventListener('scroll', () => updateFade(el, top), { passive: true });
  if (window.ResizeObserver) new ResizeObserver(() => updateFade(el, top)).observe(el);
  if (window.MutationObserver) new MutationObserver(() => updateFade(el, top)).observe(el, { childList: true, subtree: true });
}