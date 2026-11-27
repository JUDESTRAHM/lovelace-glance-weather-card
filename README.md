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

## Development

```
npm install
npm test        # jsdom tests against a mocked hass
npm run screenshot
```

MIT licensed.
