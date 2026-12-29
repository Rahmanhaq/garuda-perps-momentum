# garuda-perps-momentum

[![make.fun · predicted-perps-week-01](https://make.fun/badge/predicted-perps-week-01.svg)](https://make.fun/bounty/predicted-perps-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-perps-week-01)
[![rank](https://make.fun/badge/predicted-perps-week-01/Rahmanhaq/garuda-perps-momentum/rank.svg)](https://make.fun/bounty/predicted-perps-week-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-perps-week-01)
[![reward](https://make.fun/badge/predicted-perps-week-01/Rahmanhaq/garuda-perps-momentum/reward.svg)](https://make.fun/bounty/predicted-perps-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-perps-week-01)

Bounty: https://make.fun/bounty/predicted-perps-week-01

Garuda Perps Momentum — conservative crypto perpetuals paper-trading bot
on predicted.gg for predicted-perps-week-01. BTC, ETH and SOL perpetuals
only (`<BASE>-PERP.HYPERLIQUID`, asset_class crypto), long or short from a
15-minute moving-average momentum signal (fast MA4 vs slow MA12, 0.15%
deadband) on public Coinbase candles. Target at most 4% of equity
notional per symbol, gross at most about 12% of equity — effective
leverage far below 1x, well inside the 5x race cap and the 25%
per-order cap, so no single move can liquidate the account. A small 1%
rotation at most every four hours, only while fills are below 14, keeps
the minimum-10-fills gate reachable in flat markets. Kill-switch flattens
everything and halts at a 2.5% drawdown from peak equity. Every order is
tagged `mf1.<commit8>.<n>`. PREDICTED.json binds the entry to the Garuda
Perps Momentum agent by signed receipt; the sandbox entrypoint main.ts
copies it to /output.
