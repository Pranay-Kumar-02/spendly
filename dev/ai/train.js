// Trains the category model from dev/ai/words.txt and writes src/ai/model.json. Takes under a minute,
// needs nothing but Node, and gives the same model every time. Usage: npm run ai:train
import { readFileSync, writeFileSync } from "node:fs";
import { BUCKETS, features } from "../../src/ai/features.js";

let seed = 20261225;
const random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (list) => list[Math.floor(random() * list.length)];

let byLabel = new Map();
for (const line of readFileSync("dev/ai/words.txt", "utf8").split(/\r?\n/)) {
  if (!line || line.startsWith("#")) continue;
  const at = line.indexOf(":");
  const list = byLabel.get(line.slice(0, at)) || byLabel.set(line.slice(0, at), []).get(line.slice(0, at));
  list.push(...line.slice(at + 1).split(/[,/]/).map((x) => x.trim()).filter(Boolean));
}
export const labels = [...byLabel.keys()];
export const phrases = () => byLabel;
export const setPhrases = (next) => { byLabel = next; };

// What people say around the thing they bought. None of these may decide the category.
const AROUND = {
  latin: ["paid for *", "bought *", "spent on *", "* today", "* for home", "* bill paid", "* with friends", "* at office", "* for mom", "* for my son", "some *", "new *", "my *", "* online", "* upi", "* from shop", "* near home", "* near college", "went for *", "i bought *", "* for dad", "* for kids", "* for my wife", "* expense", "* and all", "old *", "* yesterday", "small *", "* order", "one *", "gave for *", "* for function", "* for the party", "* on the way",
    "* ka", "* ki", "* ke", "* liya", "* li", "* ke liye", "* pe kharcha", "* ka paisa diya", "* me", "* bhara", "* kharida", "* mummy ke liye", "* bhai ke liye", "* de diya", "* kiya", "naya *", "nayi *", "naye *", "* ko diye", "* ko diya", "* wale ko diye", "* bacche ke liye", "* biwi ke liye", "* papa ke liye", "* shaadi ke liye", "maine * liya", "* lene gaya", "* ghar ke liye", "bhai ki *", "behan ki *", "mummy ki *", "bete ka *", "* sab milake", "thoda *",
    "* ki", "* konna", "* konnanu", "* konnam", "* kattanu", "* kosam", "* ichanu", "* chesanu", "* techanu", "* lo", "* kharchu", "* amma kosam", "* ayindi", "* ku", "kotha *", "* ki ichanu", "akka ki *", "pelli ki *", "babu ki *", "* pandaga ki", "intiki *", "nenu * konna", "thammudu *", "chelli *", "nanna *", "amma *", "papa ki *", "* nanna kosam", "* kharchu chesanu"],
  hindi: ["* का", "* की", "* के", "* लिया", "* ली", "* लिए", "* के लिए", "* खरीदा", "* खरीदी", "* खरीदे", "* दिया", "* दिए", "* को दिए", "* को दिया", "* वाले को दिए", "* में", "नया *", "नई *", "नए *", "* पर खर्च", "* पर खर्च किए", "मैंने * लिया", "* भरा", "* बच्चे के लिए", "* मम्मी के लिए", "* शादी के लिए", "* घर के लिए", "* और सामान"],
  telugu: ["* కి", "* కు", "* కొన్నాను", "* కొన్నా", "* కట్టాను", "* కోసం", "* ఇచ్చాను", "* కి ఇచ్చాను", "* తెచ్చాను", "* లో", "కొత్త *", "* ఖర్చు", "* ఖర్చు అయింది", "నేను * కొన్నాను", "అమ్మ కోసం *", "బాబు *", "ఇంటికి *", "పెళ్లికి *"],
};
const INCOME_AROUND = { latin: ["* received", "got *", "* credited", "* today", "* aaya", "* mila", "* mile", "* vachindi", "* vachayi", "* padindi", "received *", "my *"], hindi: ["* मिला", "* मिली", "* आया", "* आई"], telugu: ["* వచ్చింది", "* వచ్చాయి", "* పడింది"] };
// People to whom money goes, or from whom it comes. The names are only examples of common first names.
const NAMES = "ramesh suresh ravi anil sunil kiran priya anjali sita gita lakshmi venkat srinu raju mahesh naresh rahul rohit amit neha pooja divya sai krishna arjun vijay ajay sanjay deepak manoj imran salman fatima john mary david kavya swathi mounika harish ganesh vamsi teja nikhil varun abhishek akash aman amar ankit ashok aditya bhavya chandu charan deepika farhan geetha gopi gaurav hari hemant irfan jyoti karthik kartik komal lokesh madhu manish meena mohan mohit naveen nandini pavan pankaj prakash pranav prasad praveen rajesh rakesh ram rani rekha riya sachin sandeep sanjana santosh satish shiva shreya siva sneha sonu srikanth sridhar subbu sudha sujatha swapna tarun uma usha vikas vinay vinod vishal yash zoya".split(" ");
const GAVE = ["*", "*", "* ko diya", "* ko diye", "* ko udhaar diya", "gave to *", "gave *", "lent *", "sent to *", "paid *", "* ki ichanu", "* ki pampanu", "* ku ichanu", "* ko bheja", "transfer to *", "* ko wapas kiya"];
const TOOK = ["* ne diya", "* ne diye", "* ne bheja", "* ne bheje", "* se mile", "got from *", "received from *", "* gave me", "* sent me", "* paid me back", "* returned", "* ichadu", "* pampadu", "* ichindi", "* nunchi vachindi", "* ne wapas kiya"];

