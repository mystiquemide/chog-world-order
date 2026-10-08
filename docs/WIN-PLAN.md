# Chog World Order: Win Plan

Inputs used: Chogathon site (rules, rubric, submission fields), docs/PRD.md, brand direction, on-chain checks of Chog Genesis and $CHOG. Nothing is built yet, so every score below is a projection of the plan, not of a product.

Missing inputs, listed explicitly:
- Calendar deadline. The site shows a 14-day countdown with no date. Day numbers below are relative to Day 1 = build start.
- Judge identities. Not published.
- Whether the repo is public. Unknown.
- WalletConnect project ID. Pending from the user.

---

## 1. Executive Verdict

The concept is strong for this rubric. It hits Novelty (30%) and Retention (20%) directly, and it passes the NFT-essential gate cleanly because a Chog is the unit on the map.

It loses if any of these happen:
1. The map is empty during judging week. A territory game with no rivals plays as a coloring book, and Fun and Retention both collapse. This is the number one risk, ahead of any technical issue.
2. Judges can't play without buying a 4,500 MON NFT. Practice mode must work in under 2 minutes and must not be confused with the real game.
3. A raid feels like a wallet popup followed by a spinner. The fun has to come from the splatter moment, not from a confirmation screen.
4. Scope creep. Alerts, prize payouts, and geo anti-cheat must not eat days before the core loop is fun.

Fastest path from good to winner: seed the map with real holders before judging starts, and make the raid moment feel like a game.

## 2. Estimated Judge Score

| Criterion | Weight | Projected (1 to 5) | Weighted |
|---|---|---|---|
| Novelty | 30% | 4.5 | 1.35 |
| Fun | 20% | 3.5 | 0.70 |
| Retention | 20% | 3.5 | 0.70 |
| Clarity | 15% | 4.0 | 0.60 |
| Execution | 15% | 3.5 | 0.53 |
| Total | | | 3.88 of 5 |
| $CHOG bonus | | Yes, fortify sink | + bonus |

Fun and Retention are held at 3.5 because both depend on other players existing. With 30+ active Chogs during judging, both move to 4.5 and the total passes 4.3.

## 3. Scoring Surface Map

| Judging Surface | Evidence Currently Present | Missing Evidence | Risk | Fix | Score /10 |
|---|---|---|---|---|---|
| NFT-essential gate | PRD: Chog is the map unit, hexes travel with the token | Working ownership check, transfer test | LOW | Foundry test: transfer NFT, new owner controls hexes | 9 |
| Novelty | No PFP-unit territory game found on Monad. MadWorld and Ertha sold land, not characters | A visible "only possible here" moment | MEDIUM | Show raid settling in about 1s onchain on Monad | 8 |
| Fun | Splatter concept art | Playable raid, sound, animation | HIGH | Raid is one tap after first approval, result animates within 2s | 5 |
| Retention | Decay design in PRD | Real return data | HIGH | Decay plus raid alerts plus 7-day season. Report day-2 return honestly | 5 |
| Clarity | Strong visual metaphor | Onboarding, 3-step explainer | MEDIUM | First screen teaches claim, raid, fortify with no text wall | 6 |
| Execution | Verified addresses, RPC, funded deployer | Contracts, tests, deployed app | HIGH | Day-by-day plan below | 3 |
| $CHOG bonus | Fortify sink in PRD | Working approve and fortify | LOW | Ship by Day 7 | 6 |
| User feedback field | Nothing | Tester quotes, usage numbers | HIGH | Recruit 10 holders in Chog Discord by Day 9 | 2 |

Overall from this map: 44 of 80, about 5.5/10 today. That's normal before building starts. The goal is 8+ by submission.

## 4. Positioning Rewrite

Submission one-liner:
"Your Chog runs a district. Claim real-world turf, raid rival Chogs, and defend it daily. Every hex belongs to the token, not the wallet."

Field 2, what's new: Chogs are units on a shared world map. Holding turf is a daily commitment. Turf decays, rivals raid, and ownership moves with the NFT.

Field 3, why the Chog matters: Without a Chog you can look at the map but you can't hold land. Your Chog's traits set its raid strength. Selling your Chog sells its territory.

On the founder-story section: the rubric does not score personal motivation, and there is no real incident behind this project. I'm not inventing a transaction story. Skip it.

What it intentionally does NOT include, and why:
- No token emissions. $CHOG is only spent, never minted, so there's no farming.
- No required GPS. Remote play keeps the map populated and lets judges test from anywhere.
- No staking or locking NFTs. The Chog never leaves the wallet.
- No AI layer. It adds nothing to the loop.

## 5. README Blueprint

Section order:

| # | Section | Purpose | Max length | Assets |
|---|---|---|---|---|
| 1 | Title, one-liner, hero GIF | Instant understanding | 2 lines plus GIF | 6s GIF of a raid splatter |
| 2 | Play it | Links first | 4 links | Live URL, practice mode URL, video, explorer |
| 3 | How it works | Claim, raid, fortify, decay | 4 short bullets | 1 screenshot per step, or a 4-panel strip |
| 4 | Why the Chog matters | NFT gate answer | 3 sentences | None |
| 5 | Onchain proof | Contract addresses and verified links | Table | Monadscan links, one real raid tx hash |
| 6 | Raid fairness | Commit-reveal explained | 5 lines plus diagram | One small sequence diagram |
| 7 | Run locally | Reproducible setup | 8 commands | .env.example |
| 8 | Tests | What's covered | Short list plus command | Test count from forge output |
| 9 | Stack | Libraries used | 1 line | None |
| 10 | License | MIT | 1 line | LICENSE file |

Must Include:
- Live URL and practice-mode URL at the top
- Verified contract addresses on Monadscan
- One real mainnet raid tx hash
- Honest usage numbers (unique Chogs, raids), even if small
- Clear label that practice mode uses test Chogs on a separate contract

Remove Immediately (never write these):
- Market size, TAM, investor language
- Roadmap past next season
- "Revolutionary", "first ever", "game-changing"
- Tokenomics section
- Duplicated architecture prose
- Any metric not backed by on-chain data

Repository hygiene:
- Commits: imperative, specific ("Add commit-reveal raid resolution"), spread across build days
- Branching: work on the assigned branch, PR to main before submission
- Tag: v1.0.0 at submission commit, GitHub release with the video link
- Layout: /contracts (Foundry), /web (Next.js), /scripts (trait snapshot, Merkle build), /docs
- License: MIT
- Reproducibility: trait snapshot JSON and Merkle script committed so anyone can rebuild the root and compare it onchain
- Keep memory.md and task notes out of the repo

## 6. Architecture Locks

Freeze these by end of Day 3:

| Decision | Lock | Why judges care | Cost if changed later |
|---|---|---|---|
| Territory ownership | Hex owner is a tokenId, not an address | This is the NFT-essential proof | Full contract redeploy, map reset |
| Hex index | H3 resolution 6 stored as uint64 | Determines map density | Redeploy plus frontend rewrite |
| Raid randomness | Commit, then resolve with blockhash of commit block + 2. Expires after 256 blocks as an attacker loss | Fairness is the first question a sharp judge asks | Raid logic rewrite |
| Stats source | Merkle root of tokenId to stats from trait snapshot | Verifiable without trusting the server | New root needs an admin tx |
| Decay | Linear to 0 over 72h, computed on read from lastRefreshed | No keeper bot needed | Storage migration |
| Check-in bonus | EIP-712 signature from a game signer, one per Chog per hex per day, includes nonce and expiry | The only offchain trust point. Must be disclosed | Signature scheme rewrite |
| $CHOG flow | transferFrom into the contract's season pool. No withdrawal except by documented admin payout | Funds handling is where audits look | Trust model change |
| Upgradeability | None. Immutable contract plus a pause switch | Simpler to audit and explain | Not changeable after deploy |
| Practice mode | Separate contract with a mock ERC-721 | Keeps real game data clean | None if separate from day one |
| Indexing | Frontend reads events via viem getLogs plus polling. No external indexer | Fewer moving parts | Low |

## 7. Attack & Escape Review

| Attack | Expected result | Mitigation | Automated test | README proof | Demo proof |
|---|---|---|---|---|---|
| Claim with a Chog you don't own | Revert | ownerOf(tokenId) == msg.sender | test_claimRevertsIfNotOwner | Listed in Tests | None needed |
| Transfer Chog mid-raid to dodge a loss | Raid resolves against the token anyway | State keyed by tokenId | test_transferDuringRaid | Listed | None |
| Attacker previews blockhash and only resolves wins | Can't skip: unresolved commit expires as a loss. Outcome fixed by the target block | Expiry rule | test_expiredCommitIsLoss | Raid fairness section | Mention in 1 line |
| Validator or sequencer manipulates blockhash | Theoretically possible, low value since no money is at stake per raid | Disclosed trust assumption | None | Stated plainly | None |
| Replay check-in signature | Revert | Nonce plus expiry plus hex binding | test_checkinReplayReverts | Listed | None |
| Spoof GPS for the bonus | Works. Bonus capped at +25% and one per day | Disclosed limit | None | Stated plainly | None |
| One wallet with many Chogs swarms a city | Allowed, it's strategy. Per-token raid cooldown limits speed | Cooldown per tokenId | test_raidCooldown | Rules | None |
| Raid your own hex to farm points | Revert | Owner check on target | test_selfRaidReverts | Listed | None |
| Fake stats | Revert | Merkle proof check | test_badProofReverts | Merkle rebuild script | None |
| Double-resolve one raid | Revert | Commit deleted on resolve | test_doubleResolveReverts | Listed | None |
| Practice mode data shown as real | Can't happen | Separate contract, visible banner | Frontend check | Labeled | Banner visible in video |
| Tx fails mid-flow | UI returns to a clean state with the reason | Error states per step | Playwright check | None | None |
| Stale map after a rival's raid | Map refreshes within 10s | Event polling | Manual QA | None | Two-wallet scene |
| Admin drains the $CHOG pool | Possible by design for payouts | Disclose, emit events, payout only at season end | test_onlyOwnerPayout | Trust section | None |

