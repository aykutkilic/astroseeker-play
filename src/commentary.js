// What the astrologer says. Celeste is an expert – traditional astrology, Alcabitus houses,
// the seven classical planets – with a dry sense of humour. Every fact about the chart
// comes from the engine (astro.js / whatif.js); the jokes are the commentator's own.
import { moonLight } from './stats.js';
import { SIGNS, PLANETS, HOUSE_TOPIC, HOUSE_SHORT, dignity, rulerOf, signOf, sep, ordinal, fmtDeg, norm, elementOf } from './astro.js';

// (each line reads either way: {w}verb → "would verb" / "verb", {a|b} → "would a" / "b")
export const mood = (s, cond) => s.replace(/\{w\}/g, cond ? 'would ' : '').replace(/\{([^|}]+)\|([^}]+)\}/g, (_, a, b) => (cond ? `would ${a}` : b));
const RISING = [
  'You {w}walk into every room forehead first, slightly too fast.',
  'People {w}meet you and immediately think: this one owns good cushions.',
  'You {w}introduce yourself twice, in two different voices, and both {be|are} charming.',
  'Strangers {w}tell you their troubles at bus stops. You {w}bring snacks.',
  'Entrances {w}become a lifestyle. Hair {become|becomes} a strategy.',
  'You {w}arrive early, spot the typo in the menu, and {be|are} quietly right about it.',
  'You {be|are} so pleasant at first meeting that nobody notices you never choose a restaurant.',
  'People {w}sense you know their password. You {w}say nothing. You {w}just smile.',
  'You {w}greet the world as if it had promised you an adventure, and hold it to that.',
  'You {w}look forty at nine and twenty-five at sixty. Saturn pays its pensions late but well.',
  'People {w}find you friendly and slightly unknowable, like a well-designed robot.',
  'You {w}drift into rooms like mist, apologise to the furniture, and {be|are} adored for it.',
];
const SUN = [
  'You {have entered|entered} life already in a hurry, horns first.',
  'A slower pace, a better sofa, a firm opinion on bread.',
  'Twice the conversation, half the attention span, and a phone at three percent.',
  'You {w}keep every birthday card since nursery and cry at adverts for soup.',
  'A natural leader, and a natural owner of at least one dramatic coat.',
  'The kind of person who alphabetises the spice rack and sleeps beautifully.',
  'You {w}weigh every option so fairly that lunch {take|takes} until dinner.',
  'Intense, private, and fully aware of what everyone in the room did last summer.',
  'Free, honest to a fault, and fond of announcing travel plans you then actually make.',
  'Responsible since the age of four. The other toddlers called you sir.',
  'Brilliant, detached, and always in a group chat about something nobody else has heard of yet.',
  'Dreamy, kind, and forever losing an umbrella in a perfectly poetic way.',
];
const MOON = [
  'Your feelings {w}arrive like a fire alarm: loud, brief, and over by lunchtime.',
  'Emotional security {come|comes} in the form of a reliable snack drawer.',
  'You {w}process every feeling by talking about it to three different friends.',
  'The Moon at home in Cancer: every emotion with full surround sound.',
  'Your moods {w}want an audience, and preferably applause.',
  'You {w}soothe yourself by tidying. Deeply. At midnight.',
  'You {w}only feel at peace once everyone else in the room gets along.',
  'Feelings {be|are} kept like secrets in a safe, and you {w}know the combination of everyone else’s.',
  'Restless feelings: a bad day {be|is} cured with a train ticket.',
  'Your feelings {w}schedule themselves for after the deadline.',
  'You {w}feel things, and then write a lovely, detached essay about having felt them.',
  'You {w}absorb everyone’s moods like a sponge, then need a nap and a sea view.',
];
const MC = [
  'A career built on starting things: you {be|are} everybody’s first boss.',
  'A career that pays steadily and comes with a lovely chair.',
  'Professionally, you {w}juggle several jobs and {be|are} good at all of the talking parts.',
  'You {w}run the place like a family, with a biscuit tin in the meeting room.',
  'Your public life {want|wants} a stage, lighting and, ideally, a cape.',
  'The world {know|knows} you as the person who actually reads the instructions.',
  'Your reputation {rest|rests} on diplomacy, good taste and very nice shoes.',
  'You {be|are} known for knowing things nobody told you. Detectives, surgeons and tax inspectors, take note.',
  'A career abroad, or in teaching, or in telling large rooms what life means.',
  'The classic: a corner office, a long plan, and a slow climb to the very top.',
  'You {be|are} famous for an idea that only makes sense twenty years later.',
  'A career in the arts, healing or the mysterious – your CV {be|is} written in watercolour.',
];
const STYLE = [
  'impulsively, with a helmet on', 'slowly and with excellent snacks', 'in two minds and three tabs',
  'with tears and a casserole', 'loudly and in full costume', 'with a checklist and a label maker',
  'politely and after a long consultation', 'in total secrecy', 'optimistically and slightly abroad',
  'with a five-year plan and a frown', 'unconventionally, probably at three in the morning', 'mystically and somewhat damply',
];
const ROLE = { Sun: 'your spotlight', Moon: 'your moods', Mercury: 'your chatter', Venus: 'your charm', Mars: 'your temper', Jupiter: 'your luck', Saturn: 'your homework' };
const WHO = { Sun: 'the Sun, the king of the sky', Moon: 'the Moon, keeper of moods', Mercury: 'Mercury, the messenger', Venus: 'Venus, the charmer', Mars: 'Mars, the brawler', Jupiter: 'Jupiter, the great benefic', Saturn: 'Saturn, the strict old schoolmaster' };
const DIGNITY = {
  domicile: ['{p} is at home in {s}: slippers on, running the place.', '{p} rules {s}, so here it is the landlord, not the lodger.'],
  exaltation: ['{p} is exalted in {s}: an honoured guest, given the best room and the good towels.', 'In {s}, {p} is exalted. Ptolemy would nod approvingly.'],
  detriment: ['{p} is in detriment in {s}, the sign opposite its home: like a cat at a dog show, trying to look relaxed.', 'In {s}, {p} is in detriment. It works, but it works in borrowed shoes.'],
  fall: ['{p} is in its fall in {s}. It tries terribly hard, bless it.', '{p} in {s} is in fall: brilliant intentions, wobbly execution.'],
};
const ASPECT = {
  conjunction: ['fused together like two magnets in a sock', 'sharing one seat on the bus'],
  opposition: ['staring each other down across the whole sky', 'on opposite ends of a very long table'],
  square: ['arguing at right angles', 'in a ninety-degree standoff – friction, but also traction'],
  trine: ['best friends, a hundred and twenty degrees of easy harmony', 'in a trine: things simply flow, like a good waiter'],
  sextile: ['on friendly texting terms', 'in a sextile: an open door, if you bother to walk through it'],
};
const STAR = {
  Regulus: 'the royal star in the heart of the Lion – success, the old books say, as long as you never take revenge',
  Algol: 'Algol, the Demon Star, Medusa’s head – astrologers have been nervous about it for two thousand years',
  Spica: 'Spica, the ear of wheat in the Virgin’s hand – a gift star, generous and clever',
  Antares: 'Antares, the red heart of the Scorpion, the rival of Mars',
  Aldebaran: 'Aldebaran, the eye of the Bull, one of the four royal stars of Persia',
  Fomalhaut: 'Fomalhaut, the royal star of the south, dreamy and idealistic',
  Sirius: 'Sirius, the Dog Star, the brightest in the whole night sky',
  Vega: 'Vega, the falling eagle – charisma, music, and a touch of theatre',
  Arcturus: 'Arcturus, the guardian of the Bear, a star of pathfinders',
  Capella: 'Capella, the little she-goat – curiosity and a love of learning',
  Pollux: 'Pollux, the immortal twin, a fighter',
  Castor: 'Castor, the mortal twin, quick-witted',
  Betelgeuse: 'Betelgeuse, the giant shoulder of Orion',
  Rigel: 'Rigel, the foot of Orion – the teacher’s star',
  Procyon: 'Procyon, the little dog, quick to rise and quick to fall',
  Alcyone: 'Alcyone, brightest of the Pleiades – the old books say: something to weep about',
  Deneb: 'Deneb, the tail of the Swan',
  Altair: 'Altair, the flying eagle – bold and quick',
  Achernar: 'Achernar, the end of the river',
};
export const LORE = [
  'The houses here are Alcabitus houses, named after al-Qabisi, an astrologer at the court of Sayf al-Dawla in tenth-century Aleppo. The app is very old school. I approve.',
  'Ptolemy wrote the Tetrabiblos in Alexandria in the second century. Astrologers still quote it, mostly to disagree with each other.',
  'Johannes Kepler cast horoscopes to pay his bills. He called astrology the foolish daughter who feeds her wise but poor mother, astronomy.',
  'William Lilly published Christian Astrology in sixteen forty-seven – in English rather than Latin, which scandalised the learned.',
  'These are tropical signs: Aries begins at the spring equinox, wherever the stars happen to be. Precession has slid the constellations nearly a whole sign since Ptolemy. Please do not tell the sidereal astrologers I said nearly.',
  'Saturn takes about twenty-nine and a half years to come back to where it was when you were born. Hence the famous Saturn return, and a great many sudden career changes at twenty-nine.',
  'Mercury goes retrograde about three times a year, for around three weeks each time. It does not actually go backwards. It only looks that way from here – rather like most excuses.',
  'Jupiter takes about twelve years to go round the zodiac: roughly one sign a year, like a very slow and very generous birthday guest.',
  'The word disaster means a bad star. And influenza is Italian for influence – it was once blamed on the heavens.',
  'The Moon moves about thirteen degrees a day, faster than anything else in your chart. It changes sign every two and a half days, which explains a lot about everyone.',
  'The Ascendant runs through all twelve signs in a single day – roughly a degree every four minutes. That is why astrologers pester you for your birth time. To the minute, please.',
  'Persia had four royal stars, the watchers of the sky: Aldebaran, Regulus, Antares and Fomalhaut.',
  'The Part of Fortune is a Hellenistic lot: Ascendant plus Moon minus Sun by day, and the other way round by night. Sect matters, darling.',
  'In traditional astrology Jupiter and Venus are the benefics, Mars and Saturn the malefics. By day Saturn behaves better; by night it is Mars who calms down. Even troublemakers have shifts.',
  'Uranus, Neptune and Pluto? Not in this chart. The ancients had seven planets, and frankly they kept them busy enough.',
  'Guido Bonatti, in the thirteenth century, told generals when to attack. He was famous, well paid, and occasionally right.',
];

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const the = (p) => (p === 'Sun' || p === 'Moon' ? `the ${p}` : p);
const pick = (a, rnd) => a[Math.floor(rnd() * a.length) % a.length];

