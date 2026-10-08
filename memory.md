# Chog World Order: Project Memory

## Identity
- Hackathon: Chogathon 2026 (https://chogathon.chog.xyz/), solo, 14-day build, 7-day judging
- Product: H3 hex territory game on Monad where Chog Genesis NFTs claim, raid, and hold districts
- Repo: mystiquemide/chog-repo, branch claude/zealous-heisenberg-73cpfj

## Addresses (Monad mainnet, chain 143)
- Chog Genesis NFT: 0xc96d31f8626c6d03fae5dcd3d61e3fb9f4a73763 (verified on-chain: name, symbol, supply 1969, ERC-721)
- $CHOG ERC-20: 0x350035555e10d9afaf1566aaebfced5ba6c27777 (18 decimals, 1B supply)
- Deployer: 0x460aF21d3dAAEB1938788920BDe96ece3fbB5c6F (funded 2 MON on 2026-10-08). Key is held by the user, never in the repo.
- RPC: https://rpc.monad.xyz (mainnet), https://testnet-rpc.monad.xyz (testnet, 10143)

## Decisions
- Revised Turf: remote play, district-scale hexes, check-in is a bonus only
- Brand: name Chog World Order, graffiti-over-night-map look, player's own Chog art is the character
- Mainnet deploy with real MON (user decision)
- Wallets: RainbowKit. Needs a WalletConnect project ID for mobile (pending from user)
- Map: MapLibre with free tiles, h3-js for hexes
- Randomness: commit-reveal on future blockhash. Pyth Entropy rejected (address unconfirmed, reported 40 MON fee)
- Stats: computed from IPFS traits offchain, committed as a Merkle root, proven per token onchain

- Practice mode is a separate contract with mock Chogs
- Immutable game contract with pause. Hex owner is tokenId
- H3 resolution 6

## Gotchas
- Shuffled reveal: tokenURI(1) points to 1462.json. Always resolve traits through tokenURI
- ipfs.io, dweb.link, w3s.link return a service-worker notice. gateway.pinata.cloud works
- NFT and ERC-20 both use symbol CHOG. Keep them separate in config
- Container env has DESK_PRIVATE_KEY and ARC_RPC_URL from other projects. Do not use
- Boilerplate repos are not reachable from this session

## Status
- Phase 1 (Research and PRD): approved 2026-10-08, win-plan changes folded in
- Phase 2 (Architecture, Design, Tasks): written, awaiting approval

## Session log
- 2026-10-08: Scout, validation, brand, key check, wallet created, NFT verified, PRD drafted
