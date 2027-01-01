import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useData } from "../data/index.js";
import { rupees } from "../lib/money.js";
import { costs, runningTrip } from "../lib/trips.js";
import { useT } from "../i18n/index.js";
import { Meter, Section } from "./Page.jsx";

/** What a trip has cost, against its budget, and what each day still allows. */
export function TripMoney({ trip, money: x }) {
  const t = useT();
  return (
    <>
      {trip.budget > 0 ? <>
        <Meter value={x.used} label={trip.name} />
        <div className="ends-of"><span className="num">{t("{amount} spent", { amount: rupees(x.spent) })}</span><span className="num">{t("of {amount}", { amount: rupees(trip.budget) })}</span></div>
      </> : <p className="num"><strong>{t("{amount} spent", { amount: rupees(x.spent) })}</strong></p>}
      <p className="soft small">{[
        x.left < 0 && t("{amount} over the budget.", { amount: rupees(-x.left) }),
        x.left >= 0 && x.left !== null && x.state === "over" && t("{amount} of the budget was not needed.", { amount: rupees(x.left) }),
        x.left >= 0 && x.share !== null && (x.daysLeft === 1 ? x.state === "now" && t("Today is the last day. {amount} is left for it.", { amount: rupees(x.share) }) : t("{amount} a day is left for {days} days.", { amount: rupees(x.share), days: x.daysLeft })),
        x.perDay > 0 && t("{amount} a day on average.", { amount: rupees(x.perDay) }),
      ].filter(Boolean).join(" ")}</p>
    </>
  );
}
/** On Home, while a trip is running. */
export function TripNow({ day }) {
  const t = useT();
  const rows = useData((s) => s.rows);
  const trip = runningTrip(rows.trips, day);
  const money = useMemo(() => trip && costs(trip, rows.expenses, day), [trip, rows.expenses, day]);
  if (!trip) return null;
  return <Section icon="🧳" title={trip.name} side={<Link to="/trips">{t("Trips and events")}</Link>}><TripMoney trip={trip} money={money} /></Section>;
}