export function fmtTime(min) {
  const m = Math.abs(min);
  if (m < 1) return `${Math.max(1, Math.round(m * 60))} seconds`;
  if (m < 90) { const r = Math.round(m); return `${r} minute${r === 1 ? '' : 's'}`; }
  if (m < 48 * 60) { const h = Math.round(m / 6) / 10; return `${h % 1 ? h.toFixed(1) : h} hours`; }
  const d = Math.round(m / 1440); return `${d} day${d === 1 ? '' : 's'}`;
}
export function fmtKm(km) {
  const k = Math.abs(km);
  if (k < 1) return `${Math.max(50, Math.round(k * 20) * 50)} metres`;
  if (k < 10) return `${k.toFixed(1)} kilometres`;
  return `${Math.round(k)} kilometres`;
}
function distanceHint(km) {
  const k = Math.abs(km);
  if (k < 0.4) return 'Literally the other end of the maternity ward.';
  if (k < 2) return 'A stroll. Your mother could have walked it, in theory.';
  if (k < 15) return 'One taxi ride. One!';
  if (k < 60) return 'About a marathon. Your destiny, decided by a traffic jam.';
  if (k < 400) return 'A train ride with a sandwich.';
  return 'A short flight. Hand luggage only, but a whole new destiny.';
}

