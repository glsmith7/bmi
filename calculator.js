"use strict";

const byId = id => document.getElementById(id);
const kgPerPound = 0.45359237;
const metresPerInch = 0.0254;
const form = byId("form");
const units = {
  kg: ["weight", true], lb: ["weight", false], oz: ["weight", false],
  m: ["height", true], ft: ["height", false], in: ["height", false]
};
const measurements = {weight: NaN, height: NaN};
const bands = [
  ["Underweight", "below 18.5", 0, 18.5],
  ["Healthy / normal weight", "18.5–24.9", 18.5, 25],
  ["Overweight", "25.0–29.9", 25, 30],
  ["Obesity class I", "30.0–34.9", 30, 35],
  ["Obesity class II", "35.0–39.9", 35, 40],
  ["Obesity class III", "40.0 or above", 40, Infinity]
];
const actions = {"copy-all":"all","copy-text":"text","copy-short":"short","download-word":"word"};
let report = null;

function displayNumber(number, digits) {
  return String(Number(number.toFixed(digits)));
}

function splitUnits(value, parts) {
  const rounded = Math.round(value);
  return [Math.floor(rounded / parts), rounded % parts];
}

function readPair(first, second, multiplier) {
  const a = byId(first);
  const b = byId(second);
  if (!a.validity.valid || !b.validity.valid || (!a.value && !b.value)) return NaN;
  const whole = a.value ? a.valueAsNumber : 0;
  const part = b.value ? b.valueAsNumber : 0;
  return whole >= 0 && part >= 0 ? whole * multiplier + part : NaN;
}

function syncMeasurement(id) {
  const [measurement, metric] = units[id];
  const weight = measurement === "weight";
  const scale = weight ? kgPerPound : metresPerInch;
  const parts = weight ? 16 : 12;
  const [metricId, major, minor] = weight ? ["kg","lb","oz"] : ["m","ft","in"];
  const value = metric ? byId(metricId).valueAsNumber : readPair(major, minor, parts) * scale / (weight ? 16 : 1);
  const valid = Number.isFinite(value) && value > 0;
  measurements[measurement] = valid ? value : NaN;
  if (metric) {
    const split = valid ? splitUnits(value / scale * (weight ? 16 : 1), parts) : ["",""];
    byId(major).value = split[0];
    byId(minor).value = split[1];
  } else {
    byId(metricId).value = valid ? displayNumber(value, 8) : "";
  }
}

function weightChange(bmi, kg, metres, low, high) {
  if (bmi >= low && bmi < high) return "0 kg (0 lb) · already in range";
  const target = bmi < low ? low : high - 0.1;
  const difference = target * metres ** 2 - kg;
  const sign = difference > 0 ? "+" : "−";
  const format = amount => amount < 0.05 ? "<0.1" : amount.toFixed(1);
  return sign + format(Math.abs(difference)) + " kg (" + sign +
    format(Math.abs(difference) / kgPerPound) + " lb)";
}

function render() {
  const {weight: kg, height: metres} = measurements;
  const hasWeight = Number.isFinite(kg);
  const hasHeight = Number.isFinite(metres);
  const hasMeasurement = hasWeight || hasHeight;
  const bmi = kg / metres ** 2;
  const hasBmi = Number.isFinite(bmi) && bmi > 0;
  byId("results").hidden = !hasMeasurement;
  byId("empty").hidden = hasMeasurement;
  byId("weight-result").hidden = !hasWeight;
  byId("height-result").hidden = !hasHeight;
  for (const id of ["bmi-summary","category","bmi-targets"]) byId(id).hidden = !hasBmi;
  for (const id of Object.keys(actions)) byId(id).disabled = !hasMeasurement;
  byId("copy-status").textContent = "";
  report = null;

  if (hasWeight) {
    const [lb, oz] = splitUnits(kg / kgPerPound * 16, 16);
    byId("weight-result").textContent = "Weight · " + displayNumber(kg, 4) + " kg (" + lb + " lb " + oz + " oz)";
  }
  if (hasHeight) {
    const [ft, inches] = splitUnits(metres / metresPerInch, 12);
    byId("height-result").textContent = "Height · " + displayNumber(metres, 4) + " m (" + ft + " ft " + inches + " in)";
  }
  if (!hasBmi) return hasMeasurement;

  const category = bands.find(([, , low, high]) => bmi >= low && bmi < high);
  byId("bmi").textContent = bmi.toFixed(2) + " kg/m²";
  byId("category").textContent = "Category · " + category[0];
  report = bands.map(([label, range, low, high]) =>
    label + " (" + range + ") · " + weightChange(bmi, kg, metres, low, high));
  byId("targets").replaceChildren(...report.map(text => {
    const item = document.createElement("li");
    item.textContent = text;
    return item;
  }));
  return true;
}

function exportResult(mode) {
  if (byId("results").hidden) return;
  const line = (text, size=11, bold=false, bullet=false) =>
    ({text, size, color: bold ? "#075e59" : "#16303a", after: 4, bold, bullet});
  const rows = report ? [line("Body mass index · " + byId("bmi").textContent, 16, true)] : [];
  for (const id of ["category","weight-result","height-result"]) {
    if (!byId(id).hidden) rows.push(line(byId(id).textContent));
  }
  if (report && mode !== "short") {
    rows.push(line("Weight change by BMI category", 12, true), ...report.map(text => line(text,11,false,true)));
  }
  if (mode === "word") {
    saveWordReport(rows,"bmi-results.rtf");
    byId("copy-status").textContent = "Word file downloaded.";
    return;
  }
  const plain = rows.map(({text,bullet}) => (bullet ? "• " : "") + text).join("\r\n");
  const rich = document.createElement("div");
  const list = document.createElement("ul");
  for (const row of rows) {
    const element = document.createElement(row.bullet ? "li" : "p");
    const content = document.createElement(row.bold ? "strong" : "span");
    content.textContent = row.text;
    content.style.cssText = "font: " + row.size + "pt Calibri,Arial,sans-serif; color:" +
      row.color + (row.bold ? ";font-weight:bold" : "");
    element.append(content);
    (row.bullet ? list : rich).append(element);
  }
  if (list.children.length) rich.append(list);
  let copied = false;
  function handle(event) {
    if (!event.clipboardData) return;
    event.clipboardData.setData("text/plain",plain);
    if (mode !== "text") event.clipboardData.setData("text/html",rich.outerHTML);
    event.preventDefault();
    copied = true;
  }
  document.addEventListener("copy",handle);
  try { document.execCommand("copy"); }
  catch { /* Clipboard permission can be unavailable. */ }
  finally { document.removeEventListener("copy",handle); }
  byId("copy-status").textContent = copied ? "Copied." : "Clipboard access was blocked.";
}

form.addEventListener("input", event => {
  if (!Object.hasOwn(units, event.target.id)) return;
  syncMeasurement(event.target.id);
  byId("oz-error").hidden = byId("oz").validity.valid;
  const inchesError = byId("in-error");
  if (inchesError) inchesError.hidden = byId("in").validity.valid;
  byId("error").hidden = true;
  render();
});
form.addEventListener("submit", event => {
  event.preventDefault();
  byId("error").hidden = render();
});
form.addEventListener("reset", () => {
  measurements.weight = NaN;
  measurements.height = NaN;
  byId("oz-error").hidden = true;
  const inchesError = byId("in-error");
  if (inchesError) inchesError.hidden = true;
  byId("error").hidden = true;
  render();
});
for (const [id,mode] of Object.entries(actions)) {
  byId(id).addEventListener("click", () => exportResult(mode));
}
