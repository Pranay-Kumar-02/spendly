// Reads a question about the person's own money: what is asked, about what, and for which days. Rules only, in
// English, Hindi and Telugu, in both scripts. The answer itself is counted in lib/answers.js, never guessed.
import { addDays, addMonths, daysInMonth, monthOf, startOfWeek } from "../lib/dates.js";
import { sound } from "./features.js";
import { read } from "./read.js";
import { EMPTY, MONTHS, SMALL, WEEKDAYS } from "./words.js";

/** Phrases are compared by their sound, so one spelling is enough for "pichle", "pichhle" and "पिछले". */
const phrases = (text) => text.trim().split(/\s*[|\n]\s*/).map((p) => p.split(/\s+/).map(sound)).sort((a, b) => b.length - a.length);
const words = (text) => new Set(text.trim().split(/\s+/).map(sound));

const PERIODS = [
  ["all", phrases("aaj tak | आज तक")],
  ["before", phrases("day before yesterday | parso | parson | monna | परसों | మొన్న")],
  ["yesterday", phrases("yesterday | kal | ninna | nenna | कल | నిన్న")],
  ["today", phrases("today | aaj | ivala | eeroju | ee roju | iroju | आज | ఈరోజు | ఈ రోజు | ఇవాళ")],
  ["thisWeek", phrases("this week | is hafte | is haftey | is week | ee vaaram | ee varam | ee week | इस हफ्ते | इस हफ़्ते | इस सप्ताह | ఈ వారం")],
  ["lastWeek", phrases("last week | previous week | pichle hafte | pichle week | gata vaaram | gata varam | poyina vaaram | poyina varam | last hafte | पिछले हफ्ते | पिछले हफ़्ते | पिछले सप्ताह | గత వారం | పోయిన వారం")],
  ["thisMonth", phrases("this month | is mahine | is maheene | is month | ee nela | ee month | इस महीने | इस माह | ఈ నెల | ఈ నెలలో | ee nelalo")],
  ["lastMonth", phrases("last month | previous month | pichle mahine | pichle maheene | pichla mahina | pichle month | last mahine | gata nela | gata nelalo | poyina nela | poyina nelalo | पिछले महीने | पिछले माह | గత నెల | గత నెలలో | పోయిన నెల | పోయిన నెలలో")],
  ["thisYear", phrases("this year | is saal | is year | ee samvatsaram | ee yedadi | ee year | इस साल | इस वर्ष | ఈ సంవత్సరం | ఈ ఏడాది")],
  ["lastYear", phrases("last year | previous year | pichle saal | gata samvatsaram | gata yedadi | poyina samvatsaram | पिछले साल | पिछले वर्ष | గత సంవత్సరం | గత ఏడాది | పోయిన సంవత్సరం")],
  ["all", phrases("all time | ever | in total | so far | till now | until now | overall | altogether | ab tak | ippati varaku | ippativaraku | अब तक | ఇప్పటి వరకు | ఇప్పటివరకు")],
];
const LAST = words("last past previous pichle pichhle gata poyina पिछले గత పోయిన");
const UNIT = { day: words("day days din dino dinon roju rojulu rojullo दिन दिनों రోజులు రోజుల రోజుల్లో"), week: words("week weeks hafte hafton vaaralu varalu vaarallo हफ्ते हफ्तों వారాలు వారాల"), month: words("month months mahine mahino mahinon nelalu nelallo महीने महीनों నెలలు నెలల"), year: words("year years saal saalon samvatsaralu साल సంవత్సరాలు") };
const SINCE = words("since from se nundi nunchi से నుండి నుంచి");
const IN = words("in for of during on last");