export class Astrologer {
  constructor(rnd = Math.random) { this.rnd = rnd; this.used = new Map(); this.reset(); }
  reset() { this.told = new Set(); this.lore = LORE.map((_, i) => i).sort(() => this.rnd() - 0.5); }
  once(key) { if (this.told.has(key)) return false; this.told.add(key); return true; }
  // a wording from a set, none twice until all are used
  one(id, set) {
    const seen = this.used.get(id) || [];
    let left = set.map((_, i) => i).filter((i) => !seen.includes(i));
    if (!left.length) { left = set.map((_, i) => i); this.used.set(id, []); }
    const i = left[Math.floor(this.rnd() * left.length) % left.length];
    this.used.set(id, [...(this.used.get(id) || []), i]);
    return set[i];
  }
  fill(t, v) { return t.replace(/\{(\w+)\}/g, (_, k) => (v[k] === undefined ? '' : String(v[k]))); }

  // ---- the chart, on first sight

  intro(c, name) {
    const sun = signOf(c.objects.Sun.lon), moon = signOf(c.objects.Moon.lon), asc = signOf(c.asc);
    const hi = name ? `${name}, darling.` : 'Hello, darling.';
    const open = this.one('intro', [
      `${hi} I’m Celeste, your astrologer. Let me look… Sun in ${SIGNS[sun]}, Moon in ${SIGNS[moon]}, ${SIGNS[asc]} rising.`,
      `${hi} Celeste here. The sky is set: ${SIGNS[sun]} Sun, ${SIGNS[moon]} Moon, and ${SIGNS[asc]} on the eastern horizon.`,
    ]);
    const sect = c.general.isDiurnal ? 'A day chart – the Sun was above the horizon.' : 'A night chart – the Sun was below the horizon, sleeping it off.';
    const end = sun === asc ? ` A double ${SIGNS[sun]}! The universe really wanted to make a point.` : ' Oh, this is going to be fun.';
    return { text: `${open} ${sect}${end}`, prio: 9, focus: ['Sun', 'Moon', 'Asc'] };
  }

