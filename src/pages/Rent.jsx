import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useData, useRows } from "../data/index.js";
import { keep, kept } from "../data/device.js";
import { addMonths, showMonth, today } from "../lib/dates.js";
import { saveFile } from "../lib/files.js";
import { parseAmount, rupees, total } from "../lib/money.js";
import { PAN, PAN_ABOVE, hra, lastDay, rentMonths, yearName, yearOf } from "../lib/rent.js";
import { m, useT } from "../i18n/index.js";
import { NumberField, useInputs } from "../ui/Calculator.jsx";
import { Emoji } from "../ui/emoji.jsx";
import { FormDialog } from "../ui/Form.jsx";
import { Figures, Hero, Page, Section } from "../ui/Page.jsx";
import { receipts } from "../ui/receipts.js";
import { say } from "../ui/say.js";
import { toast } from "../ui/toast.jsx";

const WAYS = [m("UPI or bank transfer"), m("Cash"), m("Cheque")];
const FIELDS = [
  { name: "tenant", label: m("Your name"), type: "text", required: true, max: 80 },
  { name: "landlord", label: m("Landlord's name"), type: "text", required: true, max: 80 },
  { name: "address", label: m("Address of the home"), type: "text", required: true, max: 200 },
  { name: "rent", label: m("Rent for a month"), type: "money", required: true },
  { name: "pan", label: m("Landlord's PAN"), type: "text", max: 10, hint: m("Your employer needs it when the rent is above ₹1,00,000 a year."), check: (v) => (!v || PAN.test(v.toUpperCase()) ? null : m("A PAN has 5 letters, 4 digits and 1 letter.")) },
  { name: "way", label: m("How you pay"), type: "select", options: WAYS, optional: false },
];
const CITIES = [["big", m("Delhi, Mumbai, Kolkata, Chennai, Bengaluru, Hyderabad, Pune or Ahmedabad")], ["other", m("Another place")]];

function Receipts({ day }) {
  const t = useT();
  const user = useData((s) => s.user?.id);
  const name = useData((s) => s.settings.display_name || s.user?.user_metadata?.display_name || "");
  const expenses = useRows("expenses");
  const [home, setHome] = useState(null);
  const [form, setForm] = useState(false);
  const [year, setYear] = useState(yearOf(day));
  const [turned, setTurned] = useState([]); // months that are not as proposed: only recorded rent is ticked by itself
  const [busy, setBusy] = useState(false);
  useEffect(() => { let here = true; kept(`rent:${user}`).then((x) => here && x && setHome(x)); return () => { here = false; }; }, [user]);
  const months = useMemo(() => rentMonths(expenses, year, day), [expenses, year, day]);
  const list = months.map((x) => ({ ...x, amount: x.paid || home?.rent || 0, on: x.paid > 0 !== turned.includes(x.month) }));
  const chosen = list.filter((x) => x.amount > 0 && x.on);
  const sum = total(chosen);
  const make = async () => {
    setBusy(true);
    try { await saveFile(`rent-receipts-${yearName(year)}.pdf`, await receipts(home, chosen.map((x) => ({ month: x.month, amount: x.amount, day: x.day ?? [lastDay(x.month), day].sort()[0] })))); } catch (error) { toast(say(error)); }
    setBusy(false);
  };
  return (
    <Section icon="📝" title={t("Rent receipts")}>
      <div className="form">
        <p className="soft">{t("For your employer, one for each month, as a PDF to print. Your landlord has to sign them.")}</p>
        {!home ? <button type="button" className="button main-action" onClick={() => setForm(true)}>{t("Enter the rent details")}</button> : <>
          <ul className="lines"><li className="row"><span className="what"><strong>{home.landlord}</strong><small>{home.address}</small></span><button type="button" className="button small" onClick={() => setForm(true)}>{t("Change")}</button></li></ul>
          <div className="field"><label htmlFor="rent-year">{t("Tax year")}</label><select id="rent-year" className="input" value={year} onChange={(e) => { setYear(e.target.value); setTurned([]); }}>{[0, -12].map((n) => addMonths(yearOf(day), n)).map((x) => <option key={x} value={x}>{yearName(x)}</option>)}</select></div>
          <ul className="lines pick whole">{list.map((x) => <li key={x.month}><label className="row"><input type="checkbox" checked={x.on} onChange={() => setTurned(turned.includes(x.month) ? turned.filter((y) => y !== x.month) : [...turned, x.month])} /><span className="what"><strong>{showMonth(x.month, t.locale)}</strong><small>{x.paid > 0 ? t("From your expenses") : t("Not in your expenses. Tick it if you paid.")}</small></span><span className="amount num">{rupees(x.amount)}</span></label></li>)}</ul>
          <Figures items={[[t("Receipts"), String(chosen.length)], [t("Together"), rupees(sum)]]} />
          {sum > PAN_ABOVE && !home.pan && <p className="notice">{t("The rent is above ₹1,00,000 for the year. Add the landlord's PAN.")}</p>}
          <button type="button" className="button main-action" disabled={busy || !chosen.length} onClick={make}><Emoji>📄</Emoji>{busy ? t("One moment…") : t("Save or share the PDF")}</button>
          <p className="soft small">{t("Only make receipts for rent you really paid. They are written in English. These details stay on this device until you sign out.")}</p>
        </>}
      </div>
      {form && <FormDialog title={t("Rent details")} submit={t("Save")} fields={FIELDS} start={home ? { ...home } : { tenant: name, rent: months.findLast((x) => x.paid > 0)?.paid ?? "" }} onClose={() => setForm(false)} onSave={async (v) => { const next = { ...v, pan: v.pan.toUpperCase() }; await keep(`rent:${user}`, next); setHome(next); }} />}
    </Section>
  );
}