const ASKED = {
  subscriptions: phrases("subscription | subscriptions | सब्सक्रिप्शन | సబ్‌స్క్రిప్షన్"),
  bills: phrases("bills | which bill | next bill | pending bill | bill due | unpaid bill | bill baaki | bills baaki | bill baki | बिल बाकी | बिल बाकी है | బిల్లులు | billulu"),
  owed: phrases("owe | owes | owed | owing | dena hai | dene hai | dene hain | lena hai | lene hai | lene hain | udhaar | udhar | appu | baaki undi | ivvali | ivvaali | raavali | देना है | देने हैं | लेना है | लेने हैं | उधार | అప్పు | ఇవ్వాలి | రావాలి"),
  afford: phrases("afford | can i buy | could i buy | should i buy | can i get | kharid sakta | kharid sakti | kharid sakte | khareed sakta | le sakta | le sakti | konagalana | konocha | konochaa | konavacha | खरीद सकता | खरीद सकती | ले सकता | ले सकती | కొనగలనా | కొనవచ్చా | కొనొచ్చా"),
  safe: phrases("safe to spend | can i spend | more can i spend | left to spend | kharch kar sakta | kharch kar sakti | kharch kar sakte | kharch kar sakta | kharchu cheyochu | kharchu cheyocchu | kharchu cheyavachu | kharchu pettochu | खर्च कर सकता | खर्च कर सकती | खर्च कर सकते | ఖర్చు చేయొచ్చు | ఖర్చు చేయవచ్చు | ఖర్చు పెట్టొచ్చు"),
  budget: phrases("budget | बजट | బడ్జెట్"),
  compare: phrases("than | compare | compared | comparison | versus | vs | se zyada | se jyada | se kam | kante | kanna | tulna | से ज्यादा | से ज़्यादा | से कम | तुलना | కంటే | కన్నా"),
  saving: phrases("save | saved | saving | savings | bachat | bachaya | bachaye | bacha | bache | bachi | is left | am i left | podupu | migilindi | migili | aada | बचत | बचाया | बचाए | బచత | పొదుపు | ఆదా | మిగిలింది"),
  balance: phrases("balance | in my account | in my accounts | in the bank | in my bank | in my wallet | do i have | have i got | i have left | money left | cash left | cash in hand | account mein | account me | khate mein | khate me | account lo | mere paas | mere account | mere khate | paisa bacha hai | naa daggara | na daggara | naa account | naa khata | मेरे पास | मेरे खाते | बैलेंस | నా దగ్గర | నా ఖాతాలో | బ్యాలెన్స్"),
  biggest: phrases("biggest | highest | largest | most expensive | costliest | priciest | maximum | sabse bada | sabse badi | sabse bade | sabse mehnga | sabse mehngi | sabse mahanga | athi pedda | ati pedda | annitikante pedda | pedda kharchu | सबसे बड़ा | सबसे बड़ी | सबसे महंगा | सबसे महंगी | అతి పెద్ద | అత్యధిక | పెద్ద ఖర్చు"),
  top: phrases("most of my money | the most on | most on | spend most | spent most | the most | money go | money going | top categories | top category | which category | sabse zyada | sabse jyada | sabse adhik | kahan gaya | kahan gaye | kahan jata | ekkuva | ekkadiki | सबसे ज्यादा | सबसे ज़्यादा | कहाँ गया | कहां गया | ఎక్కువ | ఎక్కడికి"),
  count: phrases("how many times | how many | how often | number of | kitni baar | kitne baar | kitni bar | enni sarlu | enni saarlu | enni sarlu | कितनी बार | ఎన్ని సార్లు | ఎన్నిసార్లు"),
  average: phrases("average | on average | avg | per day | in a day | a day | each day | every day | daily | per week | a week | each week | every week | weekly | per month | a month | each month | every month | monthly | har mahine | har hafte | nelaki | nelaku | vaaraniki | हर महीने | हर हफ्ते | నెలకు | నెలకి | వారానికి | roz | rozana | har din | har roz | rojuki | roju ki | sagatu | औसत | रोज | रोज़ | हर दिन | రోజుకు | రోజుకి | సగటు"),
  last: phrases("when did | when was | when | last time | kab | aakhri baar | akhri baar | eppudu | chivari sari | कब | आखिरी बार | आख़िरी बार | ఎప్పుడు | చివరిసారి | చివరి సారి"),
};
const INCOME = phrases("earn | earned | earning | earnings | income | came in | come in | money in | receive | received | did i get | i got | kamaya | kamayi | kamai | kamaye | sampadinchanu | sampadana | aadayam | कमाया | कमाई | आय | సంపాదించాను | సంపాదన | ఆదాయం");
const TYPES = { Salary: words("salary salaries tankhwah tankha vetan jeetam jitam सैलरी वेतन तनख्वाह జీతం"), Freelance: words("freelance freelancing फ्रीलांस"), Business: words("business vyapar vyaparam व्यापार వ్యాపారం"), Investment: words("investment investments dividend dividends निवेश") };
const GROUPS = {
  Food: words("food foods eating khana khaana khane khaane tindi thindi bhojanam खाना खाने ఆహారం ఆహారానికి ఆహారాని ఆహారా తిండి తిండికి భోజనం"), Groceries: words("groceries grocery kirana kiraana ration sarukulu किराना राशन కిరాణా సరుకులు"),
  Rent: words("rent kiraya kiraaya adde addhe किराया किराये అద్దె"), Transport: words("transport transportation travel travelling traveling commute commuting safar prayanam यात्रा सफर ప్రయాణం ప్రయాణాలకు"),
  Health: words("health healthcare medical sehat arogyam सेहत स्वास्थ्य ఆరోగ్యం"), Entertainment: words("entertainment fun manoranjan vinodam मनोरंजन వినోదం"), Education: words("education studies padhai chaduvu शिक्षा पढ़ाई చదువు చదువుకు"),
  Shopping: words("shopping शॉपिंग షాపింగ్"), Utilities: words("utilities utility"),
};
/** With one of these the question is about money for sure. */
const MONEY = phrases("how much | how many | spend | spends | spent | spending | spendings | cost | costs | cost me | costed | paid | pay | expense | expenses | total | sum | money | amount | bought | rupees | kharch | kharcha | kharche | kitna | kitne | kitni | udaya | entha | enta | kharchu | dabbu | खर्च | खर्चा | खर्चे | कितना | कितने | कितनी | पैसा | ఎంత | ఖర్చు | ఖర్చులు | డబ్బు");
const PER = { week: phrases("per week | a week | each week | every week | weekly | har hafte | vaaraniki | हर हफ्ते | వారానికి"), month: phrases("per month | a month | each month | every month | monthly | har mahine | nelaki | nelaku | हर महीने | నెలకు | నెలకి") };
/** Days that Spendly cannot pick out yet. No answer is better than a wrong one. */
const NOT_YET = words("weekend weekends weekday weekdays");
/** Words of a question that do not say what it is about. */
const DULL = new Set([...EMPTY, ...`how much many what whats what's which when where who whom why did do does am are be been being has have had having i'm im i me my mine we our you your it its the a an and or
  can could would should will tell show give gave list find see check please spend spends spent spending pay pays paid paying cost costs costing costed expense expenses expenditure money amount total sum rupees rs price bill bills
  buy bought buying get got take took taken order orders ordered ordering go goes went gone going visit visited thing things stuff item items time times ride rides more less higher lower most far expensive cheap out lot lots too back next payment payments all us ever still anything something any
  used use up coming due there than then last by per each every day days daily category categories week month year months weeks years since till until between now already usually normally come came went pls plz hw hv ur im bro bhai yaar anna sir okay so left hmm hey on in at for from to of with this that these those up so put gone made make
  kitna kitne kitni kitnaa kya kyaa kaun kaunsa kaha kahan kab kharch kharcha kharche kharchaa paisa paise paisaa rupaye mera mere meri maine mujhe mujhko hamne humne ham hum hua hui hue hai hain tha thi the raha rahe rahi pe par ko se ka ki ke mein me liye
  diya diye diyaa liya lagaya udaya udaye uda jata gaya gayi gaye kiya kiye karta karte karti order lo do bata batao batana dikhao ghar cheez chij kis kisko pura poora wala wali paas tak bhi aur zyada jyada kam sabse kharida kharidi khareeda
  entha enta ento kharchu kharchulu dabbu dabbulu naa na nenu naaku naku nadi undi unnadi unnai ayyindi ayindi ayyayi ayyaya chesanu chesaanu chesa chesina pettanu pettaanu petta pettina konnanu konna ichanu icchanu ichaanu poyindi poyayi ki ku kosam lo loo meeda mida enni sarlu
  dheniki deniki denikosam ekkada edi emiti enti cheppu chupinchu evaru evariki ela
  कितना कितने कितनी क्या कौन कौनसा कहाँ कहां खर्च खर्चा खर्चे पैसा पैसे रुपये मेरा मेरे मेरी मैंने मुझे हमने हुआ हुई हुए है हैं था थी थे रहा पर पे को से का की के में लिए दिया दिए लिया लगा लगे लगी गया गई गए किया किए बताओ दिखाओ और ज्यादा ज़्यादा कम सबसे खरीदा खरीदी
  ఎంత ఎన్ని ఖర్చు ఖర్చులు ఖర్చయింది డబ్బు డబ్బులు నా నేను నాకు ఉంది ఉన్నాయి అయింది అయ్యింది అయ్యాయి చేశాను చేసాను పెట్టాను కొన్నాను ఇచ్చాను పోయింది పోయాయి కి కు కోసం లో మీద ఏది ఏమిటి ఏంటి ఎక్కడ దేనికి చెప్పు చూపించు ఎవరు`.trim().split(/\s+/)].map(sound));
