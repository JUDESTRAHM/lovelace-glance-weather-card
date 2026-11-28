# Glance Weather Card

A compact weather card for Home Assistant: condition icon, current temperature, today's high and low, and a couple of details (rain, humidity, wind, pressure). Optional day/night colored backdrop. No dependencies, one JavaScript file, a visual editor included.

It reads today's forecast through Home Assistant's current forecast subscription (`weather/subscribe_forecast`), so it works with the weather entities of 2024.3 and later, which no longer expose a `forecast` attribute. Older integrations that still do are supported as a fallback.

![Glance Weather Card](https://raw.githubusercontent.com/JUDESTRAHM/lovelace-glance-weather-card/main/screenshot.png)

_The screenshot is rendered from a mocked `hass` object in a test page (see `test/`). This card has not been tested in a real Home Assistant install yet; please report anything that differs._

## Install

HACS: open HACS, search for "Glance Weather Card" under Frontend, download, reload the browser.

Manual: copy `glance-weather-card.js` to `config/www/`, then add a dashboard resource `/local/glance-weather-card.js` of type `JavaScript module`.

## Use

Add the card from the card picker ("Glance Weather Card") or in YAML:

```yaml
type: custom:glance-weather-card
entity: weather.home
name: At home
primary_info: extrema
secondary_info: [precipitation, humidity]
backdrop:
  day: "#3b6ea5"
  night: "#40445a"
```

| Key | Description |
| --- | --- |
| `entity` | Required. A `weather.*` entity. |
| `name` | Text under the icon. Defaults to the entity name; use `" "` to hide it. |
| `primary_info`, `secondary_info` | One key or a list of: `extrema` (today's high / low), `precipitation`, `precipitation_probability`, `humidity`, `wind_speed`, `wind_bearing`, `pressure`. Defaults `extrema` and `precipitation`. |
| `backdrop` | `true`, or an object with `day`, `night`, `text` (CSS colors) and `fade` (boolean). Night is when `sun.sun` is `below_horizon`. |
| `custom` | List of single-key objects pointing at your own sensors: `temp`, `high`, `low`, `state`, `icon-state`, `precipitation`, `precipitation_probability`, `humidity`, `wind_speed`, `wind_bearing`, `pressure`. |
| `tap_action` | `action`: `more-info` (default), `navigate` (`navigation_path`), `url` (`url_path`), `call-service` / `perform-action` (`service`, `service_data`, `target`) or `none`. |
| `forecast_type` | `daily` (default), `hourly` or `twice_daily`. Sent to Home Assistant's `weather/subscribe_forecast`; your weather integration must support that type. With `hourly`, the high / low shown is the min and max of the next 24 hours. |
| `forecast_count` | How many forecast entries to show in a row under the card (0 to 24). Default `0` (no row, same as 1.0.0). `forecast_hours` (used with `hourly`) and `forecast_days` (other types) are accepted as aliases. |
| `wind_speed_unit` | `mph`, `km/h`, `m/s` or `kn`. Converts the entity's `wind_speed` (using its `wind_speed_unit` attribute) and a `wind_speed` custom sensor. Default: show the entity's own unit. |
| `temperature_unit` | `°C` or `°F`. Converts the temperature, high / low and the forecast row. Default: the entity's unit. |

## Forecast row, wind and temperature units (1.1.0)

```yaml
type: custom:glance-weather-card
entity: weather.home
forecast_type: hourly      # daily | hourly | twice_daily
forecast_count: 6          # entries in the row under the card
secondary_info: [wind_speed, humidity]
wind_speed_unit: mph       # mph | km/h | m/s | kn
temperature_unit: "°F"     # optional
```

Hourly labels use your Home Assistant profile's language, 12/24 hour setting and time zone. Daily labels are short weekday names; `twice_daily` entries for the night are marked with a moon. Each entry shows the condition icon and the temperature.

```yaml
# Three-day outlook, units left as the entity reports them
type: custom:glance-weather-card
entity: weather.home
forecast_count: 3
```

## Example dashboard

A small sample view you can paste into the raw configuration editor (replace the placeholder entity ids with your own):

```yaml
title: Phone
path: phone
type: sections
max_columns: 1
sections:
  - type: grid
    cards:
      - type: custom:glance-weather-card
        entity: weather.home
        name: Now
        primary_info: extrema
        secondary_info: precipitation
        backdrop:
          day: "#3b6ea5"
          night: "#40445a"
      - type: grid
        columns: 2
        square: false
        cards:
          - type: tile
            entity: light.living_room
          - type: tile
            entity: climate.thermostat
          - type: tile
            entity: cover.garage_door
          - type: tile
            entity: lock.front_door
```

8 more ready-made views (living room, bedroom, kitchen, cameras, security, energy, mobile) are in the Home Dashboard Layout Pack ($9): https://dashpack.judestrahm.workers.dev/

## Coming from `custom:simple-weather-card`

That card (`kalkih/simple-weather-card`) has not had a release since 2023 and several users report it no longer renders on recent Home Assistant releases (for example its issues #80 and #82). This card is an independent rewrite that reuses the same option names, so most configs work after changing the card type:

1. Change `type: custom:simple-weather-card` to `type: custom:glance-weather-card`.
2. Remove the old `simple-weather-card-bundle.js` resource (or uninstall it in HACS) and install this one.
3. `name`, `primary_info`, `secondary_info`, `backdrop` (boolean or `day`/`night`/`text`/`fade`), `custom` and `tap_action` carry over.
4. Check the layout: this card is a similar but not pixel-identical design, and the condition icons are Home Assistant's own weather icons.

This project is not affiliated with the author of that card.

## Coming from `weather-card` or `platinum-weather-card`

Those cards are much larger (graphs, many sensors, detailed layouts) and this one is not a replacement for them. It is a compact one-row card. Only these options have an equivalent here; everything else in their configs is ignored or has no counterpart:

| Old card | Old option | Here |
| --- | --- | --- |
| `weather-card` (bramkragten) | `entity` | `entity` |
| `weather-card` | `name` | `name` |
| `weather-card` | `number_of_forecasts` | `forecast_count` |
| `weather-card` | `hourly_forecast: true` | `forecast_type: hourly` |

Not supported: forecast graphs, the sensor-driven layouts of platinum-weather-card, alerts, sun and moon details, and custom icon sets. Check the result against your dashboard before removing the old card.

## More cards by the same author

- [activity-feed-card](https://github.com/JUDESTRAHM/activity-feed-card): Activity feed card for Home Assistant: entity changes, calendar events and notifications in one timeline (maintained replacement for home-feed-card) (in HACS default)
- [lovelace-room-banner-card](https://github.com/JUDESTRAHM/lovelace-room-banner-card): Home Assistant Lovelace card: a linkable room banner with a heading and live entity glances. Dependency-free, with a visual editor (in HACS default)
- [lovelace-round-sensor-card](https://github.com/JUDESTRAHM/lovelace-round-sensor-card): Circular gauge card for Home Assistant: one sensor as a ring with color stops. Maintained replacement for circle-sensor-card (in HACS default)
- [lovelace-camera-wall-card](https://github.com/JUDESTRAHM/lovelace-camera-wall-card): Lovelace camera card: one big camera plus thumbnails, jumps to the camera with motion. Visual editor, no dependencies (in HACS default)
- [lovelace-board-monitor-card](https://github.com/JUDESTRAHM/lovelace-board-monitor-card): Status card for single-board computers reporting over MQTT: temperature, CPU, memory, disk, OS, updates (in HACS default)
- [lovelace-entity-panel-card](https://github.com/JUDESTRAHM/lovelace-entity-panel-card): Shows the controls of an entity's more-info dialog inline as a Home Assistant card (in HACS default)
- [lovelace-zha-device-table-card](https://github.com/JUDESTRAHM/lovelace-zha-device-table-card): Sortable table of ZHA (Zigbee) devices with LQI, RSSI, availability and last seen for Home Assistant dashboards (in HACS default)
- [lovelace-desk-height-card](https://github.com/JUDESTRAHM/lovelace-desk-height-card): Sit/stand desk card for Home Assistant: live height, animated desk drawing, up/down/stop and height presets. Replaces the unmaintained linak-desk-card (in HACS default)
- [lovelace-energy-wheel-card](https://github.com/JUDESTRAHM/lovelace-energy-wheel-card): Home Assistant card: solar, grid, home and battery as a wheel of animated arrows, with power, energy and money views (HACS custom repository; default listing pending)
- [lovelace-light-controls-row](https://github.com/JUDESTRAHM/lovelace-light-controls-row): Home Assistant entities-card row for lights: toggle, brightness, color temperature, color sliders, picker and buttons (HACS custom repository; default listing pending)
- [lovelace-media-shelf-card](https://github.com/JUDESTRAHM/lovelace-media-shelf-card): Home Assistant card: browse playlists or albums of a media player as a cover grid, pick the speaker, tap to play (HACS custom repository; default listing pending)
- [lovelace-light-popup-sheet-card](https://github.com/JUDESTRAHM/lovelace-light-popup-sheet-card): Home Assistant light tile that opens a full-screen sheet with a big brightness slider and action buttons. Replaces the unmaintained light-popup-card (HACS custom repository; default listing pending)

## Development

```
npm install
npm test        # jsdom tests against a mocked hass
npm run screenshot
```

MIT licensed.