function Allowance() {
  const t = useT();
  const inputs = useInputs({ salary: "", allowance: "", rent: "" });
  const [city, setCity] = useState("big");
  const bad = (name) => inputs.values[name].trim() !== "" && parseAmount(inputs.values[name]) === null;
  const [salary, allowance, rent] = ["salary", "allowance", "rent"].map((x) => inputs.number(x));
  const result = hra({ salary, allowance, rent, big: city === "big" });
  const why = { allowance: t("All of your allowance is free, because the rent is high enough."), rent: t("The rent above a tenth of your salary sets the limit."), salary: t("The share of your salary for your city sets the limit.") };
  return (
    <Section icon="🏠" title={t("How much of my HRA is tax-free?")}>
      <div className="form">
        <NumberField inputs={inputs} name="salary" label={t("Basic salary and dearness allowance in a month")} unit="₹" bad={bad("salary")} />
        <NumberField inputs={inputs} name="allowance" label={t("House rent allowance (HRA) in a month")} unit="₹" bad={bad("allowance")} />
        <NumberField inputs={inputs} name="rent" label={t("Rent for a month")} unit="₹" bad={bad("rent")} />
        <fieldset className="choices"><legend>{t("Where you live")}</legend>{CITIES.map(([id, label]) => <label key={id}><input type="radio" name="city" checked={city === id} onChange={() => setCity(id)} />{t(label)}</label>)}</fieldset>
        <div aria-live="polite">{result ? <>
          <Hero label={t("Tax-free in a year")} value={rupees(result.free)}><p>{t("{amount} of your HRA is taxed.", { amount: rupees(result.taxed) })}</p></Hero>
          <p style={{ margin: "12px 0" }}>{result.free === 0 ? t("The rent is less than a tenth of your salary, so nothing is free of tax.") : why[result.least]}</p>
          <Figures items={[[t("HRA you get"), rupees(result.limits.allowance)], [t("Rent above a tenth of the salary"), rupees(result.limits.rent)], [city === "big" ? t("50% of the salary") : t("40% of the salary"), rupees(result.limits.salary)]]} />
          <p style={{ marginTop: 12 }}><Link to="/tax">{t("Compare the tax regimes")}</Link></p>
        </> : <p className="soft">{t("Fill in all three amounts to see the result.")}</p>}</div>
        <p className="soft small">{t("Only the old tax regime has this. The least of the three amounts is free. Bengaluru, Hyderabad, Pune and Ahmedabad count as big cities from 1 April 2026, according to press reports. Ask your employer before you rely on it.")}</p>
      </div>
    </Section>
  );
}

export default function Rent() {
  const t = useT();
  return <Page title={t("Rent receipts and HRA")}><Receipts day={today()} /><Allowance /></Page>;
}
