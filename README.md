# Time Trial Echo

A 2D time-trial racing game built with HTML, CSS, and vanilla JavaScript. Race a shifting circuit, record a ghost run, then try to beat your own line.

## Play

Open `index.html` in a modern browser. Enter any racer name and password; this is a local demo screen and does not create an account. No server or package installation is needed.

## Game features

- Two circuits, including a moving gate hazard on the second course.
- Three ordered checkpoints and a finish line to complete each run.
- A recorded ghost, personal bests, unlocked level, paint choice, difficulty, and medals saved in this browser.
- Nitro boost, optional sound cues, tire marks, distance and echo-gap telemetry.
- Rookie, Pro, and Legend timer settings.
- Keyboard and touch controls, with pause-on-focus-loss support.

## Controls

- **W / Up Arrow:** accelerate
- **S / Down Arrow:** brake or reverse
- **A / Left Arrow** and **D / Right Arrow:** steer
- **Shift:** use nitro
- **Space / P:** pause or resume
- On narrow screens, use the on-screen arrow buttons.

The demo password is not stored. Game records are saved with `localStorage` on this device and browser.
