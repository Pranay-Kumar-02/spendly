// Words that carry a number, a day or nothing at all, in English, Hindi and Telugu, in both scripts.
const map = (text) => {
  const out = new Map();
  for (const line of text.trim().split("\n")) {
    const [value, words] = line.split(":");
    for (const word of words.trim().split(/\s+/)) out.set(word, Number(value));
  }
  return out;
};
const set = (text) => new Set(text.trim().split(/\s+/));

const ENGLISH = "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const HINDI = `ek/एक do/दो/दौ teen/tin/तीन char/chaar/चार paanch/panch/पांच/पाँच chhe/chhah/che/chah/छह/छः/छे saat/सात aath/आठ nau/नौ das/dus/दस
gyarah/gyara/ग्यारह barah/bara/baarah/बारह terah/tera/तेरह chaudah/चौदह pandrah/pandra/पंद्रह/पन्द्रह solah/sola/सोलह satrah/सत्रह atharah/athara/अठारह unnis/उन्नीस bees/bis/बीस
ikkis/इक्कीस bais/baais/बाईस teis/teyis/तेईस chaubis/चौबीस pachis/pachchis/पच्चीस chabbis/छब्बीस sattais/सत्ताईस atthais/अट्ठाईस untis/उनतीस tees/tis/तीस
ikattis/इकतीस battis/बत्तीस taintis/तैंतीस chauntis/चौंतीस paintis/पैंतीस chattis/छत्तीस saintis/सैंतीस adtis/अड़तीस untalis/उनतालीस chalis/chaalis/चालीस
iktalis/इकतालीस bayalis/बयालीस taintalis/तैंतालीस chavalis/चवालीस paintalis/पैंतालीस chhiyalis/छियालीस saintalis/सैंतालीस adtalis/अड़तालीस unchas/उनचास pachas/pachaas/पचास
ikyavan/इक्यावन bavan/बावन tirpan/तिरपन chauvan/चौवन pachpan/पचपन chhappan/छप्पन sattavan/सत्तावन atthavan/अट्ठावन unsath/उनसठ saath/साठ
iksath/इकसठ basath/बासठ tirsath/तिरसठ chausath/चौंसठ painsath/पैंसठ chhiyasath/छियासठ sadsath/सड़सठ adsath/अड़सठ unhattar/उनहत्तर sattar/सत्तर
ikhattar/इकहत्तर bahattar/बहत्तर tihattar/तिहत्तर chauhattar/चौहत्तर pachhattar/पचहत्तर chhihattar/छिहत्तर satattar/सतहत्तर athattar/अठहत्तर unasi/उनासी assi/अस्सी
ikyasi/इक्यासी bayasi/बयासी tirasi/तिरासी chaurasi/चौरासी pachasi/पचासी chhiyasi/छियासी sattasi/सत्तासी atthasi/अट्ठासी navasi/नवासी nabbe/नब्बे
ikyanve/इक्यानवे banve/बानवे tiranve/तिरानवे chauranve/चौरानवे pachanve/पचानवे chhiyanve/छियानवे sattanve/सत्तानवे atthanve/अट्ठानवे ninyanve/निन्यानवे`.trim().split(/\s+/);

export const SMALL = map(`
20: twenty iravai iravayi ఇరవై
30: thirty muppai muppayi ముప్పై ముప్ఫై
40: forty fourty nalabhai nalabai nalubhai నలభై
50: fifty yabhai yaabhai yabai yebhai యాభై
60: sixty aravai aravayi అరవై
70: seventy debbai dabbai debbhai డెబ్బై
80: eighty enabhai enabai enabhayi ఎనభై
90: ninety tombhai tombai thombai తొంభై
1: okati oka okka ఒకటి ఒక
2: rendu రెండు
3: moodu mudu మూడు
4: naalugu nalugu నాలుగు
5: aidu ayidu ఐదు అయిదు
6: aaru aru ఆరు
7: edu yedu ఏడు
8: enimidi ఎనిమిది
9: tommidi thommidi తొమ్మిది
10: padi పది
11: padakondu పదకొండు
12: pannendu పన్నెండు
15: padihenu పదిహేను`);
ENGLISH.forEach((w, i) => SMALL.set(w, i + 1));
HINDI.forEach((all, i) => all.split("/").forEach((w) => SMALL.set(w, i + 1)));

export const TIMES = map(`
100: hundred hundreds sau सौ vanda vandala vandalu వంద వందల వందలు
1000: thousand hazaar hazar hajar hajaar हज़ार हजार veyyi veyi vela velu వెయ్యి వేల వేలు
100000: lakh lakhs lac lacs laakh लाख laksha lakshalu లక్ష లక్షలు లక్షల
10000000: crore crores cr करोड़ kotlu కోట్లు`);
/** These only count after a number: "rendu vela" is 2000, "vela" alone is nothing. */
export const PLURAL = set("vela velu vandala vandalu hundreds వేల వేలు వందల వందలు లక్షలు లక్షల lakshalu kotlu కోట్లు");
/** noota yabhai is 150, dedh sau is 150, dhai hazaar is 2500, saadhe teen sau is 350. */
export const HUNDRED_AND = set("noota nuta nootaa నూట");
export const PART = map(`
1.5: dedh ded डेढ़ डेढ
2.5: dhai dhaai ढाई अढ़ाई
1.25: sava savaa सवा`);
export const AND_HALF = set("saadhe sadhe साढ़े साढे");
export const LESS_QUARTER = set("paune पौने");
/** English or other everyday words that are also numbers. They count only in front of sau, hazaar and so on. */
export const ONLY_BEFORE_TIMES = set("do दौ das bis tis che tera bara sola saath aru padi one oka tin pandra bais char");

export const SUFFIX = map(`
1000: k
100000: l lakh lakhs lac lacs
10000000: cr crore`);
export const MONEY = set("₹ rs re inr rupee rupees rupaye rupay rupaya rupya rupiya rupaiye rupya rupe rupayalu rupayala rupayilu roopayalu rupailu bucks रुपये रुपए रुपया रुपयों रु రూపాయలు రూపాయల రూపాయి రూ");
export const UNITS = set("kg kgs kilo kilos g gm gms gram grams ltr ltrs litre litres liter liters ml pc pcs piece pieces packet packets pack packs dozen darjan plate plates box boxes bottle bottles km kms day days month months year years week weeks hour hours hr hrs min mins gb mb people persons log am pm % x किलो ग्राम लीटर पैकेट दर्जन प्लेट కిలో కిలోలు లీటర్ లీటర్లు ప్యాకెట్ డజన్ ప్లేట్ din mahine rojulu nelalu");

export const AND = set("and aur or evam plus then phir fir mariyu tarvata inka also और फिर మరియు ఇంకా తర్వాత");

export const DAYS = map(`
0: today aaj aj ivala ivaala eeroju iroju eroju आज ఈరోజు ఇవాళ ఈవేళ
-1: yesterday yday yest kal ninna nenna कल నిన్న
-2: parso parson parsoon monna परसों మొన్న`);
export const WEEKDAYS = map(`
1: monday mon somvar somwar somvaar somavaram सोमवार సోమవారం
2: tuesday tue tues mangalvar mangalwar mangalvaar mangalavaram मंगलवार మంగళవారం
3: wednesday wed budhvar budhwar budhvaar budhavaram बुधवार బుధవారం
4: thursday thu thurs guruvar guruwar guruvaar brihaspativar guruvaram गुरुवार గురువారం
5: friday fri shukravar shukrawar shukravaar shukravaram sukravaram शुक्रवार శుక్రవారం
6: saturday sat shanivar shaniwar shanivaar shanivaram sanivaram शनिवार శనివారం
0: sunday sun ravivar raviwar ravivaar itvar itwar aadivaram adivaram रविवार ఆదివారం`);
export const MONTHS = map(`
1: january jan जनवरी జనవరి
2: february feb फरवरी ఫిబ్రవరి
3: march mar मार्च మార్చి
4: april apr अप्रैल ఏప్రిల్
5: may मई మే
6: june jun जून జూన్
7: july jul जुलाई జూలై
8: august aug अगस्त ఆగస్టు
9: september sep sept सितंबर సెప్టెంబర్
10: october oct अक्टूबर అక్టోబర్
11: november nov नवंबर నవంబర్
12: december dec दिसंबर డిసెంబర్`);
export const AGO = set("ago pehle pahle पहले kritam mundu క్రితం ముందు back");
export const DAY = set("day days din dino dinon दिन दिनों roju rojula rojulu రోజు రోజుల రోజులు");
export const LAST = set("last pichle pichhle gata पिछले గత");
/** Dropped next to a day: "kal raat", "on monday ko". */
export const PART_OF_DAY = set("night morning evening afternoon raat subah shaam sham dopahar rathri ratri udayam sayantram रात सुबह शाम दोपहर రాత్రి ఉదయం సాయంత్రం");

/** Words that say nothing about what the money was for. They are cut from the ends of the note. */
export const EMPTY = set(`
a an the i we my me on for to at in of from with by via and was is it its this that just some about around only bro hey ok please add
spent spend paid pay gave give bought buy took got get cost costs costed expense expenses received receive credited came amount total
upi gpay phonepe paytm cash online se ka ki ke ko me mein mai main par pe ne hai tha thi hua hui hue liya li liye lia le lena diya diye di de dia dena
gaya gayi gaye gya kiya kiye kari kara kar karke kharcha kharch kharcha kharche lag laga lage lagi dala dale dali dalwaya dalwaye dalwai bhara bhare bhari mangaya mangwaya mangai khaya khayi khaye khareeda kharida kharidi aaya aayi aaye aa mila mile mili wala wali wale
ku lo tho kosam kosamu ichanu icha iccha ichaanu ichchanu ichesa kattanu katta kattesa kattesanu kattaanu konna konnanu konnaanu konnam pettanu petta pettaanu ayyindi ayindi aindi ayyayi chesa chesanu chesaanu techa techanu tecchanu tecchukunna kottincha kottinchanu vachindi vacchindi vachayi pampadu pampaadu pampindi nenu naku naaku na
का की के को में पर से ने है था थी हुआ हुई लिया ली लिए दिया दिए दी दिये गया गई गए किया खर्च खर्चा मिला मिली मिले आया आई भरा डलवाया खरीदा खरीदी मेरा मैंने
కి కు లో తో కోసం ఇచ్చాను కట్టాను కొన్నాను కొన్న పెట్టాను అయింది అయ్యింది చేశాను తెచ్చాను వచ్చింది వచ్చాయి పంపాడు నేను నాకు`);

/** The number after these is a name, not an amount. */
export const LABELS = set("room class flat gate platform sem semester iphone galaxy pixel house door sector phase level std size no number route plot block floor");
