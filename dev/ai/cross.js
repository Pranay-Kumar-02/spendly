// The hardest question: how good is the model on a phrase it has never seen? One phrase in five is
// left out of the training, and only those are scored. Usage: node dev/ai/cross.js [epochs] [rate] [rounds] [folds]
import { examples, labels, pack, phrases, setPhrases, train } from "./train.js";
import { makeSorter } from "../../src/ai/sort.js";

const [epochs = 6, rate = 0.25, rounds = 8, folds = 5] = process.argv.slice(2).map(Number);
const all = phrases();
const per = {};
const sure = Array.from({ length: 5 }, () => [0, 0]);
let right = 0;
let count = 0;
for (let fold = 0; fold < folds; fold++) {
  const left = [];
  setPhrases(new Map([...all].map(([label, list]) => [label, list.filter((p, i) => (i % 5 === fold ? (left.push([p, label]), false) : true))])));
  const sort = makeSorter(pack(train(examples(rounds), { epochs, rate })));
  for (const [text, label] of left) {
    const [best] = sort(text);
    const good = best.label === label;
    const bin = sure[Math.min(4, Math.floor(best.chance * 5))];
    const p = (per[label] ??= [0, 0]);
    for (const x of [bin, p]) { x[1]++; if (good) x[0]++; }
    count++;
    if (good) right++;
  }
}
const share = ([a, b]) => (b ? `${((100 * a) / b).toFixed(0)}%` : "-");
console.log(`epochs ${epochs}, rate ${rate}, rounds ${rounds}: never seen phrases right ${right}/${count} ${share([right, count])}`);
console.log(`  right when the model is 0-20, 20-40, 40-60, 60-80, 80-100% sure: ${sure.map((x) => `${share(x)} of ${x[1]}`).join(", ")}`);
if (folds === 5) console.log(`  ${labels.map((l) => `${l} ${share(per[l])}`).join(", ")}`);
