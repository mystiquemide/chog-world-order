// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Multicall} from "@openzeppelin/contracts/utils/Multicall.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {MerkleProof} from "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";

/// @title Chog World Order
/// @notice Chog Genesis NFTs claim, raid, and hold H3 districts on a world map.
/// Districts belong to a tokenId, so whoever holds the Chog controls its turf.
contract ChogWorldOrder is Ownable, Pausable, ReentrancyGuard, Multicall, EIP712 {
    using SafeERC20 for IERC20;

    // Game constants, fixed at deploy.
    uint256 public constant DECAY_PERIOD = 72 hours;
    uint256 public constant REFRESH_COOLDOWN = 1 hours;
    uint256 public constant CLAIM_COOLDOWN = 1 minutes;
    uint256 public constant RAID_COOLDOWN = 10 minutes;
    uint256 public constant RAID_DELAY = 2;
    uint256 public constant RAID_WINDOW = 256;
    uint256 public constant BONUS_DURATION = 24 hours;
    uint256 public constant BONUS_BPS = 12_500;
    uint256 public constant FORTIFY_CAP_BPS = 5_000;
    uint256 public constant CHOG_PER_STRENGTH = 100 ether;
    uint256 public constant SEASON_LENGTH = 7 days;
    uint256 public constant PAYOUT_WINDOW = 3 days;
    uint256 public constant H3_RESOLUTION = 6;

    bytes32 private constant CHECKIN_TYPEHASH =
        keccak256("Checkin(uint16 tokenId,uint64 hexId,uint64 expiry,uint256 nonce)");

    struct Stats {
        uint16 power;
        uint8 tagColor;
        bool set;
    }

    struct Hex {
        uint16 tokenId;
        bool claimed;
        uint64 refreshedAt;
        uint32 fortify;
        uint64 heldSince;
        uint64 settledAt;
    }

    /// Attack and defense are fixed at commit, so nobody can change the odds after the seed is known.
    struct Raid {
        uint64 hexId;
        uint64 commitBlock;
        uint32 attack;
        uint32 defense;
        uint16 defender;
    }

    struct HexView {
        uint64 hexId;
        uint16 tokenId;
        uint8 tagColor;
        uint32 fortify;
        uint64 refreshedAt;
        uint64 heldSince;
        uint64 settledAt;
        uint256 strength;
    }

    struct PlayerView {
        uint16 tokenId;
        uint16 power;
        uint8 tagColor;
        uint256 settledSeconds;
        uint64 bonusUntil;
        uint64 lastRaidAt;
    }

    IERC721 public immutable chog;
    IERC20 public immutable chogToken;
    bytes32 public immutable statsRoot;
    address public immutable checkinSigner;

    mapping(uint16 => Stats) public stats;
    mapping(uint64 => Hex) public hexes;
    mapping(uint16 => Raid) public pendingRaid;
    mapping(uint16 => uint64) public lastRaidAt;
    mapping(uint16 => uint64) public lastClaimAt;
    mapping(uint16 => uint64) public bonusUntil;
    mapping(uint256 => mapping(uint16 => uint256)) public heldSeconds;
    mapping(bytes32 => bool) public usedCheckin;
    mapping(bytes32 => uint256) public lastCheckinDay;

    uint64[] public hexIds;
    uint16[] public players;

    uint256 public season;
    uint64 public seasonStart;
    uint64 public seasonEnd;
    mapping(uint256 => uint64) public seasonStartOf;
    mapping(uint256 => uint64) public seasonEndOf;
    mapping(uint256 => bool) public seasonPaid;

    event StatsRegistered(uint16 indexed tokenId, uint16 power, uint8 tagColor);
    event Claimed(uint64 indexed hexId, uint16 indexed tokenId, uint16 previous);
    event Refreshed(uint64 indexed hexId, uint16 indexed tokenId);
    event RaidCommitted(uint16 indexed attacker, uint64 indexed hexId, uint16 indexed defender, uint64 commitBlock);
    event RaidResolved(
        uint16 indexed attacker,
        uint64 indexed hexId,
        uint16 indexed defender,
        bool won,
        bool expired,
        uint256 attack,
        uint256 defense
    );
    event Fortified(uint64 indexed hexId, uint16 indexed tokenId, uint32 strength, uint256 amount);
    event CheckedIn(uint16 indexed tokenId, uint64 indexed hexId, uint64 bonusUntil);
    event SeasonEnded(uint256 indexed season, uint64 nextSeasonEnd);
    event Payout(uint256 indexed season, uint16 indexed tokenId, address indexed to, uint256 amount);

    error NotChogOwner();
    error StatsMissing();
    error StatsAlreadySet();
    error InvalidProof();
    error InvalidHex();
    error HexHeld();
    error NotHolder();
    error HexAbandoned();
    error Cooldown();
    error RaidPending();
    error NoRaid();
    error TooEarly();
    error OwnHex();
    error NothingToFortify();
    error BadSignature();
    error CheckinExpired();
    error CheckinUsed();
    error WrongPhase();
    error ZeroAddress();
    error BadWinners();

    constructor(IERC721 chog_, IERC20 chogToken_, bytes32 statsRoot_, address checkinSigner_, address owner_)
        Ownable(owner_)
        EIP712("ChogWorldOrder", "1")
    {
        if (address(chog_) == address(0) || address(chogToken_) == address(0) || checkinSigner_ == address(0)) {
            revert ZeroAddress();
        }
        chog = chog_;
        chogToken = chogToken_;
        statsRoot = statsRoot_;
        checkinSigner = checkinSigner_;
        _startSeason(1);
    }

    // ---------------------------------------------------------------- stats

    function registerStats(uint16 tokenId, uint16 power, uint8 tagColor, bytes32[] calldata proof) external {
        if (stats[tokenId].set) revert StatsAlreadySet();
        bytes32 leaf = keccak256(bytes.concat(keccak256(abi.encode(tokenId, power, tagColor))));
        if (power == 0 || !MerkleProof.verifyCalldata(proof, statsRoot, leaf)) revert InvalidProof();
        stats[tokenId] = Stats(power, tagColor, true);
        players.push(tokenId);
        emit StatsRegistered(tokenId, power, tagColor);
    }

    // ---------------------------------------------------------------- turf

    function claim(uint16 tokenId, uint64 hexId) external whenNotPaused {
        _requireOwner(tokenId);
        _requireStats(tokenId);
        if (!isValidHex(hexId)) revert InvalidHex();
        if (block.timestamp < uint256(lastClaimAt[tokenId]) + CLAIM_COOLDOWN) revert Cooldown();

        Hex storage h = hexes[hexId];
        uint16 previous;
        if (h.claimed) {
            if (strengthOf(hexId) != 0) revert HexHeld();
            previous = h.tokenId;
            _settle(h);
        } else {
            hexIds.push(hexId);
        }
        lastClaimAt[tokenId] = uint64(block.timestamp);
        _take(h, tokenId, 0);
        emit Claimed(hexId, tokenId, previous);
    }

    function refresh(uint16 tokenId, uint64 hexId) external whenNotPaused {
        _requireOwner(tokenId);
        Hex storage h = hexes[hexId];
        if (!h.claimed || h.tokenId != tokenId) revert NotHolder();
        if (strengthOf(hexId) == 0) revert HexAbandoned();
        if (block.timestamp < uint256(h.refreshedAt) + REFRESH_COOLDOWN) revert Cooldown();
        h.refreshedAt = uint64(block.timestamp);
        emit Refreshed(hexId, tokenId);
    }

    function fortify(uint16 tokenId, uint64 hexId, uint256 amount) external whenNotPaused nonReentrant {
        _requireOwner(tokenId);
        Hex storage h = hexes[hexId];
        if (!h.claimed || h.tokenId != tokenId) revert NotHolder();
        if (strengthOf(hexId) == 0) revert HexAbandoned();

        uint256 cap = _fortifyCap(tokenId);
        uint256 room = cap > h.fortify ? cap - h.fortify : 0;
        uint256 added = amount / CHOG_PER_STRENGTH;
        if (added > room) added = room;
        if (added == 0) revert NothingToFortify();

        uint256 cost = added * CHOG_PER_STRENGTH;
        h.fortify += uint32(added);
        emit Fortified(hexId, tokenId, uint32(added), cost);
        chogToken.safeTransferFrom(msg.sender, address(this), cost);
    }

    // ---------------------------------------------------------------- raids

    function commitRaid(uint16 attacker, uint64 hexId) external whenNotPaused {
        _requireOwner(attacker);
        _requireStats(attacker);
        if (pendingRaid[attacker].commitBlock != 0) revert RaidPending();
        if (block.timestamp < uint256(lastRaidAt[attacker]) + RAID_COOLDOWN) revert Cooldown();

        Hex storage h = hexes[hexId];
        if (!h.claimed) revert NotHolder();
        if (strengthOf(hexId) == 0) revert HexAbandoned();
        if (h.tokenId == attacker || chog.ownerOf(h.tokenId) == msg.sender) revert OwnHex();

        uint256 defense = strengthOf(hexId);
        if (bonusUntil[h.tokenId] > block.timestamp) defense = (defense * BONUS_BPS) / 10_000;

        lastRaidAt[attacker] = uint64(block.timestamp);
        pendingRaid[attacker] = Raid(hexId, uint64(block.number), uint32(_power(attacker)), uint32(defense), h.tokenId);
        emit RaidCommitted(attacker, hexId, h.tokenId, uint64(block.number));
    }

    /// @notice Anyone can resolve. The outcome is fixed by the hash of commitBlock + RAID_DELAY,
    /// so resolving early is impossible and resolving late only matters after RAID_WINDOW blocks,
    /// when the raid counts as a loss.
    function resolveRaid(uint16 attacker) external whenNotPaused {
        Raid memory r = pendingRaid[attacker];
        if (r.commitBlock == 0) revert NoRaid();
        uint256 seedBlock = uint256(r.commitBlock) + RAID_DELAY;
        if (block.number <= seedBlock) revert TooEarly();
        delete pendingRaid[attacker];

        Hex storage h = hexes[r.hexId];
        uint16 defender = h.tokenId;

        if (block.number - seedBlock > RAID_WINDOW) {
            emit RaidResolved(attacker, r.hexId, defender, false, true, 0, 0);
            return;
        }

        uint256 attack = r.attack;
        uint256 defense = r.defense;
        // A raid does nothing if the district changed hands or the same wallet now holds both Chogs.
        if (defender != r.defender || chog.ownerOf(defender) == chog.ownerOf(attacker)) {
            emit RaidResolved(attacker, r.hexId, defender, false, false, attack, defense);
            return;
        }

        bytes32 seed = blockhash(seedBlock);
        uint256 roll = uint256(keccak256(abi.encode(seed, attacker, r.hexId))) % (attack + defense);
        bool won = roll < attack;

        if (won) {
            _settle(h);
            _take(h, attacker, h.fortify / 2);
        }
        emit RaidResolved(attacker, r.hexId, defender, won, false, attack, defense);
    }

    // ---------------------------------------------------------------- check-in

    function checkin(uint16 tokenId, uint64 hexId, uint64 expiry, uint256 nonce, bytes calldata sig)
        external
        whenNotPaused
    {
        _requireOwner(tokenId);
        if (block.timestamp > expiry) revert CheckinExpired();
        Hex storage h = hexes[hexId];
        if (!h.claimed || h.tokenId != tokenId) revert NotHolder();
        if (strengthOf(hexId) == 0) revert HexAbandoned();

        bytes32 digest = _hashTypedDataV4(keccak256(abi.encode(CHECKIN_TYPEHASH, tokenId, hexId, expiry, nonce)));
        if (ECDSA.recover(digest, sig) != checkinSigner) revert BadSignature();

        bytes32 dayKey = keccak256(abi.encode(tokenId, hexId));
        uint256 day = block.timestamp / 1 days + 1;
        if (usedCheckin[digest] || lastCheckinDay[dayKey] == day) revert CheckinUsed();
        usedCheckin[digest] = true;
        lastCheckinDay[dayKey] = day;

        uint64 until = uint64(block.timestamp + BONUS_DURATION);
        bonusUntil[tokenId] = until;
        emit CheckedIn(tokenId, hexId, until);
    }

    // ---------------------------------------------------------------- seasons

    function endSeason() external {
        if (block.timestamp < seasonEnd) revert WrongPhase();
        emit SeasonEnded(season, uint64(block.timestamp + SEASON_LENGTH));
        _startSeason(season + 1);
    }

    /// @notice Credits held time on these districts to every season it falls in. Anyone can call.
    function settle(uint64[] calldata ids) external {
        for (uint256 i; i < ids.length; i++) {
            Hex storage h = hexes[ids[i]];
            if (h.claimed) _settle(h);
        }
    }

    /// @notice Pays last season's top 3 Chogs 50/30/20 of the $CHOG pool, once, in the PAYOUT_WINDOW.
    /// Winners must be in points order. A zero tokenId leaves that place, and its share, unpaid.
    function payWinners(uint16[3] calldata winners) external onlyOwner nonReentrant {
        if (season == 1 || block.timestamp > uint256(seasonStart) + PAYOUT_WINDOW) revert WrongPhase();
        uint256 last = season - 1;
        if (seasonPaid[last]) revert WrongPhase();
        seasonPaid[last] = true;

        uint256 pool = chogToken.balanceOf(address(this));
        uint16[3] memory bps = [uint16(5_000), 3_000, 2_000];
        uint256 prev = type(uint256).max;
        for (uint256 i; i < 3; i++) {
            uint16 id = winners[i];
            if (id == 0) {
                prev = 0;
                continue;
            }
            uint256 secs = heldSeconds[last][id];
            if (secs == 0 || secs > prev) revert BadWinners();
            for (uint256 k; k < i; k++) {
                if (winners[k] == id) revert BadWinners();
            }
            prev = secs;
            address to = chog.ownerOf(id);
            uint256 amount = (pool * bps[i]) / 10_000;
            emit Payout(last, id, to, amount);
            chogToken.safeTransfer(to, amount);
        }
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    // ---------------------------------------------------------------- views

    /// @notice Live strength. Power plus fortify, fading linearly to zero over DECAY_PERIOD.
    function strengthOf(uint64 hexId) public view returns (uint256) {
        Hex memory h = hexes[hexId];
        if (!h.claimed) return 0;
        uint256 age = block.timestamp - h.refreshedAt;
        if (age >= DECAY_PERIOD) return 0;
        uint256 full = uint256(stats[h.tokenId].power) + h.fortify;
        return (full * (DECAY_PERIOD - age)) / DECAY_PERIOD;
    }

    /// @notice Settled points plus live points from one held district, in whole hours.
    function pointsOf(uint16 tokenId) external view returns (uint256) {
        return heldSeconds[season][tokenId] / 1 hours;
    }

    function pendingSeconds(uint64 hexId) public view returns (uint256) {
        Hex memory h = hexes[hexId];
        if (!h.claimed) return 0;
        return pendingSecondsIn(hexId, season);
    }

    /// @notice Unsettled held seconds a district has earned toward season `s`.
    function pendingSecondsIn(uint64 hexId, uint256 s) public view returns (uint256) {
        Hex memory h = hexes[hexId];
        if (!h.claimed) return 0;
        return _overlap(h, s, _aliveTo(h));
    }

    /// @notice Settled seconds for season `s`, one entry per player in `players` order.
    function getSeasonSeconds(uint256 s, uint256 offset, uint256 limit) external view returns (uint256[] memory out) {
        uint256 n = _pageSize(players.length, offset, limit);
        out = new uint256[](n);
        for (uint256 i; i < n; i++) {
            out[i] = heldSeconds[s][players[offset + i]];
        }
    }

    function powerOf(uint16 tokenId) external view returns (uint256) {
        return _power(tokenId);
    }

    function fortifyCap(uint16 tokenId) external view returns (uint256) {
        return _fortifyCap(tokenId);
    }

    /// @notice True for a well-formed H3 cell index at H3_RESOLUTION.
    function isValidHex(uint64 hexId) public pure returns (bool) {
        if (hexId >> 63 != 0) return false;
        if ((hexId >> 59) & 0xF != 1) return false;
        if ((hexId >> 52) & 0xF != H3_RESOLUTION) return false;
        if ((hexId >> 45) & 0x7F >= 122) return false;
        uint256 unusedBits = 3 * (15 - H3_RESOLUTION);
        uint64 unusedMask = uint64((1 << unusedBits) - 1);
        return hexId & unusedMask == unusedMask;
    }

    function hexCount() external view returns (uint256) {
        return hexIds.length;
    }

    function playerCount() external view returns (uint256) {
        return players.length;
    }

    /// @notice Paged list of every district ever claimed, in claim order.
    function getHexes(uint256 offset, uint256 limit) external view returns (HexView[] memory out) {
        uint256 n = _pageSize(hexIds.length, offset, limit);
        out = new HexView[](n);
        for (uint256 i; i < n; ++i) {
            uint64 id = hexIds[offset + i];
            Hex memory h = hexes[id];
            out[i] = HexView(
                id,
                h.tokenId,
                stats[h.tokenId].tagColor,
                h.fortify,
                h.refreshedAt,
                h.heldSince,
                h.settledAt,
                strengthOf(id)
            );
        }
    }

    /// @notice Paged list of every registered Chog, in registration order.
    function getPlayers(uint256 offset, uint256 limit) external view returns (PlayerView[] memory out) {
        uint256 n = _pageSize(players.length, offset, limit);
        out = new PlayerView[](n);
        for (uint256 i; i < n; ++i) {
            uint16 id = players[offset + i];
            Stats memory st = stats[id];
            out[i] = PlayerView(id, st.power, st.tagColor, heldSeconds[season][id], bonusUntil[id], lastRaidAt[id]);
        }
    }

    function domainSeparator() external view returns (bytes32) {
        return _domainSeparatorV4();
    }

    // ---------------------------------------------------------------- internal

    function _take(Hex storage h, uint16 tokenId, uint256 fortifyCarry) private {
        uint256 cap = _fortifyCap(tokenId);
        h.tokenId = tokenId;
        h.claimed = true;
        h.refreshedAt = uint64(block.timestamp);
        h.heldSince = uint64(block.timestamp);
        h.settledAt = uint64(block.timestamp);
        h.fortify = uint32(fortifyCarry > cap ? cap : fortifyCarry);
    }

    function _startSeason(uint256 s) private {
        season = s;
        seasonStart = uint64(block.timestamp);
        seasonEnd = uint64(block.timestamp + SEASON_LENGTH);
        seasonStartOf[s] = seasonStart;
        seasonEndOf[s] = seasonEnd;
    }

    /// Time between settledAt and `to` that falls inside season `s`.
    function _overlap(Hex memory h, uint256 s, uint256 to) private view returns (uint256) {
        uint256 from = h.settledAt > seasonStartOf[s] ? h.settledAt : seasonStartOf[s];
        uint256 end = seasonEndOf[s];
        if (to > end) to = end;
        return to > from ? to - from : 0;
    }

    function _aliveTo(Hex memory h) private view returns (uint256) {
        uint256 aliveUntil = uint256(h.refreshedAt) + DECAY_PERIOD;
        return block.timestamp < aliveUntil ? block.timestamp : aliveUntil;
    }

    /// Credits time since settledAt to each season it overlaps, newest first, then moves settledAt up.
    function _settle(Hex storage h) private {
        Hex memory m = h;
        uint256 to = _aliveTo(m);
        if (to <= m.settledAt) return;
        for (uint256 s = season; s > 0 && seasonEndOf[s] > m.settledAt; s--) {
            uint256 secs = _overlap(m, s, to);
            if (secs > 0) heldSeconds[s][m.tokenId] += secs;
        }
        h.settledAt = uint64(to);
    }

    function _pageSize(uint256 total, uint256 offset, uint256 limit) private pure returns (uint256) {
        if (offset >= total) return 0;
        uint256 left = total - offset;
        return limit < left ? limit : left;
    }

    function _power(uint16 tokenId) private view returns (uint256 p) {
        p = stats[tokenId].power;
        if (bonusUntil[tokenId] > block.timestamp) p = (p * BONUS_BPS) / 10_000;
    }

    function _fortifyCap(uint16 tokenId) private view returns (uint256) {
        return (uint256(stats[tokenId].power) * FORTIFY_CAP_BPS) / 10_000;
    }

    function _requireOwner(uint16 tokenId) private view {
        if (chog.ownerOf(tokenId) != msg.sender) revert NotChogOwner();
    }

    function _requireStats(uint16 tokenId) private view {
        if (!stats[tokenId].set) revert StatsMissing();
    }
}
