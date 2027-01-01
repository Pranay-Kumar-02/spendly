// What a vehicle really uses. From one full tank to the next, the fuel that went in is the fuel that was used.
import { daysBetween, monthOf } from "./dates.js";
import { add, total } from "./money.js";
import { inMonth } from "./summary.js";

export const KINDS = { Car: "🚗", Motorbike: "🏍️", Scooter: "🛵", Other: "🚐" };
/** Fuel: the unit it is sold in. */
export const FUELS = { Petrol: "L", Diesel: "L", CNG: "kg", Electric: "kWh" };
export const COSTS = ["Service", "Repair", "Tyres", "Insurance", "Toll", "Parking", "Other"];
const SOON = 500; // kilometres before a service from which it is announced

export function usage(vehicle, expenses, today) {
  const rows = expenses.filter((r) => r.vehicle_id === vehicle.id && r.date);
  const fills = rows.filter((r) => r.litres > 0 && r.odometer > 0).sort((a, b) => a.odometer - b.odometer);
  const legs = [];
  let from = null, litres = 0, cost = 0;
  for (const f of fills) {
    if (from) { litres += f.litres; cost = add(cost, f.amount); }
    if (!f.full_tank) continue;
    if (from && f.odometer > from.odometer) legs.push({ date: f.date, km: f.odometer - from.odometer, litres, cost, mileage: (f.odometer - from.odometer) / litres });
    from = f; litres = 0; cost = 0;
  }
  const sum = (field) => legs.reduce((s, x) => s + x[field], 0);
  const mean = (list) => list.reduce((s, x) => s + x.km, 0) / list.reduce((s, x) => s + x.litres, 0);
  const latest = legs.at(-1) ?? null;
  // One poor tank can be traffic, but it is worth a look when it is far below all the ones before.
  const before = legs.slice(0, -1);
  const km = Math.max(0, ...rows.map((r) => r.odometer || 0), vehicle.service_at || 0);
  return {
    rows, legs, latest, km,
    mileage: legs.length ? mean(legs) : null, perKm: legs.length ? sum("cost") / sum("km") : null,
    drop: before.length >= 3 && latest.mileage < mean(before) * 0.8 ? Math.round((1 - latest.mileage / mean(before)) * 100) : null,
    month: total(inMonth(rows, monthOf(today))), year: total(rows.filter((r) => daysBetween(r.date, today) < 365 && r.date <= today)),
    service: vehicle.service_every > 0 ? Math.round(vehicle.service_at + vehicle.service_every - km) : null,
  };
}

/** Services that are close or late: { id, name, left }. */
export const services = (vehicles = [], expenses, today) => vehicles.filter((v) => v.service_every > 0).map((v) => ({ id: v.id, name: v.name, left: usage(v, expenses, today).service })).filter((x) => x.left <= SOON);
