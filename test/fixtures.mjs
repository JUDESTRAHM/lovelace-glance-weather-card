export function mockHass(over = {}) {
  const calls = [];
  const subs = [];
  const hass = {
    calls, subs,
    config: { unit_system: { temperature: "°C" } },
    states: {
      "weather.home": { state: "partlycloudy", attributes: { friendly_name: "Home", temperature: 18.4, temperature_unit: "°C", humidity: 62, wind_speed: 14, wind_speed_unit: "km/h", wind_bearing: 225, pressure: 1014, pressure_unit: "hPa", precipitation_unit: "mm" } },
      "weather.legacy": { state: "rainy", attributes: { friendly_name: "Legacy", temperature: 9, temperature_unit: "°C", wind_bearing: "NW", forecast: [{ temperature: 12, templow: 6, precipitation: 3.2, precipitation_probability: 80 }] } },
      "weather.xss": { state: "sunny", attributes: { friendly_name: "<img src=x onerror=alert(1)>", temperature: 20 } },
      "sensor.out_temp": { state: "17.2", attributes: { unit_of_measurement: "°C" } },
      "sensor.out_high": { state: "21", attributes: { unit_of_measurement: "°C" } },
      "sun.sun": { state: "above_horizon", attributes: {} },
    },
    connection: {
      subscribeMessage(cb, msg) {
        const unsub = () => { unsub.called = true; };
        subs.push({ cb, msg, unsub });
        return Promise.resolve(unsub);
      },
    },
    callService(...a) { calls.push(a); },
    ...over,
  };
  return hass;
}
export const DAILY = [{ datetime: "2026-11-27T00:00:00", temperature: 21.2, templow: 11.4, precipitation: 1.6, precipitation_probability: 40 }];