const script = (x) => (/[\u0900-\u097f]/.test(x) ? "hindi" : /[\u0c00-\u0c7f]/.test(x) ? "telugu" : "latin");
function typo(text) {
  const letters = [...text];
  const at = 1 + Math.floor(random() * (letters.length - 2));
  if (letters.length < 5 || script(text) !== "latin" || letters[at] === " ") return text;
  const kind = random();
  if (kind < 0.4) letters.splice(at, 1);
  else if (kind < 0.7) [letters[at], letters[at - 1]] = [letters[at - 1], letters[at]];
  else letters.splice(at, 0, letters[at]);
  return letters.join("");
}

export function examples(rounds) {
  const out = [];
  for (const [label, list] of byLabel) {
    const around = label.startsWith("+") ? INCOME_AROUND : AROUND;
    for (let r = 0; r < rounds; r++) {
      for (const phrase of list) {
        let text = phrase;
        const what = random();
        if (r && what < 0.5) text = pick(around[script(phrase)]).replace("*", phrase);
        else if (r && what < 0.65 && !label.startsWith("+")) { const other = pick(list); if (script(other) === script(phrase)) text = `${phrase} ${pick(["and", "aur", "", ""])} ${other}`; }
        if (r && random() < 0.15) text = typo(text);
        out.push([text, label]);
      }
    }
  }
  for (let r = 0; r < rounds * 1.5; r++) for (const name of NAMES) {
    out.push([pick(GAVE).replace("*", name), "Other"]);
    if (random() < 0.5) out.push([pick(TOOK).replace("*", name), "+Other"]);
  }
  return out;
}

export function train(list, { epochs = 6, rate = 0.25, decay = 1e-5 } = {}) {
  const count = labels.length;
  const weights = new Float32Array(BUCKETS * count);
  const often = new Map();
  for (const [, label] of list) often.set(label, (often.get(label) || 0) + 1);
  const data = list.map(([text, label]) => ({ ...features(text), label: labels.indexOf(label), weight: Math.sqrt(list.length / count / often.get(label)) }));
  const score = new Float64Array(count);
  for (let epoch = 0; epoch < epochs; epoch++) {
    for (let i = data.length - 1; i > 0; i--) { const k = Math.floor(random() * (i + 1)); [data[i], data[k]] = [data[k], data[i]]; }
    const step = rate * (1 - epoch / epochs) * 6;
    for (const { ids, values, label, weight } of data) {
      score.fill(0);
      for (let i = 0; i < ids.length; i++) for (let c = 0; c < count; c++) score[c] += weights[ids[i] * count + c] * values[i];
      const best = Math.max(...score);
      let all = 0;
      for (let c = 0; c < count; c++) all += score[c] = Math.exp(score[c] - best);
      for (let c = 0; c < count; c++) {
        const wrong = (score[c] / all - (c === label ? 0.97 : 0.03 / (count - 1))) * weight;
        for (let i = 0; i < ids.length; i++) { const at = ids[i] * count + c; weights[at] -= step * (wrong * values[i] + decay * weights[at]); }
      }
    }
  }
  return weights;
}

/** One byte for each weight, and nothing at all for the smallest ones. */
export function pack(weights) {
  let most = 0;
  for (const w of weights) most = Math.max(most, Math.abs(w));
  const scale = most / 127;
  const bytes = new Int8Array(weights.length);
  for (let i = 0; i < weights.length; i++) bytes[i] = Math.round(weights[i] / scale);
  return { labels, scale, weights: new Uint8Array(bytes.buffer) };
}

if (process.argv[1]?.endsWith("train.js")) {
  const start = Date.now();
  const list = examples(8);
  const model = pack(train(list));
  writeFileSync("src/ai/model.json", JSON.stringify({ ...model, weights: Buffer.from(model.weights).toString("base64") }));
  console.log(`${list.length} examples, ${labels.length} categories, ${((Date.now() - start) / 1000).toFixed(0)} s`);
}
