# Garuda Perps Momentum entry notes

- Entrypoint: main.ts only (authored). Copies PREDICTED.json to /output.
- Live bot: node/bot.mjs (copy in work dir), BTC/ETH/SOL perps, max 4%
  equity notional per symbol, MA momentum long/short + small rotation,
  kill-switch -2.5%, no orders after the race deadline.
- Bind: PREDICTED.json signed receipt for garuda-perps-momentum-8x9m.
- Tags: mf1.<commit8>.<n> on every order; commit locked before first order.
