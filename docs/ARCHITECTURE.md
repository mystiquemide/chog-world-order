# Chog World Order: Architecture

## 1. System overview

```
             +---------------------------+
             |  Web app (Next.js)        |
             |  RainbowKit, wagmi, viem  |
             |  MapLibre + h3-js         |
             +------+-------------+------+
                    |             |
       reads, txs   |             |  POST /api/checkin (geo)
                    v             v
+-------------------+----+   +----+------------------+
| Monad mainnet (143)    |   | Check-in signer       |
| ChogWorldOrder.sol     |<--| Next.js route,        |
| Chog Genesis (ERC-721) |   | EIP-712 signature     |
| $CHOG (ERC-20)         |   +-----------------------+
+------------------------+
                    ^
                    |  one-time
+-------------------+----+
| scripts/snapshot       |
| 1,969 tokenURI reads   |
| -> stats.json          |
| -> Merkle root         |
+------------------------+
```

No backend database and no indexer. The chain is the only source of state. The single offchain trust point is the check-in signer, and it only grants a capped bonus.

## 2. Contracts

### 2.1 ChogWorldOrder.sol (mainnet)

Immutable, Ownable, Pausable. Solidity 0.8.x, Foundry.

Constructor: `chog` (ERC-721), `chogToken` (ERC-20), `statsRoot` (bytes32), `checkinSigner` (address).

Storage:

```solidity
struct Stats { uint16 power; uint8 tagColor; bool set; }
struct Hex {
    uint16 tokenId;        // holder Chog, valid only if claimed
    bool claimed;
    uint64 refreshedAt;    // decay anchor
    uint32 fortify;        // flat strength from $CHOG
    uint64 heldSince;      // for points
}
struct Raid { uint64 hexId; uint64 commitBlock; uint16 attacker; }

mapping(uint16 => Stats) public stats;          // tokenId -> stats
mapping(uint64 => Hex) public hexes;            // H3 index -> hex
mapping(uint16 => Raid) public pendingRaid;     // one open raid per Chog
mapping(uint16 => uint64) public lastRaidAt;    // cooldown
mapping(uint16 => uint64) public bonusUntil;    // check-in bonus expiry
mapping(uint16 => uint256) public points;       // settled season points
mapping(bytes32 => bool) public usedCheckin;    // replay guard
uint256 public season;  uint64 public seasonEnd;
```

Hex owner is a tokenId, never an address. Whoever holds the Chog controls its turf, so selling a Chog sells its territory.

### 2.2 Functions

| Function | Who | Effect |
|---|---|---|
| `registerStats(tokenId, power, tagColor, proof)` | Anyone | Verifies Merkle proof against `statsRoot`, stores stats. Called automatically before first action |
| `claim(tokenId, hexId)` | Chog owner | Requires hex unclaimed or strength 0. Sets holder, refreshedAt, heldSince |
| `refresh(tokenId, hexId)` | Holder's owner | Resets decay anchor. Cooldown 1h |
| `commitRaid(attacker, hexId)` | Attacker owner | Requires hex held by another Chog, no open raid, cooldown passed. Stores commit block |
| `resolveRaid(attacker)` | Anyone | Requires block.number > commitBlock + 2. Reads blockhash(commitBlock + 2). If older than 256 blocks, raid is a loss |
| `fortify(tokenId, hexId, amount)` | Holder's owner | `transferFrom` $CHOG into the contract. Adds strength |
| `checkin(tokenId, hexId, expiry, nonce, sig)` | Chog owner | Verifies EIP-712 signature from `checkinSigner`. Sets bonusUntil = now + 24h |
| `endSeason()` | Anyone after seasonEnd | Increments season. Points reset by season-keyed reads |
| `payout(to, amount)` | Owner | Pays from the $CHOG pool. Emits event. Season end only |
| `pause / unpause` | Owner | Emergency stop for state-changing calls |
| `strengthOf(hexId)` view | Anyone | Live strength with decay applied |

### 2.3 Game math

