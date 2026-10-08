# Chog World Order: Product Requirements

## 1. Summary

Chog World Order is a territory game on Monad where Chog Genesis NFTs claim, raid, and hold districts on a real world map. Each district is an H3 hex. Holding turf earns points, turf fades unless defended, and $CHOG is spent to fortify. Players can play from anywhere, and a real-location check-in gives a strength bonus.

Built for Chogathon 2026 (solo, 14 days). Judging: Novelty 30%, Fun 20%, Retention 20%, Clarity 15%, Execution 15%, plus a $CHOG bonus. Entries that would work the same without the Chog NFT are disqualified.

## 2. Problem

Chog Genesis holders have social utilities (PFP maker, meme maker, messenger) but no reason to use their specific Chog every day. Location games prove people return daily to defend territory, but players never own their characters there. Nothing on Monad uses a PFP NFT as a unit on a shared world map.

## 3. Users

| User | Need |
|---|---|
| Chog holder (about 1,012 wallets, 1,969 tokens) | A daily reason to use their Chog, bragging rights, a use for $CHOG |
| $CHOG holder without an NFT (about 33.8K wallets) | A way into the game, with a reason to buy a Chog |
| Chogathon judge | Understand and play the core loop in under 2 minutes, remotely |

## 4. Research findings that shape scope

| Fact | Source | Impact |
|---|---|---|
| Chog Genesis is `0xc96d31f8626c6d03fae5dcd3d61e3fb9f4a73763`, ERC-721, supply 1969 | Read on-chain, Monad mainnet | Ownership checks use `ownerOf` |
| Metadata is on IPFS with a shuffled reveal (token 1 maps to 1462.json) | On-chain `tokenURI` | Traits must be read per token through `tokenURI` |
| Traits include `Tier` (rarity), `Form`, `Head`, `Eyes`, `Body`, `Accessory`, `Background` | Metadata via Pinata gateway | Stats come from traits |
| Contracts cannot read IPFS | EVM constraint | Stats are computed offchain once, committed as a Merkle root, proven per token on first use |
| $CHOG is `0x350035555e10d9afaf1566aaebfced5ba6c27777`, 18 decimals, 1B supply | On-chain | Fortify uses `transferFrom` |
| Monad block time measured at 0.3s, gas price 102 gwei | On-chain sample of 100 blocks | Raids can settle in about a second |
| Pyth Entropy on Monad: address unconfirmed, forum reports a 40 MON fee | Pyth docs, dev forum | Too costly per raid. Use commit-reveal on a future blockhash |
| Pokemon Go made over $1B in 2025 and has declined in app store spend five years running | mobilegamer.biz, AppMagic | The market is real and mature. Ownership is the wedge |

## 5. Core loop

1. Connect a wallet. Owned Chogs load.
2. Pick a Chog. Its tag color and stats come from traits.
3. Claim an unowned hex anywhere on the map.
4. Raid a hex held by another Chog. The outcome comes from both Chogs' stats, fortification, check-in bonus, and randomness.
5. Held hexes earn points over time and lose strength daily unless refreshed.
6. Spend $CHOG to fortify a hex.
7. Climb the season leaderboard. The season resets every 7 days.

## 6. User stories and acceptance criteria

| ID | Story | Acceptance criteria |
|---|---|---|
| US-1 | As a holder, I connect a wallet and see my Chogs | RainbowKit connects on desktop and mobile wallet apps. Owned token IDs and images load in under 3s |
| US-2 | As a holder, I claim an empty district | Tx succeeds only if the caller owns the Chog and the hex is unowned or fully decayed. Hex shows the Chog's color within 2s of confirmation |
| US-3 | As a holder, I raid a rival district | Two-step commit and resolve. Outcome is deterministic from stats and a blockhash no party controls. Splatter animation plays. Loser and winner both see the result |
| US-4 | As a holder, I get a bonus for being there | Browser geolocation inside the hex gives a signed check-in from the game server, worth +25% strength for 24h. Playing without location works fully |
| US-5 | As a holder, I fortify with $CHOG | `approve` then `fortify`. Strength rises. Spent $CHOG goes to the season prize pool |
| US-6 | As a holder, my turf fades if I ignore it | Strength decays linearly to zero over 72h unless refreshed. A zero-strength hex can be claimed by anyone |
| US-7 | As a player, I see the leaderboard | Ranks Chogs by points this season. Updates within 10s of chain events |
| US-8 | As a judge, I can play without owning a Chog | Clearly labeled practice mode on a separate practice contract with test Chogs. Never mixed with the real game |
| US-9 | As a new Chog owner, I inherit nothing unfair | When a Chog is transferred, its hexes stay with the token, so the new owner controls them |
| US-10 | As a player, I can't game raids | 10-minute cooldown per Chog, no raiding your own district, an unresolved raid commit counts as a loss |

## 7. RICE backlog

| Feature | Reach | Impact | Confidence | Effort (days) | Score | Tier |
|---|---|---|---|---|---|---|
| Claim and map render | 10 | 3 | 0.9 | 3 | 9.0 | Must |
| Raid with commit-reveal | 10 | 3 | 0.8 | 3 | 8.0 | Must |
| Decay | 10 | 2 | 0.9 | 1 | 18.0 | Must |
| Trait stats via Merkle proof | 10 | 2 | 0.8 | 1.5 | 10.7 | Must |
| Practice mode for judges | 5 | 3 | 0.9 | 1 | 13.5 | Must |
| $CHOG fortify | 8 | 2 | 0.8 | 1 | 12.8 | Must |
| Leaderboard and seasons | 8 | 2 | 0.8 | 1.5 | 8.5 | Should |
| Geo check-in bonus | 6 | 2 | 0.6 | 1.5 | 4.8 | Should |
| Raid alerts (X or Telegram) | 6 | 2 | 0.5 | 1.5 | 4.0 | Could |
| Season prize payout in $CHOG | 6 | 1 | 0.5 | 1 | 3.0 | Stretch |

## 8. KPIs

| KPI | Target during judging week |
|---|---|
| Unique Chogs that played | 50 or more |
| Day-2 return rate | 35% or more |
| Raids per active Chog per day | 3 or more |
| $CHOG spent on fortify | Any nonzero amount, reported honestly |
| Judge time to first raid | Under 2 minutes |

## 9. Out of scope

- GPS anti-cheat beyond rate limits and one check-in per hex per day
- Native mobile apps (the web app is responsive)
- Other NFT collections as factions
- Venue sponsorship sales
- Token emissions or any new token
- Raid alerts outside the app (X, Telegram)
- Automated season payouts (first payout is manual and disclosed)
- A separate landing page. The map is the landing page
- Upgradeable contracts. The game contract is immutable with a pause switch

## 10. Risks

| Risk | Mitigation |
|---|---|
| Too few holders join for real conflict | District-scale hexes, seeded starting cities, raid alerts |
| Raid randomness manipulation | Commit-reveal on a blockhash several blocks after commit. Expired commits resolve as a loss for the attacker |
| Metadata gateway outage | Stats snapshot stored in the repo and committed as a Merkle root |
| Mainnet bugs with real funds | Contracts hold no user funds beyond the $CHOG prize pool. Foundry tests and audit before deploy |
| Deployer funds (2 MON) | Gas measured before each deploy |
