# elapsed-time-guesser

A calm web game for testing your sense of time, with two modes:

- **Guess when to stop:** you see a time, press Start, then End when you think it has passed.
- **Guess how long:** press Start, wait for the signal, then guess how long it was.

Play solo or with 2–6 players on one device. See [DESIGN.md](DESIGN.md) for the rules.

## Run

Open `index.html` in a browser. There is no build step.

## Test

```bash
node --test tests/*.test.js
```
