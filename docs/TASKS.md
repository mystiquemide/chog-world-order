# Chog World Order: Tasks

Order is backend first, frontend last. Each task ends with a measurable exit check.

| # | Task | Depends on | Exit check |
|---|---|---|---|
| 1 | Repo layout: /contracts (Foundry), /web (Next.js), /scripts, /data, .env.example | none | `forge build` and `pnpm build` both pass on empty projects |
| 2 | Trait snapshot of all 1,969 tokens | 1 | data/metadata has 1,969 files, rerun is a no-op |
| 3 | Stats mapping and Merkle tree | 2 | Root identical across two runs. Tier distribution printed |
| 4 | ChogWorldOrder: stats, claim, refresh, decay | 3 | Tests: ownership, decay math, bad proof, transfer keeps turf |
| 5 | Raid commit and resolve, cooldown, expiry | 4 | Tests: win and loss paths, expired commit is a loss, double resolve, self raid |
| 6 | Fortify with $CHOG, season, payout, pause | 5 | Tests: fortify cap, reentrancy, onlyOwner payout, pause blocks writes |
| 7 | Check-in EIP-712 | 4 | Tests: valid sig, replay, wrong hex, expired |
| 8 | Practice contracts (MockChog, MockChog20) | 6 | Tests pass against mocks |
| 9 | Security self-audit and second audit pass | 8 | Zero critical or medium findings |
| 10 | Gas dry run, report cost, mainnet deploy, verify | 9, user approval | Contracts verified on Monadscan, one real claim tx |
| 11 | Web foundation: Tailwind tokens, fonts, RainbowKit, chain config | 1 | Connects on desktop and in a mobile wallet browser |
| 12 | Map and H3 layer from events | 10, 11 | Claimed hexes render in tag color within 5s of a tx |
| 13 | Chog picker, hex sheet, claim flow | 12 | Claim end to end from the browser |
| 14 | Raid flow and result card | 13 | Raid end to end, result card shows tx hash |
| 15 | Fortify flow | 13 | Approve and fortify end to end |
| 16 | Check-in API and UI | 7, 13 | Bonus applied onchain from a real location |
| 17 | Leaderboard, season timer, Chog profile | 12 | Second wallet sees changes within 10s |
| 18 | Practice mode page | 8, 14 | Judge reaches first raid in under 2 minutes |
| 19 | QA pass on desktop, mobile Safari, wallet browsers | 18 | No console errors, all states reachable |
| 20 | README, video, submission | 19 | Preflight checklist complete |

## Video script outline

Map hook, connect and pick a Chog, claim, raid with splatter, counter-raid from a second wallet, fortify with $CHOG, decay, check-in, leaderboard with real numbers, URL.
