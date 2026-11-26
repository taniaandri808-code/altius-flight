# ALTIUS: Flight Operations

An original browser flight game: chase view over procedural terrain, live HUD instruments (altitude, speed, heading, throttle, fuel, damage), three missions (ring run, runway landing, free flight), fuel and damage decisions, procedural WebAudio sound. Built for the make.fun bounty.

Play offline: serve `game/` statically and open `game/index.html` in desktop Chrome (keyboard + mouse).

[![Make the best flight game](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![ALTIUS rank](https://make.fun/badge/best-flight-game-20261126-0057/taniaandri808-code/altius-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![ALTIUS reward](https://make.fun/badge/best-flight-game-20261126-0057/taniaandri808-code/altius-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

## Structure
- `game/src/main.js` — loop, screens, input wiring
- `game/src/state.js` — flight state, score, fuel, damage
- `game/src/plane.js` — flight model: lift, stall, gravity, wind, damage
- `game/src/terrain.js` — procedural heightfield, river, runway
- `game/src/sky.js` — sky gradient, haze, sun, clouds
- `game/src/missions.js` — ring run, runway landing, free flight
- `game/src/hud.js` — lit instruments
- `game/src/audio.js` — WebAudio engine, wind, chimes
- `game/src/render.js` — chase camera, terrain, rings, effects

## License
MIT — see [LICENSE](LICENSE).
