/*!
 * Glance Weather Card for Home Assistant
 * MIT License. Independent implementation; no code from other cards.
 * A compact weather card: current condition and temperature, today's high/low and a few details.
 */
const CARD_VERSION = "1.0.0";
// Reserved for a future optional supporter tier. Nothing is gated today.
const PRO_ENABLED = false;

const INFO_KEYS = ["extrema", "precipitation", "precipitation_probability", "humidity", "wind_speed", "wind_bearing", "pressure"];
const DEFAULTS = { primary_info: "extrema", secondary_info: "precipitation", backdrop: false };
const ICONS = {
  "clear-night": "mdi:weather-night", cloudy: "mdi:weather-cloudy", exceptional: "mdi:alert-circle-outline", fog: "mdi:weather-fog",
  hail: "mdi:weather-hail", lightning: "mdi:weather-lightning", "lightning-rainy": "mdi:weather-lightning-rainy", partlycloudy: "mdi:weather-partly-cloudy",
  pouring: "mdi:weather-pouring", rainy: "mdi:weather-rainy", snowy: "mdi:weather-snowy", "snowy-rainy": "mdi:weather-snowy-rainy",
  sunny: "mdi:weather-sunny", windy: "mdi:weather-windy", "windy-variant": "mdi:weather-windy-variant",
};
const LABELS = { "clear-night": "Clear, night", partlycloudy: "Partly cloudy", "lightning-rainy": "Lightning, rainy", "snowy-rainy": "Snowy, rainy", "windy-variant": "Windy, cloudy" };
const COMPASS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const isNum = (v) => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
const list = (v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);
const safeColor = (v) => (typeof v === "string" && /^[#\w\s(),.%\-]+$/.test(v) ? v : "");

const CSS = `
:host{display:block}
ha-card{overflow:hidden}
.wrap{display:flex;align-items:center;gap:14px;padding:14px 16px;background:var(--gwc-bg,transparent);color:var(--gwc-text,var(--primary-text-color,#212121))}
.wrap.tap{cursor:pointer}
.wrap:focus-visible{outline:2px solid currentColor;outline-offset:-4px}
.icon{flex:none;display:flex}
.icon ha-icon{--mdc-icon-size:52px;width:52px;height:52px;color:var(--gwc-icon,var(--state-icon-color,currentColor))}
.main{flex:1;min-width:0}
.name{font-size:.85em;opacity:.7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.temp{font-size:2em;font-weight:500;line-height:1.1}
.temp .unit{font-size:.5em;vertical-align:top;margin-left:2px;opacity:.8}
.state{font-size:.95em;opacity:.85}
.info{flex:none;text-align:right;font-size:.9em;line-height:1.5;min-width:0}
.info .secondary{opacity:.7}
.empty{padding:16px;opacity:.7}
`;

export class GlanceWeatherCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._forecast = null;
    this._unsub = null;
    this._subEntity = null;
  }
  setConfig(config) {
    if (!config || typeof config !== "object") throw new Error("Invalid configuration");
    if (!config.entity || typeof config.entity !== "string" || !config.entity.startsWith("weather.")) throw new Error("`entity` must be a weather entity (weather.*)");
    this._config = { ...DEFAULTS, ...config };
    this._forecast = null;
    this._unsubscribe();
    if (this._hass) this._subscribe();
    this._render();
  }
  set hass(hass) {
    this._hass = hass;
    this._subscribe();
    this._render();
  }
  get hass() { return this._hass; }
  getCardSize() { return 2; }
  getGridOptions() { return { columns: 6, rows: 2, min_columns: 3, min_rows: 2 }; }
  static getStubConfig(hass) {
    const e = hass && Object.keys(hass.states || {}).find((k) => k.startsWith("weather."));
    return { entity: e || "weather.home" };
  }
  static getConfigElement() { return document.createElement("glance-weather-card-editor"); }
  connectedCallback() { if (this._hass && this._config) this._subscribe(); }
  disconnectedCallback() { this._unsubscribe(); }

  _unsubscribe() {
    const u = this._unsub;
    this._unsub = null;
    this._subEntity = null;
    this._subToken = (this._subToken || 0) + 1;
    if (typeof u === "function") { try { u(); } catch (_) { /* ignore */ } }
  }
  _subscribe() {
    const c = this._config, h = this._hass;
    if (!c || !h || !this.isConnected) return;
    if (this._subEntity === c.entity) return;
    this._unsubscribe();
    this._subEntity = c.entity;
    const token = this._subToken;
    const conn = h.connection;
    if (!conn || typeof conn.subscribeMessage !== "function") return; // legacy attribute fallback is used
    Promise.resolve()
      .then(() => conn.subscribeMessage((ev) => {
        if (token !== this._subToken) return;
        this._forecast = ev && Array.isArray(ev.forecast) ? ev.forecast : null;
        this._render();
      }, { type: "weather/subscribe_forecast", forecast_type: "daily", entity_id: c.entity }))
      .then((unsub) => {
        if (token !== this._subToken) { try { unsub(); } catch (_) { /* ignore */ } return; }
        this._unsub = unsub;
      })
      .catch(() => { if (token === this._subToken) this._subEntity = null; });
  }

  _today() {
    const st = this._hass && this._hass.states[this._config.entity];
    const f = this._forecast || (st && Array.isArray(st.attributes.forecast) ? st.attributes.forecast : null);
    return f && f.length ? f[0] : null;
  }
  _num(entityId) {
    const s = this._hass.states[entityId];
    return s && isNum(s.state) ? { value: Number(s.state), unit: s.attributes.unit_of_measurement || "" } : null;
  }
  // Values for every info key; null when unavailable.
  _values() {
    const h = this._hass, c = this._config;
    const st = h.states[c.entity];
    const a = st.attributes || {};
    const day = this._today() || {};
    const cust = Object.assign({}, ...list(c.custom).filter((o) => o && typeof o === "object"));
    const fromCustom = (k) => (typeof cust[k] === "string" ? this._num(cust[k]) : null);
    const tempUnit = a.temperature_unit || (h.config && h.config.unit_system && h.config.unit_system.temperature) || "";
    const v = {};
    const cTemp = typeof cust.temp === "string" ? h.states[cust.temp] : null;
    v.temp = cTemp && isNum(cTemp.state) ? { value: Number(cTemp.state), unit: cTemp.attributes.unit_of_measurement || tempUnit } : isNum(a.temperature) ? { value: Number(a.temperature), unit: tempUnit } : null;
    const hi = fromCustom("high"), lo = fromCustom("low");
    v.high = hi ? { ...hi, unit: hi.unit || tempUnit } : isNum(day.temperature) ? { value: Number(day.temperature), unit: tempUnit } : null;
    const lowRaw = day.templow ?? day.temperature_low;
    v.low = lo ? { ...lo, unit: lo.unit || tempUnit } : isNum(lowRaw) ? { value: Number(lowRaw), unit: tempUnit } : null;
    v.precipitation = fromCustom("precipitation") || (isNum(day.precipitation) ? { value: Number(day.precipitation), unit: a.precipitation_unit || "" } : null);
    v.precipitation_probability = fromCustom("precipitation_probability") || (isNum(day.precipitation_probability) ? { value: Number(day.precipitation_probability), unit: "%" } : null);
    v.humidity = fromCustom("humidity") || (isNum(a.humidity) ? { value: Number(a.humidity), unit: "%" } : null);
    v.wind_speed = fromCustom("wind_speed") || (isNum(a.wind_speed) ? { value: Number(a.wind_speed), unit: a.wind_speed_unit || "" } : null);
    v.pressure = fromCustom("pressure") || (isNum(a.pressure) ? { value: Number(a.pressure), unit: a.pressure_unit || "" } : null);
    const bearing = typeof cust.wind_bearing === "string" ? h.states[cust.wind_bearing] : null;
    const b = bearing ? bearing.state : a.wind_bearing;
    v.wind_bearing = isNum(b) ? { text: COMPASS[Math.round((((Number(b) % 360) + 360) % 360) / 22.5) % 16] } : typeof b === "string" && b && b !== "unknown" && b !== "unavailable" ? { text: b } : null;
    const cs = typeof cust.state === "string" ? h.states[cust.state] : null;
    v.state = cs ? cs.state : st.state;
    const ci = typeof cust["icon-state"] === "string" ? h.states[cust["icon-state"]] : null;
    v.iconState = ci ? ci.state : v.state;
    return v;
  }
  _stateLabel(state) {
    const h = this._hass;
    const st = h.states[this._config.entity];
    if (typeof h.formatEntityState === "function" && state === st.state) { try { return h.formatEntityState(st); } catch (_) { /* fall through */ } }
    if (typeof h.localize === "function") {
      const t = h.localize(`component.weather.entity_component._.state.${state}`);
      if (t) return t;
    }
    if (LABELS[state]) return LABELS[state];
    return String(state).replace(/[-_]/g, " ").replace(/^./, (m) => m.toUpperCase());
  }
  _fmt(v) {
    if (!v) return "";
    if (v.text !== undefined) return esc(v.text);
    const n = Math.round(v.value * 10) / 10;
    return `${esc(n)}${v.unit ? `&nbsp;${esc(v.unit)}` : ""}`;
  }
  _infoText(key, v) {
    if (key === "extrema") {
      if (!v.high && !v.low) return "";
      return [v.high ? this._fmt(v.high) : "", v.low ? this._fmt(v.low) : ""].filter(Boolean).join(" / ");
    }
    return this._fmt(v[key]);
  }
  _isNight() {
    const sun = this._hass.states["sun.sun"];
    return !!sun && sun.state === "below_horizon";
  }
  _backdropStyle() {
    const b = this._config.backdrop;
    if (!b) return "";
    const o = typeof b === "object" ? b : {};
    const day = safeColor(o.day) || "#45aaf2";
    const night = safeColor(o.night) || "#a55eea";
    const text = safeColor(o.text) || "var(--text-dark-color,#fff)";
    const base = this._isNight() ? night : day;
    const bg = o.fade ? `linear-gradient(to right, ${base}, transparent)` : base;
    return `--gwc-bg:${bg};--gwc-text:${text};--gwc-icon:${text};`;
  }
  _render() {
    const c = this._config, h = this._hass;
    if (!c || !this.shadowRoot) return;
    if (!h) { this.shadowRoot.innerHTML = ""; return; }
    const st = h.states[c.entity];
    if (!st) { this.shadowRoot.innerHTML = `<style>${CSS}</style><ha-card><div class="empty">Entity not found: ${esc(c.entity)}</div></ha-card>`; return; }
    const v = this._values();
    const stateText = v.state === "unavailable" || v.state === "unknown" ? v.state : this._stateLabel(v.state);
    const name = c.name === undefined ? (st.attributes.friendly_name || "") : c.name;
    const icon = ICONS[v.iconState] || "mdi:weather-cloudy";
    const row = (keys) => list(keys).filter((k) => INFO_KEYS.includes(k)).map((k) => this._infoText(k, v)).filter(Boolean).join(" · ");
    const p = row(c.primary_info), s = row(c.secondary_info);
    const tap = !c.tap_action || c.tap_action.action !== "none";
    this.shadowRoot.innerHTML = `<style>${CSS}</style><ha-card><div class="wrap${tap ? " tap" : ""}" style="${this._backdropStyle()}"${tap ? ' tabindex="0" role="button"' : ""}>
<div class="icon"><ha-icon icon="${esc(icon)}"></ha-icon></div>
<div class="main">${String(name).trim() ? `<div class="name">${esc(name)}</div>` : ""}<div class="temp">${v.temp ? `${esc(Math.round(v.temp.value * 10) / 10)}<span class="unit">${esc(v.temp.unit)}</span>` : "&ndash;"}</div><div class="state">${esc(stateText)}</div></div>
<div class="info">${p ? `<div class="primary">${p}</div>` : ""}${s ? `<div class="secondary">${s}</div>` : ""}</div>
</div></ha-card>`;
    const wrap = this.shadowRoot.querySelector(".wrap");
    if (tap) {
      wrap.addEventListener("click", () => this._action());
      wrap.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); this._action(); } });
    }
  }
  _action() {
    const c = this._config, h = this._hass;
    const a = c.tap_action || { action: "more-info" };
    switch (a.action || "more-info") {
      case "none": return;
      case "navigate":
        if (!a.navigation_path) return;
        window.history.pushState(null, "", a.navigation_path);
        window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
        return;
      case "url":
        if (a.url_path && /^https?:\/\//i.test(a.url_path)) window.open(a.url_path, "_blank", "noopener");
        return;
      case "call-service":
      case "perform-action": {
        const sv = a.service || a.perform_action;
        if (!sv || !sv.includes(".") || !h) return;
        const [d, s] = sv.split(".");
        const data = a.service_data || a.data || {};
        h.callService(d, s, data, a.target);
        return;
      }
      default:
        this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: a.entity || c.entity }, bubbles: true, composed: true }));
    }
  }
}

