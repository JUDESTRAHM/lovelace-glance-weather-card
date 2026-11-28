import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { mockHass, DAILY } from "./fixtures.mjs";

const dom = new JSDOM("<!doctype html><body></body>", { pretendToBeVisual: true, url: "http://localhost/" });
for (const k of ["window", "document", "HTMLElement", "customElements", "CustomEvent", "Event"]) {
  Object.defineProperty(globalThis, k, { value: dom.window[k], configurable: true, writable: true });
}
await import("../glance-weather-card.js");
const tick = () => new Promise((r) => setTimeout(r, 0));
const make = async (config, hass = mockHass()) => {
  const el = document.createElement("glance-weather-card");
  document.body.appendChild(el);
  el.setConfig(config);
  el.hass = hass;
  await tick();
  return el;
};
const text = (el, sel) => el.shadowRoot.querySelector(sel)?.textContent.replace(/ /g, " ").trim();

test("registers element, editor and customCards entry", () => {
  assert.ok(customElements.get("glance-weather-card"));
  assert.ok(customElements.get("glance-weather-card-editor"));
  assert.ok(window.customCards.some((c) => c.type === "glance-weather-card"));
});
test("rejects bad config", () => {
  const el = document.createElement("glance-weather-card");
  assert.throws(() => el.setConfig(null));
  assert.throws(() => el.setConfig({}));
  assert.throws(() => el.setConfig({ entity: "sensor.x" }));
});
test("renders name, temperature, condition and icon", async () => {
  const el = await make({ entity: "weather.home" });
  assert.equal(text(el, ".name"), "Home");
  assert.match(text(el, ".temp"), /18\.4\s*°C/);
  assert.equal(text(el, ".state"), "Partly cloudy");
  assert.equal(el.shadowRoot.querySelector("ha-icon").getAttribute("icon"), "mdi:weather-partly-cloudy");
});
test("uses hass.formatEntityState when available", async () => {
  const h = mockHass({ formatEntityState: () => "Partly cloudy" });
  const el = await make({ entity: "weather.home" }, h);
  assert.equal(text(el, ".state"), "Partly cloudy");
});
test("subscribes to daily forecast and shows high/low as extrema", async () => {
  const h = mockHass();
  const el = await make({ entity: "weather.home" }, h);
  assert.equal(h.subs.length, 1);
  assert.deepEqual(h.subs[0].msg, { type: "weather/subscribe_forecast", forecast_type: "daily", entity_id: "weather.home" });
  assert.equal(text(el, ".primary"), undefined);
  h.subs[0].cb({ type: "daily", forecast: DAILY });
  assert.equal(text(el, ".primary"), "21.2 °C / 11.4 °C");
  assert.equal(text(el, ".secondary"), "1.6 mm");
});
test("falls back to legacy forecast attribute without a connection", async () => {
  const h = mockHass({ connection: undefined });
  const el = await make({ entity: "weather.legacy" }, h);
  assert.equal(text(el, ".primary"), "12 °C / 6 °C");
  assert.match(text(el, ".secondary"), /3\.2/);
});
test("primary/secondary info accept lists; wind bearing becomes compass text", async () => {
  const el = await make({ entity: "weather.home", primary_info: ["humidity", "wind_bearing"], secondary_info: ["wind_speed", "pressure", "precipitation_probability"] });
  assert.equal(text(el, ".primary"), "62 % · SW");
  assert.equal(text(el, ".secondary"), "14 km/h · 1014 hPa");
  const el2 = await make({ entity: "weather.legacy", primary_info: "wind_bearing" });
  assert.equal(text(el2, ".primary"), "NW");
});
test("custom sensors override temperature and high", async () => {
  const el = await make({ entity: "weather.home", custom: [{ temp: "sensor.out_temp" }, { high: "sensor.out_high" }] });
  assert.match(text(el, ".temp"), /17\.2\s*°C/);
  assert.match(text(el, ".primary"), /^21 °C/);
});
test("name can be hidden or replaced", async () => {
  assert.equal(await text(await make({ entity: "weather.home", name: " " }), ".name"), undefined);
  assert.equal(text(await make({ entity: "weather.home", name: "At home" }), ".name"), "At home");
});
test("backdrop: day, night, custom colors and fade", async () => {
  let el = await make({ entity: "weather.home", backdrop: true });
  assert.match(el.shadowRoot.querySelector(".wrap").getAttribute("style"), /--gwc-bg:#45aaf2/);
  const h = mockHass(); h.states["sun.sun"].state = "below_horizon";
  el = await make({ entity: "weather.home", backdrop: { night: "#112233", fade: true } }, h);
  assert.match(el.shadowRoot.querySelector(".wrap").getAttribute("style"), /linear-gradient\(to right, #112233, transparent\)/);
  el = await make({ entity: "weather.home" });
  assert.equal(el.shadowRoot.querySelector(".wrap").getAttribute("style"), "");
});
test("backdrop colors cannot inject CSS", async () => {
  const el = await make({ entity: "weather.home", backdrop: { day: "red;background:url(x)" } });
  assert.match(el.shadowRoot.querySelector(".wrap").getAttribute("style"), /#45aaf2/);
});
test("tap: default more-info, navigate, call-service, none", async () => {
  let el = await make({ entity: "weather.home" });
  let got; el.addEventListener("hass-more-info", (e) => (got = e.detail));
  el.shadowRoot.querySelector(".wrap").click();
  assert.deepEqual(got, { entityId: "weather.home" });
  el = await make({ entity: "weather.home", tap_action: { action: "navigate", navigation_path: "/lovelace/weather" } });
  el.shadowRoot.querySelector(".wrap").click();
  assert.equal(window.location.pathname, "/lovelace/weather");
  const h = mockHass();
  el = await make({ entity: "weather.home", tap_action: { action: "call-service", service: "light.toggle", service_data: { entity_id: "light.a" } } }, h);
  el.shadowRoot.querySelector(".wrap").click();
  assert.deepEqual(h.calls[0].slice(0, 3), ["light", "toggle", { entity_id: "light.a" }]);
  el = await make({ entity: "weather.home", tap_action: { action: "none" } });
  assert.equal(el.shadowRoot.querySelector(".wrap").classList.contains("tap"), false);
});
test("HTML in names is escaped; missing entity shows a message", async () => {
  const el = await make({ entity: "weather.xss" });
  assert.equal(el.shadowRoot.querySelector("img"), null);
  const m = await make({ entity: "weather.nope" });
  assert.match(text(m, ".empty"), /weather\.nope/);
});
test("unsubscribes when removed and resubscribes when re-added", async () => {
  const h = mockHass();
  const el = await make({ entity: "weather.home" }, h);
  el.remove(); await tick();
  assert.equal(h.subs[0].unsub.called, true);
  document.body.appendChild(el); await tick();
  assert.equal(h.subs.length, 2);
});
test("changing entity re-subscribes; stale forecast is dropped", async () => {
  const h = mockHass();
  const el = await make({ entity: "weather.home" }, h);
  el.setConfig({ entity: "weather.legacy" }); await tick();
  assert.equal(h.subs.length, 2);
  assert.equal(h.subs[0].unsub.called, true);
  h.subs[0].cb({ forecast: DAILY }); // stale
  assert.equal(text(el, ".primary"), "12 °C / 6 °C");
});
test("editor emits config-changed and keeps custom backdrop colors", () => {
  const ed = document.createElement("glance-weather-card-editor");
  document.body.appendChild(ed);
  ed.setConfig({ entity: "weather.home", backdrop: { day: "red" } });
  const form = ed.querySelector("ha-form");
  assert.equal(form.schema[0].selector.entity.domain, "weather");
  let cfg; ed.addEventListener("config-changed", (e) => (cfg = e.detail.config));
  form.dispatchEvent(new CustomEvent("value-changed", { detail: { value: { entity: "weather.home", backdrop: true, name: "" } } }));
  assert.deepEqual(cfg.backdrop, { day: "red" });
  assert.equal("name" in cfg, false);
});

// ---- v1.1.0 ----
const HOURLY = [
  { datetime: "2026-11-27T14:00:00+00:00", temperature: 10, condition: "sunny" },
  { datetime: "2026-11-27T15:00:00+00:00", temperature: 14, condition: "cloudy" },
  { datetime: "2026-11-27T16:00:00+00:00", temperature: 8, condition: "rainy" },
];
const WEEK = [
  { datetime: "2026-11-27T12:00:00+00:00", temperature: 20, templow: 10, condition: "sunny" },
  { datetime: "2026-11-28T12:00:00+00:00", temperature: 18, templow: 9, condition: "rainy" },
];
const rows = (el) => [...el.shadowRoot.querySelectorAll(".fc .it")];
test("forecast_type is passed to weather/subscribe_forecast; invalid falls back to daily", async () => {
  for (const t of ["hourly", "twice_daily", "daily"]) {
    const h = mockHass();
    await make({ entity: "weather.home", forecast_type: t }, h);
    assert.equal(h.subs[0].msg.forecast_type, t);
  }
  const h = mockHass();
  await make({ entity: "weather.home", forecast_type: "weekly" }, h);
  assert.equal(h.subs[0].msg.forecast_type, "daily");
});
test("changing forecast_type re-subscribes", async () => {
  const h = mockHass();
  const el = await make({ entity: "weather.home" }, h);
  el.setConfig({ entity: "weather.home", forecast_type: "hourly" }); await tick();
  assert.equal(h.subs.length, 2);
  assert.equal(h.subs[1].msg.forecast_type, "hourly");
});
test("default: no forecast row (unchanged behavior)", async () => {
  const h = mockHass();
  const el = await make({ entity: "weather.home" }, h);
  h.subs[0].cb({ forecast: WEEK });
  assert.equal(rows(el).length, 0);
});
test("hourly rows show 24h local hour and hour options bound the count", async () => {
  const h = mockHass({ locale: { language: "en", time_format: "24", time_zone: "server" }, config: { unit_system: { temperature: "°C" }, time_zone: "UTC" } });
  const el = await make({ entity: "weather.home", forecast_type: "hourly", forecast_hours: 2 }, h);
  h.subs[0].cb({ forecast: HOURLY });
  const r = rows(el);
  assert.equal(r.length, 2);
  assert.equal(r[0].querySelector(".lbl").textContent, "14:00");
  assert.equal(r[1].querySelector(".lbl").textContent, "15:00");
  assert.equal(r[1].querySelector("ha-icon").getAttribute("icon"), "mdi:weather-cloudy");
  assert.equal(r[0].textContent.includes("10°"), true);
});
test("hourly rows respect 12h locale and time zone", async () => {
  const h = mockHass({ locale: { language: "en-US", time_format: "12", time_zone: "server" }, config: { unit_system: { temperature: "°C" }, time_zone: "America/Phoenix" } });
  const el = await make({ entity: "weather.home", forecast_type: "hourly", forecast_count: 1 }, h);
  h.subs[0].cb({ forecast: HOURLY });
  assert.match(rows(el)[0].querySelector(".lbl").textContent.replace(/\s/g, " "), /^7 AM$/); // 14:00 UTC = 07:00 MST
});
test("hourly extrema use the next hours' min and max", async () => {
  const h = mockHass();
  const el = await make({ entity: "weather.home", forecast_type: "hourly" }, h);
  h.subs[0].cb({ forecast: HOURLY });
  assert.equal(text(el, ".primary"), "14 °C / 8 °C");
});
test("daily rows show weekday; twice_daily marks night", async () => {
  const h = mockHass({ locale: { language: "en", time_format: "24" }, config: { unit_system: { temperature: "°C" }, time_zone: "UTC" } });
  let el = await make({ entity: "weather.home", forecast_count: 2 }, h);
  h.subs[0].cb({ forecast: WEEK });
  assert.deepEqual(rows(el).map((r) => r.querySelector(".lbl").textContent), ["Fri", "Sat"]);
  const h2 = mockHass({ locale: { language: "en" }, config: { unit_system: { temperature: "°C" }, time_zone: "UTC" } });
  el = await make({ entity: "weather.home", forecast_type: "twice_daily", forecast_count: 2 }, h2);
  h2.subs[0].cb({ forecast: [{ ...WEEK[0], is_daytime: true }, { ...WEEK[0], datetime: "2026-11-27T22:00:00+00:00", is_daytime: false }] });
  assert.deepEqual(rows(el).map((r) => r.querySelector(".lbl").textContent), ["Fri", "Fri ☾"]);
});
test("forecast_count is clamped and invalid values hide the row", async () => {
  const h = mockHass();
  let el = await make({ entity: "weather.home", forecast_count: "abc" }, h);
  h.subs[0].cb({ forecast: WEEK });
  assert.equal(rows(el).length, 0);
  el = await make({ entity: "weather.home", forecast_count: 99 }, h);
  h.subs[1].cb({ forecast: WEEK });
  assert.equal(rows(el).length, 2);
});
test("forecast row escapes bad data", async () => {
  const h = mockHass();
  const el = await make({ entity: "weather.home", forecast_count: 1 }, h);
  h.subs[0].cb({ forecast: [{ datetime: "<img src=x>", temperature: "<b>", condition: '"><script>' }] });
  assert.equal(el.shadowRoot.querySelector(".fc img, .fc script, .fc b"), null);
});
test("wind_speed_unit converts from the entity's unit (and leaves default alone)", async () => {
  const w = async (unit, ent = "weather.home") => text(await make({ entity: ent, primary_info: "wind_speed", wind_speed_unit: unit }), ".primary");
  assert.equal(await w(undefined), "14 km/h");
  assert.equal(await w("mph"), "8.7 mph");
  assert.equal(await w("m/s"), "3.9 m/s");
  assert.equal(await w("kn"), "7.6 kn");
  assert.equal(await w("km/h"), "14 km/h");
  assert.equal(await w("furlongs"), "14 km/h"); // unknown target: untouched
});
test("wind_speed_unit converts from mph and aliases, and custom sensors", async () => {
  const h = mockHass();
  h.states["weather.home"].attributes.wind_speed_unit = "mph"; h.states["weather.home"].attributes.wind_speed = 10;
  assert.equal(text(await make({ entity: "weather.home", primary_info: "wind_speed", wind_speed_unit: "km/h" }, h), ".primary"), "16.1 km/h");
  h.states["weather.home"].attributes.wind_speed_unit = "kn"; h.states["weather.home"].attributes.wind_speed = 10;
  assert.equal(text(await make({ entity: "weather.home", primary_info: "wind_speed", wind_speed_unit: "m/s" }, h), ".primary"), "5.1 m/s");
  h.states["sensor.gust"] = { state: "36", attributes: { unit_of_measurement: "km/h" } };
  assert.equal(text(await make({ entity: "weather.home", primary_info: "wind_speed", wind_speed_unit: "m/s", custom: [{ wind_speed: "sensor.gust" }] }, h), ".primary"), "10 m/s");
});
test("temperature_unit converts temperature, high/low and forecast row", async () => {
  const h = mockHass();
  const el = await make({ entity: "weather.home", temperature_unit: "°F", forecast_count: 1 }, h);
  h.subs[0].cb({ forecast: DAILY });
  assert.match(text(el, ".temp"), /65\.1\s*°F/);
  assert.equal(text(el, ".primary"), "70.2 °F / 52.5 °F");
  assert.equal(rows(el)[0].textContent.includes("70°"), true);
});
test("editor schema lists the new options", () => {
  const ed = document.createElement("glance-weather-card-editor");
  document.body.appendChild(ed);
  ed.setConfig({ entity: "weather.home" });
  const names = ed.querySelector("ha-form").schema.map((s) => s.name);
  for (const n of ["forecast_type", "forecast_count", "wind_speed_unit", "temperature_unit"]) assert.ok(names.includes(n), n);
});