  // ---- a planet

  planet(c, p) {
    const o = c.objects[p], s = signOf(o.lon), h = c.houseOf[p], v = { p, s: SIGNS[s] };
    const parts = [`${cap(WHO[p] || p)}, at ${fmtDeg(o.lon)} in your ${ordinal(h)} house of ${HOUSE_TOPIC[h]}.`];
    const d = dignity(p, o.lon);
    if (d) parts.push(this.fill(this.one(`dig${d}`, DIGNITY[d]), v));
    else { const r = rulerOf(s); if (r !== p) parts.push(`It is a guest in ${SIGNS[s]}, so it answers to ${the(r)}, the ruler of that sign.`); }
    if (o.isRetrograde) parts.push(this.one('retro', [`And it is retrograde: walking backwards, muttering, checking it locked the door.`, `Retrograde, too – it is reviewing, revising and re-sending, the way you do with important emails.`]));
    if (p !== 'Sun') {
      const g = sep(o.lon, c.objects.Sun.lon);
      if (g < 17 / 60) parts.push('Cazimi! In the very heart of the Sun – the rarest throne in astrology.');
      else if (g < 8.5) parts.push('It is combust, too close to the Sun: like standing next to a celebrity, nobody sees you.');
    }
    parts.push(`${cap(ROLE[p] || p)}, handled ${STYLE[s]}.`);
    return { text: parts.join(' '), prio: 6, focus: [p] };
  }

  point(c, p) {
    const h = c.houseOf[p], lon = c.objects[p].lon;
    if (p === 'Pars Fortuna') return { text: `Your Part of Fortune is at ${fmtDeg(lon)}, in the ${ordinal(h)} house of ${HOUSE_TOPIC[h]}. That is where the coins fall out of the sky. Keep your pockets open there.`, prio: 5, focus: [p] };
    if (p === 'North Node') return { text: `The North Node, the dragon’s head, is in your ${ordinal(h)} house: ${HOUSE_TOPIC[h]}. That is your soul’s homework, and yes, it will be marked.`, prio: 5, focus: [p] };
    return { text: `The South Node, the dragon’s tail, sits in your ${ordinal(h)} house: ${HOUSE_TOPIC[h]}. Old talents, old habits. Comfortable, a bit like an old cardigan.`, prio: 4, focus: [p] };
  }

  angle(c, a) {
    const lon = a === 'Asc' ? c.asc : a === 'MC' ? c.mc : a === 'Desc' ? norm(c.asc + 180) : norm(c.mc + 180), s = signOf(lon);
    if (a === 'Asc') return { text: `Your Ascendant is ${fmtDeg(lon)}, rising in the east as you were born. ${mood(RISING[s], false)} And the ruler of your chart is ${the(rulerOf(s))}.`, prio: 6, focus: ['Asc', rulerOf(s)] };
    if (a === 'MC') return { text: `The Midheaven, at ${fmtDeg(lon)}: the top of the chart, your public face. ${mood(MC[s], false)}`, prio: 6, focus: ['MC'] };
    if (a === 'Desc') return { text: `The Descendant, at ${fmtDeg(lon)}, setting in the west: the kind of partner you go looking for. ${SIGNS[s]}. Good luck to them.`, prio: 5, focus: ['Desc'] };
    return { text: `The IC, at ${fmtDeg(lon)}, the very bottom of the chart: roots, home, and where you go to hide. ${SIGNS[s]}-flavoured.`, prio: 5, focus: ['IC'] };
  }

  aspect(c, x) {
    const off = x.off < 1 ? 'almost exactly' : `within ${Math.round(x.off)} degree${Math.round(x.off) === 1 ? '' : 's'}`;
    const text = `${cap(the(x.a))} and ${the(x.b)} are in ${x.name === 'opposition' ? 'opposition' : `a ${x.name}`}, ${off}: ${this.one(`asp${x.name}`, ASPECT[x.name])}. ${cap(ROLE[x.a])} meets ${ROLE[x.b]}.`;
    return { text, prio: 5, focus: [x.a, x.b], aspect: x };
  }