const INFO_OPTIONS = INFO_KEYS.map((k) => ({ value: k, label: k.replace(/_/g, " ") }));
const EDITOR_SCHEMA = [
  { name: "entity", required: true, selector: { entity: { domain: "weather" } } },
  { name: "name", selector: { text: {} } },
  { name: "primary_info", selector: { select: { multiple: true, mode: "list", options: INFO_OPTIONS } } },
  { name: "secondary_info", selector: { select: { multiple: true, mode: "list", options: INFO_OPTIONS } } },
  { name: "backdrop", selector: { boolean: {} } },
];

export class GlanceWeatherCardEditor extends HTMLElement {
  setConfig(config) { this._config = config; this._render(); }
  set hass(h) { this._hass = h; if (this._form) this._form.hass = h; }
  _render() {
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.computeLabel = (s) => s.name.replace(/_/g, " ");
      this._form.addEventListener("value-changed", (ev) => {
        ev.stopPropagation();
        const prev = this._config || {};
        const val = ev.detail.value || {};
        const config = { ...prev, ...val };
        if (typeof prev.backdrop === "object" && prev.backdrop && val.backdrop) config.backdrop = prev.backdrop; // keep custom colors
        if (config.name === "") delete config.name;
        if (config.backdrop === false) delete config.backdrop;
        this._config = config;
        this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
      });
      this.appendChild(this._form);
    }
    this._form.hass = this._hass;
    this._form.schema = EDITOR_SCHEMA;
    const cfg = { ...DEFAULTS, ...this._config };
    cfg.primary_info = list(cfg.primary_info);
    cfg.secondary_info = list(cfg.secondary_info);
    cfg.backdrop = !!cfg.backdrop;
    this._form.data = cfg;
  }
}

if (typeof customElements !== "undefined") {
  if (!customElements.get("glance-weather-card")) customElements.define("glance-weather-card", GlanceWeatherCard);
  if (!customElements.get("glance-weather-card-editor")) customElements.define("glance-weather-card-editor", GlanceWeatherCardEditor);
  window.customCards = window.customCards || [];
  if (!window.customCards.some((c) => c.type === "glance-weather-card")) {
    window.customCards.push({ type: "glance-weather-card", name: "Glance Weather Card", description: "A compact weather card: condition, temperature, high/low and a few details.", preview: false });
  }
  console.info(`%c GLANCE-WEATHER-CARD %c v${CARD_VERSION} `, "color:white;background:#45aaf2;font-weight:700", "color:#45aaf2;background:white");
}
