# Chog World Order: Project Memory

## Identity
- Hackathon: Chogathon 2026 (https://chogathon.chog.xyz/), solo, 14-day build, 7-day judging
- Product: H3 district territory game on Monad where Chog Genesis NFTs claim, raid, and hold districts
- Repo: mystiquemide/chog-world-order, branch claude/zealous-heisenberg-73cpfj (default branch, no PRs)

## Addresses (Monad mainnet, chain 143)
- ChogWorldOrder (live): 0xaA1040521468C81cD63371e23896F03aCDC26308, deployed 2026-10-18, Sourcify exact match
- ChogWorldOrder (old, paused): 0xfac34D3C5F13167cD2f7c3d56728c41874D22dFe. Had the raid odds bug, never played. Paused in tx 0xb6ac77d8107d5e7910e7f95426c1dff60dce6d88715a92bcf0cd485a9c1f3c57
- PracticeWorldOrder: 0xa741528a8bF01aA9Ecc95d1D93704Bb9961F9D91 (old code, raid odds bug, test Chogs only)
- Practice MockChog: 0x8F9dc712cc7d0B08Ce61046E7986e2A6232c5035
- Practice MockChog20: 0x4D06F179294331036eF6fb5d704E38aE82487A8D
- Chog Genesis NFT: 0xc96d31f8626c6d03fae5dcd3d61e3fb9f4a73763 (supply 1969, not enumerable)
- $CHOG ERC-20: 0x350035555e10d9afaf1566aaebfced5ba6c27777 (18 decimals)
- Owner/deployer: 0x460aF21d3dAAEB1938788920BDe96ece3fbB5c6F (about 0.285 MON left on 2026-10-18)
- Check-in signer: 0x564499913F193665737830ADAfcaE5266555F2b5 (separate wallet, no MON needed)
- Stats Merkle root: 0xf22d42bfee9a34b417673614df9116fdf6e83d45951a15f063b2114398f9b4dc
- Keys are session-only secrets held by the user, never in the repo
- RPC: https://rpc.monad.xyz, explorer: https://monadscan.com

## Decisions
- Remote play, district-scale H3 cells (resolution 6), check-in is a bonus only (+25% for 24h)
- Brand: Chog World Order, graffiti-over-night-map look, the player's own Chog art is the character
- Mainnet deploy with real MON (user decision)
- Wallets: RainbowKit. Mobile needs a WalletConnect project ID (still pending from user)
- Map: MapLibre 6 with OpenFreeMap tiles, h3-js for cells
- Randomness: commit then resolve on blockhash(commitBlock + 2). Attack and defense are locked at commit so nobody can change the odds after the seed is known
- Season points stop at seasonEnd, even if endSeason is called late
- Stats: computed from IPFS traits offchain, committed as a Merkle root, proven per token onchain
- Practice mode is a separate contract with mock Chogs. Mock token IDs reuse the real stats proofs
- Immutable game contract with pause. District owner is the tokenId
- The map reads paged contract views (getHexes, getPlayers), not event history
- 1,969 Chog thumbnails ship in web/public/chogs as 128px webp

## Gotchas
- Shuffled reveal: tokenURI(1) points to 1462.json. Always resolve traits through tokenURI
- ipfs.io, dweb.link, w3s.link return a service-worker notice. gateway.pinata.cloud works
- NFT and ERC-20 both use symbol CHOG. Keep them separate in config
- Monad public RPC caps eth_getLogs at 100 blocks
- Monad charges the full gas limit. Deploy with --with-gas-price 110gwei --priority-gas-price 2gwei so the balance check passes
- Local git config author is "Mide". Commit with --author "MystiqueMide <splashmediahub@gmail.com>"
- Node and pnpm live under ~/.nvm/versions/node/v22.23.3/bin, Foundry under ~/.foundry/bin
- Container env has DESK_PRIVATE_KEY and ARC_RPC_URL from other projects. Do not use

## Status
- Tasks 1-8 done: scaffold, snapshot, stats and Merkle, contract, raids, fortify and seasons, check-in, practice mocks. 54 Foundry tests pass
- Task 9 done: Slither plus a second manual pass. It found the raid odds bug, fixed and redeployed
- Task 10 almost done: live game deployed and verified. First real claim still missing (user has no Chog Genesis wallet yet)
- Tasks 11-18 built and tested on a local chain, not yet run end to end with a real wallet on mainnet
- Task 19 (desktop, mobile Safari, wallet browser QA) not started
- Task 20: README done, video and submission not done
- Hosted on Vercel: https://chog-world-order.midelabs.xyz (CNAME on Cloudflare, also chog-world-order-zeta.vercel.app, project chog-world-order, root dir web, production branch claude/zealous-heisenberg-73cpfj, pushes auto-deploy). CHECKIN_SIGNER_PRIVATE_KEY set as a sensitive env var. WalletConnect ID still unset
- Practice redeploy skipped for now (needs about 0.45 MON). Script ready: DeployPracticeGame reuses the existing mocks

## Session log
- 2026-10-08: Scout, validation, brand, key check, wallet created, NFT verified, PRD drafted
- 2026-10-17: Phase 2 approved. Built contracts, snapshot, Merkle proofs, web app, thumbnails
- 2026-10-18: Deployed live and practice to mainnet. Second audit found the raid odds bug. Redeployed the live game, paused the old one