  moon(c) {
    const ph = moonLight(c).phase;
    return { text: `The Moon is in its ${ph} phase, in ${SIGNS[signOf(c.objects.Moon.lon)]}. ${mood(MOON[signOf(c.objects.Moon.lon)], false)}`, prio: 4, focus: ['Moon'] };
  }

  star(c) {
    const pts = [...PLANETS.map((p) => [p, c.objects[p].lon]), ['the Ascendant', c.asc], ['the Midheaven', c.mc]];
    const hits = [];
    for (const [name, st] of Object.entries(c.fixedStars)) {
      if (!STAR[name]) continue;
      for (const [p, lon] of pts) { const d = sep(lon, st.lon); if (d < 1.5) hits.push({ p, name, d }); }
    }
    const fresh = hits.filter((h) => !this.told.has(`star${h.name}${h.p}`)).sort((a, b) => a.d - b.d)[0];
    if (!fresh) return null;
    this.told.add(`star${fresh.name}${fresh.p}`);
    return { text: `${cap(fresh.p)} sits right on ${STAR[fresh.name]}. Fixed stars do not move much, but when they touch a planet, the old astrologers sat up straight.`, prio: 6, focus: [fresh.p.startsWith('the ') ? (fresh.p === 'the Ascendant' ? 'Asc' : 'MC') : fresh.p], star: fresh.name };
  }

  // ---- "if you had been born…"

  whatIf(c, w) {
    const t = w.kind === 'time';
    const when = t ? `${fmtTime(w.delta)} ${w.delta < 0 ? 'earlier' : 'later'}` : `${fmtKm(w.delta)} ${w.axis === 'east' ? (w.delta > 0 ? 'to the east' : 'to the west') : (w.delta > 0 ? 'to the north' : 'to the south')}`;
    const If = this.one('if', ['If you had been born', 'Had you been born', 'Had you arrived']);
    const tail = t ? '' : ` ${distanceHint(w.delta)}`;
    let text, focus = [];
    switch (w.what) {
      case 'asc':
        text = `${If} ${when}, you would have ${SIGNS[w.to]} rising instead of ${SIGNS[w.from]}. ${mood(RISING[w.to], true)}${tail}`; focus = ['Asc']; break;
      case 'mc':
        text = `${If} ${when}, ${SIGNS[w.to]} would crown your chart instead of ${SIGNS[w.from]} – that is your career, darling. ${mood(MC[w.to], true)}${tail}`; focus = ['MC']; break;
      case 'cusp': {
        const n = w.cusp;
        text = `${If} ${when}, your ${ordinal(n)} house – ${HOUSE_TOPIC[n]} – would begin in ${SIGNS[w.to]} instead of ${SIGNS[w.from]}. You would deal with ${HOUSE_SHORT[n]} ${STYLE[w.to]}.${tail}`; break;
      }
      case 'house': {
        const p = w.planet, a = w.from, b = w.to;
        text = `${If} ${when}, ${the(p)} would have strolled from your ${ordinal(a)} house of ${HOUSE_TOPIC[a]} into the ${ordinal(b)}, ${HOUSE_TOPIC[b]}. ${this.houseJoke(p, a, b)}${tail}`; focus = [p]; break;
      }
      case 'sun':
        text = `${If} ${when}, you would be a ${SIGNS[w.to]}, not a ${SIGNS[w.from]}. ${mood(SUN[w.to], true)} Different birthday cake, too.`; focus = ['Sun']; break;
      case 'moon':
        text = `${If} ${when}, your Moon would be in ${SIGNS[w.to]} rather than ${SIGNS[w.from]}. ${mood(MOON[w.to], true)}`; focus = ['Moon']; break;
      case 'sect':
        text = w.to
          ? `${If} ${when}, the Sun would have risen and you would have a day chart. Saturn would behave better, Mars would misbehave more – the troublemakers swap shifts.`
          : `${If} ${when}, the Sun would have set and you would have a night chart. Mars would calm down, Saturn would get grumpier, and your Part of Fortune would move house entirely.`;
        focus = ['Sun']; break;
      case 'retro':
        text = w.to
          ? `${If} ${when}, ${w.planet} would have been retrograde. ${w.planet === 'Mercury' ? 'A lifelong excuse for every lost email and missed train – think what you have been denied!' : `${cap(ROLE[w.planet])} would come with a rewind button.`}`
          : `${If} ${when}, ${w.planet} would no longer be retrograde. ${cap(ROLE[w.planet])}, suddenly going forwards like everyone else. How dull.`;
        focus = [w.planet]; break;
      default: return null;
    }
    const ghost = w.ghostLon !== undefined ? { lon: w.ghostLon, label: t ? `${w.delta < 0 ? '−' : '+'}${fmtTime(w.delta)}` : `${fmtKm(w.delta)} ${w.axis === 'east' ? (w.delta > 0 ? 'E' : 'W') : (w.delta > 0 ? 'N' : 'S')}`, from: this.ghostFrom(c, w) } : null;
    return { text, prio: 7, focus, ghost, whatIf: w };
  }
  ghostFrom(c, w) {
    if (w.what === 'asc') return c.asc;
    if (w.what === 'mc') return c.mc;
    if (w.what === 'cusp') return c.cusps[w.cusp - 1];
    if (w.what === 'sun') return c.objects.Sun.lon;
    if (w.what === 'moon') return c.objects.Moon.lon;
    if (w.what === 'house') { const pl = c.objects[w.planet].lon; return c.cusps.reduce((b, x) => (sep(x, pl) < sep(b, pl) ? x : b), c.cusps[0]); }
    return undefined;
  }
  houseJoke(p, a, b) {
    const role = ROLE[p];
    if (p === 'Saturn') return `The strict schoolmaster would be marking your ${HOUSE_SHORT[b]} instead of your ${HOUSE_SHORT[a]}. Pick your detention.`;
    if (p === 'Jupiter') return `That is your luck moving from ${HOUSE_SHORT[a]} to ${HOUSE_SHORT[b]}. Fewer blessings in one place, more in the other – Jupiter only has so many gift bags.`;
    if (p === 'Mars') return `Your temper would pick fights about ${HOUSE_SHORT[b]} instead of ${HOUSE_SHORT[a]}. Different arguments, same volume.`;
    if (p === 'Venus') return `Your charm would be spent on ${HOUSE_SHORT[b]} rather than ${HOUSE_SHORT[a]}. Someone is getting flowers, and it is not who you think.`;
    if (p === 'Sun') return `The spotlight of your whole life would swing from ${HOUSE_SHORT[a]} to ${HOUSE_SHORT[b]}. That is not a small edit. That is a different film.`;
    if (p === 'Moon') return `Your moods would move from ${HOUSE_SHORT[a]} to ${HOUSE_SHORT[b]}. You would cry about completely different things.`;
    return `${cap(role)} would be all about ${HOUSE_SHORT[b]} instead of ${HOUSE_SHORT[a]}.`;
  }

