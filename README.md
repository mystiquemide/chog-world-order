# Chog World Order

Your Chog runs this city. Chog World Order is a territory game on Monad where Chog Genesis NFTs claim, raid, and hold real-world districts.

Play: https://chog-world-order.midelabs.xyz

The map is the planet, cut into H3 districts (resolution 6, about 36 km² each). Turf belongs to the Chog, not the wallet, so selling a Chog sells its turf.

## How it plays

- Claim: tag an empty or faded district with your Chog.
- Hold: paint fades to zero over 72 hours. Refresh it, or it's up for grabs.
- Raid: hold the button to commit a raid. A few blocks later it resolves against a future blockhash, so nobody can see the roll before committing. Odds are attack / (attack + defense).
- Fortify: spend $CHOG to add strength, capped at 50% of your Chog's base power.
- Check in: stand inside your district for a +25% power bonus for 24 hours. It's a capped bonus, signed by the server after a location check.
- Seasons: every hour held earns points. Seasons last 7 days.

Practice mode at `/practice` runs on separate contracts with free test Chogs and test $CHOG. Nothing there touches the real game.

## Stats

Every Chog's power and tag color come from its onchain metadata, snapshotted for all 1,969 tokens in `data/`. Power is tier based (Common 100 up to Legendary 190) plus small aura and accessory bonuses. The stats are committed to the contract as a Merkle root, and each Chog proves its own stats the first time it plays.

Rebuild them with:

```bash
pnpm snapshot && pnpm stats && pnpm merkle
```

## Contracts

| | Address |
| --- | --- |
| Chog Genesis | `0xc96d31f8626c6d03fae5dcd3d61e3fb9f4a73763` |
| $CHOG | `0x350035555e10d9afaf1566aaebfced5ba6c27777` |
| ChogWorldOrder | [`0xaA1040521468C81cD63371e23896F03aCDC26308`](https://monadscan.com/address/0xaA1040521468C81cD63371e23896F03aCDC26308) |
| Practice game | [`0xa741528a8bF01aA9Ecc95d1D93704Bb9961F9D91`](https://monadscan.com/address/0xa741528a8bF01aA9Ecc95d1D93704Bb9961F9D91) |
| Practice Chog (mock NFT) | [`0x8F9dc712cc7d0B08Ce61046E7986e2A6232c5035`](https://monadscan.com/address/0x8F9dc712cc7d0B08Ce61046E7986e2A6232c5035) |
| Practice $CHOG (mock token) | [`0x4D06F179294331036eF6fb5d704E38aE82487A8D`](https://monadscan.com/address/0x4D06F179294331036eF6fb5d704E38aE82487A8D) |

All four are on Monad mainnet (chain 143) with source verified on Sourcify. The owner can pause the game and pays the season's $CHOG prize pool to the top 3 Chogs by points (50/30/20) in the 3 days after a season ends. An empty pool pays nothing. Source is in `contracts/src`. The game reads district and player state through paged views (`getHexes`, `getPlayers`), so the map doesn't depend on log history.

## Run it

Requires Node 20+, pnpm 9, and Foundry.

```bash
pnpm install
cd contracts && forge test && cd ..
cp .env.example web/.env.local   # fill in contract addresses
pnpm dev
```

Local chain:

```bash
anvil --chain-id 143
cd contracts
CHECKIN_SIGNER=<address> OWNER=<address> forge script script/Deploy.s.sol:DeployPractice \
  --rpc-url http://localhost:8545 --private-key <anvil key> --broadcast
```

Then set `NEXT_PUBLIC_MONAD_RPC_URL=http://localhost:8545` and `NEXT_PUBLIC_PRACTICE_ADDRESS` in `web/.env.local`.

## Stack

Solidity 0.8.28, Foundry, OpenZeppelin 5. Next.js 15, wagmi, viem, RainbowKit, MapLibre, h3-js.
