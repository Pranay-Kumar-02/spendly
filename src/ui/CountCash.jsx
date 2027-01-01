import { useState } from "react";
import { actions } from "../data/index.js";
import { MONEY, purse } from "../lib/accounts.js";
import { today } from "../lib/dates.js";
import { add, rupees } from "../lib/money.js";
import { m, useT } from "../i18n/index.js";
import { useCategories } from "./category.js";
import { emojiOf } from "./emoji.jsx";
import { FormDialog } from "./Form.jsx";
import { toast } from "./toast.jsx";

const FIELDS = MONEY.map((value) => ({ name: String(value), label: `₹${value}`, type: "number", optional: false, check: (v) => (v && !Number.isInteger(v) ? "number" : null) }));
const [SPENT, ONLY] = [m("Add it as an expense"), m("Only correct the balance")];

/** Counts the notes and coins, and says what became of the difference. */
export function CountCash({ account, onClose }) {
  const t = useT();
  const categories = useCategories();
  const [way, setWay] = useState(SPENT);
  const [category, setCategory] = useState("Other");
  const read = (values) => purse(Object.fromEntries(MONEY.map((x) => [x, Math.floor(Number(values[x])) || 0])));
  const save = async (values) => {
    const counted = read(values);
    const gone = add(account.now, -counted);
    // As an expense of this account the difference brings the balance to what was counted.
    if (gone > 0 && way === SPENT) {
      await actions.addEntry("expenses", { amount: gone, category, description: t("Cash count"), date: today(), account_id: account.id });
      toast(t("{amount} added to expenses", { amount: rupees(gone) }));
    } else {
      await actions.save("accounts", account.id, { balance: counted, balance_at: new Date().toISOString() });
      toast(t("{amount} saved", { amount: rupees(counted) }));
    }
  };
  return (
    <FormDialog title={t("Count your cash")} submit={t("Save")} className="counts" fields={FIELDS} onClose={onClose} onSave={save} intro={<span className="soft small">{t("How many do you have of each?")}</span>}>
      {(values) => {
        const counted = read(values);
        const gone = add(account.now, -counted);
        return (
          <div>
            <div aria-live="polite"><p className="ends-of"><span>{t("Counted")}</span><strong className="num">{rupees(counted)}</strong></p>
              <p className="ends-of"><span>{t("In Spendly")}</span><span className="num">{rupees(account.now)}</span></p>
              <p className={gone > 0 ? "warn" : "good"} style={{ marginTop: 8 }}>{gone > 0 ? t("{amount} less than expected. Something was probably not written down.", { amount: rupees(gone) }) : gone < 0 ? t("{amount} more than expected.", { amount: rupees(-gone) }) : t("It is exactly right.")}</p></div>
            {gone > 0 && <><div className="choices" role="group" aria-label={t("What to do with the difference")} style={{ marginTop: 12 }}>{[SPENT, ONLY].map((x) => <button key={x} type="button" aria-pressed={way === x} onClick={() => setWay(x)}>{t(x)}</button>)}</div>
              {way === SPENT && <select className="input" style={{ marginTop: 12 }} aria-label={t("Category")} value={category} onChange={(e) => setCategory(e.target.value)}>{categories.map((c) => <option key={c} value={c}>{emojiOf(c)} {t(c)}</option>)}</select>}</>}
          </div>
        );
      }}
    </FormDialog>
  );
}