  // pick a what-if not yet told (nearest first, and never two mirrored cusps)
  nextWhatIf(c, wi, prefer) {
    if (!wi) return null;
    const pool = prefer === 'time' ? wi.time : prefer === 'place' ? wi.place : this.rnd() < 0.55 ? wi.time : wi.place;
    const key = (w) => `wi:${w.kind}:${w.axis || ''}:${w.what === 'cusp' ? `cusp${((w.cusp - 1) % 6) + 1}` : w.what === 'mc' ? 'cusp4' : w.what === 'asc' ? 'cusp1' : w.key}:${Math.sign(w.delta)}`;
    // a little preference for the juicy ones
    const juicy = (w) => (w.what === 'asc' || w.what === 'house' || w.what === 'sun' || w.what === 'sect' ? 0 : w.what === 'cusp' ? 2 : 1);
    const fresh = pool.filter((w) => !this.told.has(key(w))).sort((a, b) => juicy(a) - juicy(b) || Math.abs(a.delta) - Math.abs(b.delta)).slice(0, 4);
    if (!fresh.length) return null;
    const w = fresh[Math.floor(this.rnd() * Math.min(2, fresh.length))];
    this.told.add(key(w));
    if (w.what === 'cusp' && w.cusp > 6) w.cusp -= 6, w.from = (w.from + 6) % 12, w.to = (w.to + 6) % 12, w.ghostLon = w.alt.cusps[w.cusp - 1];
    return this.whatIf(c, w);
  }