## 8. Demo Storyboard (3:00)

| Time | Screen | Narration | Action | Proof | Objective |
|---|---|---|---|---|---|
| 0:00 to 0:10 | Night map, tags popping in | "1,969 Chogs. One map. Every district is up for grabs." | None | Live activity | Clarity, hook |
| 0:10 to 0:25 | Connect with RainbowKit, Chog cards load | "Connect, pick your Chog. Its traits are its stats." | Pick Chog | Real ownership | NFT gate |
| 0:25 to 0:45 | Zoom to a district, claim | "Claim any district on Earth." | Claim | Tx in about 1s | Execution, Monad speed |
| 0:45 to 1:20 | Rival district, raid, splatter | "That's someone else's turf. Raid it." | Raid, result animates | Monadscan tx shown 2s | Fun, Novelty |
| 1:20 to 1:40 | Second wallet gets alert, raids back | "And they will come back for it." | Counter-raid | Two real wallets | Retention, Fun |
| 1:40 to 2:00 | Fortify with $CHOG | "Spend $CHOG to dig in." | Approve, fortify | Token transfer tx | $CHOG bonus |
| 2:00 to 2:15 | Fading hex | "Turf fades in 72 hours. You have to show up." | Time indicator | Decay visible | Retention |
| 2:15 to 2:30 | Check-in in person | "Actually there? Bonus strength." | Check-in | Bonus applied | Novelty |
| 2:30 to 2:45 | Leaderboard and real usage numbers | "X Chogs have played so far." | None | Honest numbers | Retention evidence |
| 2:45 to 3:00 | Map wide shot, URL | "Your Chog runs this city. Go take it." | None | Live URL | Clarity |

Judge double-click review, the frames that create doubt:
- 0:45 raid. If the outcome looks scripted, show the tx hash and stats on the result card.
- 1:20 second wallet. If it's obviously your own alt, say so plainly ("my second wallet") rather than hiding it.
- 2:30 numbers. If they're small, show them anyway. Fake-looking numbers lose more than small ones.
- Any frame with the practice banner. Never show practice mode while narrating real gameplay.

## 9. Frontend Identity

Today the risk is a generic dark dashboard with a map in the middle. The fix is already in the brand: the map is a wall and Chogs are taggers.

- Metaphor: graffiti on a night city
- Interaction: tap a hex to open a spray-can action sheet. Raid is a press-and-hold that fills a paint meter
- Type: Rubik Mono One for headlines and hex labels, Inter for UI, JetBrains Mono for numbers and tx hashes
- Spacing: map is full-bleed, controls in one bottom sheet. No sidebars
- Color logic: each Chog gets a tag color from its Background trait. Purple #836EF9 is chrome only. Red #FF3B3B is reserved for losses and alerts
- Motion: splatter on win, drip-off on loss, paint fade for decay. Nothing else moves
- Empty state: "Nobody owns this city yet. Tag it."
- Loading: a spray-can shake, never a generic spinner
- Success: full-screen tag of your Chog over the hex for 1.5s

## 10. Social Strategy

Every post: hook, one proof, one visual, one lesson, one CTA. Tag @ChogNFT.

| Day | Hook | Proof | Visual | Lesson | CTA |
|---|---|---|---|---|---|
| 2 | "Every Chog has hidden combat stats" | Trait to stat table from real metadata | Table image | Tier is the strongest stat driver | "Reply with your Chog ID for its stats" |
| 5 | "First district claimed on Monad mainnet" | Tx hash | Map screenshot | Raids settle in about a second | "Want early access?" |
| 8 | "First raid, settled onchain" | Raid tx | 6s splatter clip | How commit-reveal stays fair | "Practice mode is open" |
| 10 | "Holders have played" | Unique Chog count | Leaderboard | What testers broke | "Defend your city" |
| 13 | "Season 1 is live" | Contract links | 30s video | What turned out to matter | "Play now" |