DULL.add("");

/** A text that starts like this asks something, even without a question mark. */
const LEAD = phrases("how much | how many | how often | how did | how is | what | whats | which | when | where | who | why | did i | do i | does | am i | can i | could i | should i | have i | is my | are my | show me | tell me | compare | kitna | kitne | kitni | kab | kahan | entha | enta | enni | eppudu | कितना | कितने | कितनी | कब | कहाँ | कहां | ఎంత | ఎన్ని | ఎప్పుడు");
const INSIDE = phrases("how much | how many | kitna kharch | kitna kharcha | kitni baar | kitna paisa | kitna gaya | kitna laga | kitna dena | kitna lena | kitna kamaya | kitna hua | kitna udaya | entha kharchu | entha ayyindi | entha ayindi | entha pettanu | entha dabbu | enni sarlu | कितना खर्च | कितनी बार | कितना पैसा | कितना लगा | ఎంత ఖర్చు | ఎంత అయింది | ఎంత డబ్బు | ఎన్ని సార్లు");

const SUFFIX = /(?:నికోసం|కోసం|లకు|లకి|కి|కు|లో|పై|తో|మీద)$/u; // Telugu glues "for" and "on" to the word
const pieces = (text) => String(text || "").slice(0, 300).toLowerCase().normalize("NFC").replace(/[\u200b-\u200d\ufeff]/g, "").replace(/[’']s\b/g, "").replace(/(\d)(?:st|nd|rd|th)\b/g, "$1").match(/\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?|\d[\d,]*(?:\.\d+)?|[\p{L}\p{M}]+/gu)?.map((raw) => ({ raw, s: sound(raw), number: /^\d+$/.test(raw) ? Number(raw) : null })) ?? [];

/** Where a phrase stands among the words that are not used yet, or -1. */
const spot = (list, phrase) => list.findIndex((_, i) => phrase.every((p, k) => list[i + k]?.s === p && !list[i + k].used));
const take = (list, at, count) => { for (let k = 0; k < count; k++) list[at + k].used = true; };
const has = (list, options) => options.some((p) => list.findIndex((_, i) => p.every((x, k) => list[i + k]?.s === x)) >= 0);

// In a text without an amount, one of these is enough.
const HINT = phrases("how | what | total | expense | expenses | spending | spent | average | biggest | highest | largest | most expensive | most | show | last time | number of | kitna | kitne | kitni | sabse | kaunsa | entha | enta | evaru | ekkuva | कितना | कितने | कितनी | सबसे | ఎంత | ఎవరు | పెద్ద");
/** Whether a text asks something. `entries` says that it can also be read as entries, as "chai 20?" can. */
export function asks(text, entries = false) {
  const list = pieces(text);
  if (list.length < 2) return false;
  if (LEAD.some((p) => p.every((x, k) => list[k]?.s === x)) || has(list, INSIDE) || has(list, ASKED.afford)) return true;
  return !entries && (/\?\s*$/.test(text) || (list.length > 2 && has(list, HINT)));
}

// "me" sounds like May in Telugu, so short names count only as they are written.
const MONTH = new Map([...MONTHS].filter(([w]) => sound(w).length > 3).map(([w, n]) => [sound(w), n]));
const SHORT = MONTHS;
const WEEKDAY = new Map([...WEEKDAYS].filter(([w]) => w.length > 4 || /[^a-z]/.test(w)).map(([w, n]) => [sound(w), n]));
const two = (n) => String(n).padStart(2, "0");
const whole = (month) => [`${month}-01`, `${month}-${daysInMonth(month)}`];

function named(kind, today) {
  const month = monthOf(today);
  const year = +today.slice(0, 4);
  const week = startOfWeek(today);
  return {
    today: [today, today], yesterday: [addDays(today, -1), addDays(today, -1)], before: [addDays(today, -2), addDays(today, -2)], thisWeek: [week, today], lastWeek: [addDays(week, -7), addDays(week, -1)],
    thisMonth: [`${month}-01`, today], lastMonth: whole(addMonths(month, -1)), thisYear: [`${year}-01-01`, today], lastYear: [`${year - 1}-01-01`, `${year - 1}-12-31`], all: [null, today],
  }[kind];
}

const JOIN = words("and to till until se tak aur nunchi varaku");
/** "from 1 Dec to 15 Dec", "between 5 and 10 December" */
function rangeIn(list, today) {
  const monthAt = (i) => (list[i] ? MONTH.get(list[i].s) ?? SHORT.get(list[i].raw) : undefined);
  const day = (i) => (list[i]?.number >= 1 && list[i].number <= 31 ? list[i].number : null);
  for (let i = 0; i < list.length; i++) {
    if (!day(i)) continue;
    let k = i + 1;
    const first = monthAt(k);
    if (first) k++;
    if (!JOIN.has(list[k]?.s) || !day(k + 1)) continue;
    const second = monthAt(k + 2) ?? first;
    if (!second) continue;
    const end = `${today.slice(0, 4)}-${two(second)}`;
    const last = end > monthOf(today) ? addMonths(end, -12) : end;
    let start = `${last.slice(0, 4)}-${two(first ?? second)}`;
    if (start > last) start = addMonths(start, -12);
    if (day(i) > daysInMonth(start) || day(k + 1) > daysInMonth(last)) continue;
    const found = [`${start}-${two(day(i))}`, `${last}-${two(day(k + 1))}`];
    if (found[0] > found[1]) continue;
    take(list, i, (monthAt(k + 2) ? k + 3 : k + 2) - i);
    return [found[0], found[1] > today ? today : found[1]];
  }
  return null;
}
/** One time, or two with "from … to …" between them. */
function periodsIn(list, today) {
  const range = rangeIn(list, today);
  if (range) return range;
  const joined = list.some((p) => ["from", "between"].includes(p.raw)) && list.some((p) => ["to", "and", "till", "until"].includes(p.raw));
  const one = periodIn(list, today);
  const other = one && joined && periodIn(list, today);
  return other && one[0] && other[0] ? [one[0] < other[0] ? one[0] : other[0], one[1] > other[1] ? one[1] : other[1]] : one;
}

/** Takes the words for a time out of the list and says which days are meant. */
function periodIn(list, today) {
  const cut = ([from, to]) => [from, to && to > today ? today : to];
  for (let i = 0; i < list.length; i++) { // last 3 months
    const n = list[i + 1] && (list[i + 1].number ?? SMALL.get(list[i + 1].raw));
    if (!LAST.has(list[i].s) || !n || n > 400) continue;
    const unit = Object.keys(UNIT).find((u) => UNIT[u].has(list[i + 2]?.s));
    if (!unit) continue;
    take(list, i, 3);
    return [{ day: addDays(today, 1 - n), week: addDays(today, 1 - n * 7), month: `${addMonths(monthOf(today), 1 - n)}-01`, year: `${+today.slice(0, 4) + 1 - n}-01-01` }[unit], today];
  }
  const slashed = list.findIndex((p) => !p.used && /[/-]/.test(p.raw));
  if (slashed >= 0) {
    const [d, n, y] = list[slashed].raw.split(/[/-]/).map(Number);
    if (n >= 1 && n <= 12 && d >= 1) {
      let year = y ? (y < 100 ? 2000 + y : y) : +today.slice(0, 4);
      if (!y && `${year}-${two(n)}-${two(d)}` > today) year--;
      if (d <= daysInMonth(`${year}-${two(n)}`)) { list[slashed].used = true; return [`${year}-${two(n)}-${two(d)}`, `${year}-${two(n)}-${two(d)}`]; }
    }
  }
  const isYear = (p) => p?.number >= 1990 && p.number <= 2099;
  for (let i = 0; i < list.length; i++) { // 12 December, in October, since June 2025
    if (list[i].used) continue;
    const near = list[i - 1];
    const dayBefore = near?.number;
    const n = MONTH.get(list[i].s) ?? ((/[^a-z]/.test(list[i].raw) || dayBefore || IN.has(near?.s) || SINCE.has(near?.s) || list[i + 1]?.number) ? SHORT.get(list[i].raw) : undefined);
    if (!n || (list[i].raw === "may" && !near)) continue;
    const next = list[i + 1];
    const year = isYear(next) ? next.number : isYear(near) ? near.number : null;
    let month = `${year ?? today.slice(0, 4)}-${two(n)}`;
    if (!year && month > monthOf(today)) month = addMonths(month, -12);
    const day = [Number(dayBefore), next?.number].find((d) => d >= 1 && d <= daysInMonth(month));
    list[i].used = true;
    if (year) (isYear(next) ? next : near).used = true;
    if (day) {
      (Number(dayBefore) === day ? near : next).used = true;
      let date = `${month}-${two(day)}`;
      if (!year && date > today) date = `${+date.slice(0, 4) - 1}${date.slice(4)}`;
      return [date, date];
    }
    if (near && ["since", "from"].includes(near.raw)) return [`${month}-01`, today];
    return cut(whole(month));
  }
  const at = list.findIndex((p) => !p.used && isYear(p));
  if (at >= 0) { list[at].used = true; return cut([`${list[at].number}-01-01`, `${list[at].number}-12-31`]); }
  for (const [kind, options] of PERIODS) for (const p of options) {
    const i = spot(list, p);
    if (i >= 0) { take(list, i, p.length); return named(kind, today); }
  }
  const on = list.findIndex((p) => !p.used && WEEKDAY.has(p.s));
  if (on >= 0) {
    const now = new Date(`${today}T00:00:00Z`).getUTCDay();
    const back = (now - WEEKDAY.get(list[on].s) + 7) % 7;
    list[on].used = true;
    const date = addDays(today, -(back || (LAST.has(list[on - 1]?.s) ? 7 : 0)));
    return [date, date];
  }
  return null;
}

const DUE = phrases("due | pending | unpaid | coming up | upcoming | have to pay | need to pay | should i pay | to pay | baaki | baki | left | बाकी");
const NO_DAYS = new Set(["subscriptions", "bills", "owed", "afford", "safe", "budget", "balance"]);

/**
 * Gives back { what, from, to, about, amount, per }, or null when the question is not understood. `loose` says that no
 * word of it speaks of money, so it counts only when the person has such entries.
 */
export function ask(text, today) {
  const list = pieces(text);
  if (!list.length || list.some((p) => NOT_YET.has(p.s))) return null;
  const money = has(list, MONEY);
  let what = Object.keys(ASKED).find((key) => has(list, ASKED[key]));
  // "The total of my electricity bills" was paid already.
  if (what === "bills" && money && !has(list, DUE)) what = undefined;
  if (what === "saving" && has(list, ASKED.balance)) what = "balance";
  const income = has(list, INCOME);
  if (what === "balance" && income) what = undefined;
  if (what === "compare" && income) what = "saving"; // "more than my income"
  const per = what === "average" ? Object.keys(PER).find((unit) => has(list, PER[unit])) || "day" : null;
  let used = false;
  if (what) for (const p of ASKED[what]) { const i = spot(list, p); if (i >= 0) { take(list, i, p.length); used = true; } }
  if (what === "compare") { // "than last month" is what it is compared with
    const month = phrases("last month | pichle mahine | gata nela | पिछले महीने | గత నెల")
      .map((p) => [spot(list, p), p.length]).find(([i]) => i >= 0);
    if (month) take(list, ...month);
  }
  const period = periodsIn(list, today);
  if (what === "saving" && !period && has(list, phrases("is left | am i left"))) what = "balance";
  for (const p of INCOME) { const i = spot(list, p); if (i >= 0) take(list, i, p.length); }

  const left = list.filter((p) => !p.used && !DULL.has(p.s) && p.number === null && !/^\d/.test(p.raw)).map((p) => {
    const raw = p.raw.length > 4 ? p.raw.replace(SUFFIX, "") : p.raw;
    return { raw, s: sound(raw), full: p.s };
  }).filter((p) => !DULL.has(p.s));
  const fits = (map) => left.length && Object.keys(map).find((key) => left.every((p) => map[key].has(p.s) || map[key].has(p.full)));
  let about = null;
  const type = fits(TYPES);
  const group = fits(GROUPS);
  if (what === "owed") about = left.length ? { person: left.map((p) => p.raw).join(" ") } : null;
  else if (type && !(type === "Business" && !income)) about = { income: type };
  else if (income && what === "saving") about = null;
  else if (income) about = { income: true, ...(left.length && { words: left.map((p) => p.raw).join(" ") }) };
  else if (group) about = { category: group };
  else if (left.length) {
    const near = Object.keys(GROUPS).find((key) => left.some((p) => GROUPS[key].has(p.s) || GROUPS[key].has(p.full)));
    about = { words: left.map((p) => p.raw).join(" "), ...(near && { near }) };
  }

  if (!what && !period && !about && !used && !asks(text)) return null;
  const loose = !what && !money && !income && !about?.income;
  what ||= "sum";
  if (NO_DAYS.has(what)) {
    const amount = what === "afford" ? read(text, today).reduce((most, e) => Math.max(most, e.amount), 0) || null : null;
    return { what, from: null, to: null, about: what === "owed" ? about : null, ...(amount && { amount }) };
  }
  // Without a time: everything for a shop or a person, else the month that is running.
  const [from, to] = period ?? (what === "last" || about?.words ? [null, today] : named(per === "month" ? "thisYear" : "thisMonth", today));
  return { what, from, to, about, ...(per && { per }), ...(loose && { loose }), ...(!period && { open: true }), ...(money && { asked: true }) };
}

/** True when a word of a question stands for a word in an entry: "coffees" for "Coffee", "मेडिसिन" for "medicine". */
export const alike = (a, b) => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)) && Math.abs(a.length - b.length) <= 3);

/**
 * Keeps only the words that occur in the person's own entries, so "yo", "trips" and other fillers do not matter.
 * `known(word)` says whether an entry has it. When none does, a word for a category counts instead.
 */
export function settleWords(q, known, today) {
  if (!q?.about?.words) return q;
  const found = q.about.words.split(" ").filter((w) => known(sound(w)));
  if (found.length && !(q.about.near && found.every((w) => GROUPS[q.about.near].has(sound(w))))) return { ...q, about: { ...q.about, words: found.join(" ") } };
  if (!q.about.near) return q;
  return { ...q, about: { category: q.about.near }, ...(q.open && q.what !== "last" && { from: `${monthOf(today)}-01` }) };
}