  // ---- when nothing has been said for a while
  idle(c, wi, st) {
    const opts = [];
    if (st) opts.push([2.2, () => this.statNote(c, st)]);
    const planetsLeft = PLANETS.filter((p) => !this.told.has(`pl${p}`));
    if (planetsLeft.length) opts.push([3, () => { const p = pick(planetsLeft, this.rnd); this.told.add(`pl${p}`); return this.planet(c, p); }]);
    opts.push([4, () => this.nextWhatIf(c, wi)]);
    const asp = c.aspects.filter((x) => !this.told.has(`asp${x.a}${x.b}`));
    if (asp.length) opts.push([2, () => { const x = asp[0]; this.told.add(`asp${x.a}${x.b}`); return this.aspect(c, x); }]);
    for (const a of ['Asc', 'MC']) if (!this.told.has(`ang${a}`)) opts.push([1.5, () => { this.told.add(`ang${a}`); return this.angle(c, a); }]);
    for (const p of ['Pars Fortuna', 'North Node']) if (!this.told.has(`pt${p}`)) opts.push([0.8, () => { this.told.add(`pt${p}`); return this.point(c, p); }]);
    if (!this.told.has('moonph')) opts.push([0.8, () => { this.told.add('moonph'); return this.moon(c); }]);
    opts.push([1, () => this.star(c)]);
    if (this.lore.length) opts.push([1, () => ({ text: LORE[this.lore.pop()], prio: 3, focus: [] })]);
    for (let tries = 0; tries < 6; tries++) {
      const total = opts.reduce((s, o) => s + o[0], 0);
      let r = this.rnd() * total, i = 0;
      while (r > opts[i][0]) r -= opts[i++][0];
      const out = opts[i][1]();
      if (out) return out;
      opts.splice(i, 1);
      if (!opts.length) break;
    }
    return null;
  }

  // ---- the numbers: dignities, the hour, the Moon's course, the balance
  statNote(c, st) {
    const notes = [];
    const by = [...st.planets].sort((a, b) => b.ess.score - a.ess.score), best = by[0], worst = by[by.length - 1];
    if (best.ess.score >= 4) notes.push(['best', () => ({ text: `By essential dignity your strongest planet is ${the(best.p)}, scoring plus ${best.ess.score}: ${best.ess.tags.join(', ')}. In the old books, that is the one who pays the bills.`, prio: 5, focus: [best.p] })]);
    if (worst.ess.score <= -5) notes.push(['worst', () => ({ text: `${cap(the(worst.p))} scores minus ${-worst.ess.score}${worst.ess.peregrine ? ' – peregrine, which means wandering: no dignity at all where it stands, a planet without a fixed address' : `: ${worst.ess.tags.join(', ')}`}. Do not worry, darling. Plenty of wanderers end up running the place.`, prio: 5, focus: [worst.p] })]);
    for (let i = 0; i < st.planets.length; i++) for (let j = i + 1; j < st.planets.length; j++) {
      const a = st.planets[i], b = st.planets[j];
      if (a.ess.ruler === b.p && b.ess.ruler === a.p) notes.push([`rec${a.p}${b.p}`, () => ({ text: `${cap(the(a.p))} and ${the(b.p)} are in mutual reception: each stands in the other’s sign, like two neighbours who have swapped house keys. They help each other out.`, prio: 6, focus: [a.p, b.p] })]);
    }
    if (st.hour && !st.hour.none) {
      const FLAV = { Sun: 'an hour for kings and for being noticed', Moon: 'an hour for journeys and for change', Mercury: 'an hour for letters, deals and clever talk', Venus: 'an hour for love, music and nice shoes', Mars: 'an hour for quarrels and for courage', Jupiter: 'an hour for luck, law and generosity', Saturn: 'an hour for patience, buildings and long plans' };
      notes.push(['hour', () => ({ text: `You arrived on the day of ${the(st.hour.dayLord)}, in the hour of ${the(st.hour.hourLord)} – ${FLAV[st.hour.hourLord]}, the almanacs say. The ${ordinal(st.hour.hour)} planetary hour, counted from ${st.hour.diurnal ? 'sunrise' : 'sunset'}.`, prio: 5, focus: [st.hour.hourLord] })]);
    }
    if (st.voc) {
      if (st.voc.void) notes.push(['voc', () => ({ text: `Your Moon was void of course: no more aspects before it changed sign. Traditionally that means nothing comes of the matter. Clearly the matter was you, and here you are.`, prio: 6, focus: ['Moon'] })]);
      else if (st.voc.next) notes.push(['voc', () => ({ text: `The Moon’s next appointment, after you were born: a ${st.voc.next.aspect} to ${the(st.voc.next.planet)}. Astrologers read the Moon’s next aspect as where things are heading.`, prio: 5, focus: ['Moon', st.voc.next.planet] })]);
    }
    const EL = ['fire', 'earth', 'air', 'water'], el = st.balance.el, top = el.indexOf(Math.max(...el)), none = el.indexOf(0);
    const LEAN = ['enthusiasm first, details later', 'feet on the ground and a sensible coat', 'ideas, talk, and a slight draught', 'deep feeling and a box of tissues'];
    notes.push(['el', () => ({ text: `Count the elements and your chart leans ${EL[top]}: ${el[top]} points of it. That means ${LEAN[top]}.${none >= 0 ? ` And not one point of ${EL[none]}. You will have to borrow some from your friends.` : ''}`, prio: 4, focus: [] })]);
    notes.push(['sect', () => ({ text: `${st.sect.diurnal ? 'A day chart' : 'A night chart'}, so ${the(st.sect.benefic)} is your benefic of the sect, and ${the(st.sect.contrary)} is the troublemaker contrary to the sect. Every chart has one. Keep an eye on it.`, prio: 4, focus: [st.sect.benefic, st.sect.contrary] })]);
    const fresh = notes.filter(([k]) => !this.told.has(`st${k}`));
    if (!fresh.length) return null;
    const [k, f] = fresh[Math.floor(this.rnd() * fresh.length) % fresh.length];
    this.told.add(`st${k}`);
    return f();
  }