- Base power from traits, set by the snapshot. Tier sets the base and other traits add small modifiers. The exact table is finalized after the snapshot shows the real tier distribution.
- Decay: `strength = power * (72h - age) / 72h + fortify`, floored at 0, where age = now minus refreshedAt.
- Check-in bonus: attacker or defender power x 1.25 while bonusUntil > now.
- Raid: `A = attacker power (with bonus)`, `D = strengthOf(hex)` with defender bonus. Attacker wins if `uint256(keccak256(blockhash, attacker, hexId)) % (A + D) < A`.
- Win: hex moves to the attacker, defender's held time is settled into points, decay anchor resets, fortify is halved.
- Loss: attacker cooldown applies, nothing else changes.
- Cooldown: 10 minutes per Chog between raids.
- Points: 1 point per hour held, settled when the hex changes hands and computed live in views for current holdings.
- Fortify: 1 strength per 100 $CHOG, capped at 50% of the holder's power per hex.

All constants live in one block at the top of the contract and are fixed at deploy.

### 2.4 PracticeWorldOrder

Same contract deployed against `MockChog.sol` (an open-mint ERC-721 limited to 3 per wallet) and a `MockChog20`. A separate address, a separate map layer, and a permanent banner in the UI. Practice and real state never mix.

### 2.5 Events

`Claimed(hexId, tokenId)`, `RaidCommitted(attacker, hexId, defender)`, `RaidResolved(attacker, hexId, defender, won)`, `Fortified(hexId, tokenId, amount)`, `CheckedIn(tokenId, hexId)`, `Refreshed(hexId)`, `SeasonEnded(season)`, `Payout(to, amount)`.

The frontend builds the map and leaderboard from these events with `getLogs`, then polls every 5s.

## 3. Trait snapshot and Merkle stats

1. `scripts/snapshot.ts` reads `tokenURI(1..1969)` from the NFT contract, fetches each JSON through gateway.pinata.cloud with fallback gateways and throttling, and writes `data/metadata/*.json`.
2. `scripts/stats.ts` maps traits to `{power, tagColor}` and writes `data/stats.json`.
3. `scripts/merkle.ts` builds a tree of `keccak256(abi.encode(tokenId, power, tagColor))` with OpenZeppelin MerkleProof-compatible sorting, and writes the root and `data/proofs.json`.
4. The frontend ships `proofs.json` and submits the proof on first use.

Anyone can rerun the three scripts and compare the root with the onchain `statsRoot`.

## 4. Check-in signer

- Route: `POST /api/checkin {tokenId, hexId, lat, lng, address}`.
- The server checks that `h3.latLngToCell(lat, lng, 6) == hexId`, rate-limits by address, and signs EIP-712 `Checkin(tokenId, hexId, expiry, nonce)`.
- The signer key is a dedicated key, separate from the deployer, stored only in server env.
- Trust assumption, stated in the README: the server can't verify GPS honesty. The bonus is capped at +25% for 24h.

## 5. Frontend

- Next.js App Router, TypeScript, Tailwind v4.
- wagmi v2, viem, RainbowKit with a WalletConnect project ID for mobile wallet apps.
- MapLibre GL with free vector tiles and an h3-js grid at resolution 6, rendered as a GeoJSON layer colored by holder tagColor.
- Chog images loaded from IPFS via the Pinata gateway, cached.
- Pages: `/` (map and game), `/practice` (practice map), `/chog/[id]` (Chog profile and history).

## 6. Security

| Risk | Control |
|---|---|
| Acting with a Chog you don't own | `ownerOf(tokenId) == msg.sender` on every write |
| Blockhash preview | Outcome fixed by a block after commit. Unresolved commits expire as losses |
| Fake stats | Merkle proof |
| Check-in replay | Nonce, expiry, used-digest map, hex binding |
| Reentrancy on $CHOG | Checks-effects-interactions, SafeERC20, nonReentrant on fortify and payout |
| Admin power | Only pause and season payout. Both emit events and are disclosed |
| Upgrades | None |

## 7. Deployment

- Foundry script deploys to Monad mainnet with `DEPLOYER_PRIVATE_KEY`. Gas is estimated with a dry run first and reported before broadcast.
- Verify on Monadscan.
- Frontend on Vercel, with env vars set there.