## 11. Day-by-Day Execution Plan

| Day | Objective | Deliverable | Exit Criterion | Risk | Backup Plan |
|---|---|---|---|---|---|
| 1 | Trait snapshot | All 1,969 metadata JSON pulled, stats table, Merkle root | Rebuild produces the same root twice | Gateway rate limits | Throttle, multiple gateways |
| 2 | Core contract | Claim, decay, stats proof | Forge tests pass for claim, ownership, decay, bad proof | Scope creep | Cut check-in to Day 9 |
| 3 | Raid | Commit and resolve, cooldown, expiry | All raid tests pass, including expired commit and double resolve | Blockhash edge cases | Fixed 2-block delay |
| 4 | Fortify and practice contract | $CHOG fortify, mock ERC-721 practice deploy | Fortify test passes. Practice mints test Chogs | None major | None |
| 5 | Mainnet deploy | Verified contracts on Monadscan | Real claim tx on mainnet | Gas over budget | Measure first, ask for more MON |
| 6 | Frontend base | Next.js, RainbowKit, MapLibre, H3 grid | Map renders hexes, wallet connects on desktop and mobile | Mobile WalletConnect | Injected wallets only |
| 7 | Claim and raid UI | Action sheet, raid flow, splatter | Claim and raid work end to end from the browser | Animation time | Static result card |
| 8 | Live state | Event polling, leaderboard | Second wallet sees changes within 10s | RPC limits | Slower poll |
| 9 | Check-in bonus | Geolocation and signed check-in | Bonus applied onchain, replay test passes | Signer hosting | Cut feature |
| 10 | Testers | 10 holders invited, feedback captured | 10 unique Chogs have played | Low turnout | Discord giveaway of fortify $CHOG |
| 11 | Fix round | Tester bugs fixed | No open blocking bugs | Bug volume | Cut Could tier |
| 12 | Audit and QA | Full test pass, adversarial review | Zero critical findings | Late bug | Pause switch |
| 13 | README and video | Final README, 3-min video | Video under 3:00, every link works | Recording time | Script locked Day 12 |
| 14 | Submit | Form filled, tag v1.0.0 | Submitted with 6+ hours to spare | Deadline | Submit draft on Day 13 |

## 12. Submission Preflight Checklist

Repository
- [ ] Public, MIT license, clean commit history across build days
- [ ] No memory.md, notes, or keys committed
- [ ] v1.0.0 tag and release

README
- [ ] Live URL and practice URL in the first 5 lines
- [ ] Hero GIF loads on GitHub
- [ ] Contract table with Monadscan links
- [ ] One real raid tx hash
- [ ] Trust assumptions stated (check-in signer, admin payout, blockhash)

Demo and video
- [ ] Under 3:00
- [ ] Audio clear, captions on
- [ ] Shows real mainnet play, practice mode clearly labeled if shown
- [ ] Custom thumbnail with logo and map

Submission form
- [ ] Project name, Discord and X handles
- [ ] What's new, why the Chog matters
- [ ] Demo URL, video URL, testing instructions for practice mode
- [ ] Repo, stack, pre-existing work disclosed (none, or name it)
- [ ] Real user feedback and numbers, next steps

Contracts and app
- [ ] Contracts verified on Monadscan
- [ ] Deployed URL works on desktop Chrome, mobile Safari, and inside a wallet browser
- [ ] RainbowKit connects MetaMask, Rabby, and a mobile wallet app
- [ ] Env vars set in production, .env.example committed
- [ ] No console errors on the main flow

Eligibility
- [ ] Chog Genesis is essential (judge gate answered in the form)
- [ ] $CHOG used, bonus claimed
- [ ] Solo entry declared

## 13. Immediate Kill List

- Raid alerts via X or Telegram. Replace with in-app alerts unless Day 11 has slack
- Season prize payout automation. Do it manually once and say so
- GPS anti-cheat beyond the existing cap
- Any landing page separate from the map. The map is the landing page
- Pitch deck. The rubric doesn't score it

## 14. Immediate Build List

1. Practice mode in under 2 minutes (Clarity, Execution)
2. Splatter raid moment with a tx hash on the result card (Fun, Novelty)
3. Seeded starting city plus recruiting 10 holders before judging (Retention, Fun)
4. Committed trait snapshot and Merkle rebuild script (Execution, trust)
5. Honest live usage counter on the map (Retention evidence)

## 15. The Card No One Else Holds

A live mainnet map where real Chog holders have been raiding each other's districts during judging week, with every raid tx on Monadscan and a Merkle root anyone can rebuild from the collection's own metadata.

Anyone can screenshot a mockup. Nobody can fake two dozen real holders fighting over named cities with on-chain history. That map is the submission.