  // ---- the sky moving (time playing, or a step): what changed
  live(prev, c) {
    if (!prev) return null;
    const a0 = signOf(prev.asc), a1 = signOf(c.asc);
    if (a0 !== a1) return { text: this.one('liveAsc', [`${SIGNS[a1]} is rising now! Born this minute? ${mood(RISING[a1], true)}`, `And here comes ${SIGNS[a1]} over the eastern horizon. Anyone born now? ${mood(RISING[a1], true)}`]), prio: 6, focus: ['Asc'] };
    if (prev.general.isDiurnal !== c.general.isDiurnal) return { text: c.general.isDiurnal ? 'Sunrise! The chart turns diurnal. Saturn straightens its tie.' : 'Sunset. A night chart now – Mars relaxes, Saturn sulks.', prio: 6, focus: ['Sun'] };
    for (const p of PLANETS) {
      if (signOf(prev.objects[p].lon) !== signOf(c.objects[p].lon)) return { text: `${cap(the(p))} has just entered ${SIGNS[signOf(c.objects[p].lon)]}. ${p === 'Moon' ? `A baby born now? ${mood(MOON[signOf(c.objects.Moon.lon)], true)}` : `${cap(ROLE[p])}, now handled ${STYLE[signOf(c.objects[p].lon)]}.`}`, prio: 6, focus: [p] };
      if (prev.objects[p].isRetrograde !== c.objects[p].isRetrograde) return { text: c.objects[p].isRetrograde ? `${cap(the(p))} stations and turns retrograde. Everybody check your sent folder.` : `${p} stations direct. Forward again, as if nothing happened.`, prio: 6, focus: [p] };
    }
    for (const p of PLANETS) {
      if (prev.houseOf[p] !== c.houseOf[p]) { const h = c.houseOf[p]; return { text: `${cap(the(p))} slips into the ${ordinal(h)} house: ${HOUSE_TOPIC[h]}. ${this.one('liveHouse', ['Mind the step.', 'New neighbours.', 'Rearranging the furniture already.', 'Wipe your feet.'])}`, prio: 4, focus: [p] }; }
    }
    return null;
  }
  // a click on something in the sky
  explain(c, name) {
    if (PLANETS.includes(name)) { this.told.add(`pl${name}`); return { ...this.planet(c, name), prio: 9 }; }
    if (['Pars Fortuna', 'North Node', 'South Node'].includes(name)) return { ...this.point(c, name), prio: 9 };
    if (['Asc', 'MC', 'Desc', 'IC'].includes(name)) return { ...this.angle(c, name), prio: 9 };
    if (name.startsWith('sign:')) { const s = +name.slice(5); return { text: `${SIGNS[s]}, a ${elementOf(s)} sign, ruled by ${the(rulerOf(s))}. ${mood(SUN[s], false)}`, prio: 9, focus: [] }; }
    if (name.startsWith('house:')) { const h = +name.slice(6); return { text: `The ${ordinal(h)} house: ${HOUSE_TOPIC[h]}. It begins at ${fmtDeg(c.cusps[h - 1])}${PLANETS.some((p) => c.houseOf[p] === h) ? `, and ${PLANETS.filter((p) => c.houseOf[p] === h).join(' and ')} live${PLANETS.filter((p) => c.houseOf[p] === h).length > 1 ? '' : 's'} there` : ', and it is empty – which is fine, an empty house is not an empty life'}.`, prio: 9, focus: PLANETS.filter((p) => c.houseOf[p] === h) }; }
    return null;
  }
}
