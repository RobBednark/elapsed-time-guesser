# Elapsed Time Guesser: design

## Stack and look

- Plain HTML, CSS and JavaScript. No build step, no dependencies.
- Calm and zen: soft gradients, slow breathing motion, gentle chime. Light and dark, phone friendly.

## Settings

- Range presets: Short 3–10 s, Medium 10–30 s, Long 30–90 s, plus custom min and max.
- Targets are whole seconds. Results show two decimals.

## Modes

**Mode 1, "Guess when to stop":** the target is shown. Press Start, then End when you think it has passed.

**Mode 2, "Guess how long":** the target is hidden. Press Start. When it has passed, a chime plays and the screen changes to a very noticeably different look that stays until you continue. Type your guess (decimals allowed).

No clock or progress indicator is shown during a wait.

## Results

- Difference in seconds, labelled early/late (mode 1) or under/over (mode 2).
- Percentage off = |yours − actual| ÷ actual × 100.

## Multiplayer (same device, 2–6 named players)

- A "pass to <name>" screen separates turns. Results stay hidden until everyone has gone.
- Mode 1: each player takes a turn at the same target.
- Mode 2 has two options:
  - **Shared wait:** one signal for everyone, then private guesses in turn.
  - **Separate turns:** each player gets their own wait with the same hidden time.
- Match formats:
  - **Fixed rounds:** you enter the number of rounds; lowest average % off wins.
  - **First to N:** you enter N; the closest player each round scores a point.
  - **Endless:** running leaderboard until you end the match.
- Exact ties share the point or the win.

## History and stats (solo and multiplayer rounds)

Always visible on the main page: beside the settings on wide screens, below them on narrow ones. It follows the selected mode and can be filtered by player: average % off, best round, tendency to run early or late, the last 20 rounds, and a button that clears both modes. Saved in the browser.

## Details

- Keyboard: Space or Enter for Start and End.
- Mode 2 keeps the screen awake where the browser supports it.
- Hiding the tab keeps the round: timing continues, and the changed screen is there when you return.
- The mode 2 signal is a steady change of colour and text, with no strobing.
