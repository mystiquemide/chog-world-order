// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ChogWorldOrder} from "../src/ChogWorldOrder.sol";
import {MockChog} from "../src/mocks/MockChog.sol";
import {MockChog20} from "../src/mocks/MockChog20.sol";

contract ChogWorldOrderTest is Test {
    ChogWorldOrder game;
    MockChog nft;
    MockChog20 token;

    address owner = makeAddr("owner");
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");
    uint256 signerKey = 0xA11CE;
    address signer;

    // Valid H3 resolution 6 cells: Lagos, New York, London.
    uint64 constant LAGOS = 0x86589c987ffffff;
    uint64 constant NYC = 0x862a1072fffffff;
    uint64 constant LONDON = 0x86195da4fffffff;

    uint16 constant A1 = 1; // alice, power 100
    uint16 constant B1 = 2; // bob, power 100
    uint16 constant A2 = 3; // alice, power 200
    uint16 constant B2 = 4; // bob, power 60

    uint16[4] powers = [100, 100, 200, 60];
    uint8[4] colors = [0, 1, 2, 3];
    bytes32[4] leaves;

    function setUp() public {
        vm.warp(1_000_000);
        signer = vm.addr(signerKey);
        nft = new MockChog(100);
        token = new MockChog20();

        vm.prank(alice);
        nft.mint(); // 1
        vm.prank(bob);
        nft.mint(); // 2
        vm.prank(alice);
        nft.mint(); // 3
        vm.prank(bob);
        nft.mint(); // 4

        for (uint16 i = 0; i < 4; i++) {
            leaves[i] = _leaf(i + 1, powers[i], colors[i]);
        }
        game = new ChogWorldOrder(IERC721(address(nft)), IERC20(address(token)), _root(), signer, owner);

        for (uint16 i = 0; i < 4; i++) {
            game.registerStats(i + 1, powers[i], colors[i], _proof(i));
        }
    }

    // ---------------------------------------------------------------- merkle helpers

    function _leaf(uint16 id, uint16 power, uint8 color) internal pure returns (bytes32) {
        return keccak256(bytes.concat(keccak256(abi.encode(id, power, color))));
    }

    function _hashPair(bytes32 a, bytes32 b) internal pure returns (bytes32) {
        return a < b ? keccak256(abi.encode(a, b)) : keccak256(abi.encode(b, a));
    }

    function _root() internal view returns (bytes32) {
        return _hashPair(_hashPair(leaves[0], leaves[1]), _hashPair(leaves[2], leaves[3]));
    }

    function _proof(uint256 i) internal view returns (bytes32[] memory p) {
        p = new bytes32[](2);
        p[0] = leaves[i ^ 1];
        p[1] = i < 2 ? _hashPair(leaves[2], leaves[3]) : _hashPair(leaves[0], leaves[1]);
    }

    // ---------------------------------------------------------------- game helpers

    function _claim(address who, uint16 id, uint64 hexId) internal {
        vm.prank(who);
        game.claim(id, hexId);
    }

    /// Commits a raid and resolves it with a forced seed so the roll is known.
    function _raid(address who, uint16 attacker, uint64 hexId, bool forceWin) internal returns (bool won) {
        vm.prank(who);
        game.commitRaid(attacker, hexId);
        uint256 commitBlock = block.number;
        uint256 seedBlock = commitBlock + game.RAID_DELAY();
        vm.roll(seedBlock + 1);

        uint256 attack = game.powerOf(attacker);
        (uint16 defender,,,,,) = game.hexes(hexId);
        uint256 defense = game.strengthOf(hexId);
        if (game.bonusUntil(defender) > block.timestamp) defense = defense * 12_500 / 10_000;
        for (uint256 s = 1; s < 500; s++) {
            bytes32 seed = keccak256(abi.encode(s));
            uint256 roll = uint256(keccak256(abi.encode(seed, attacker, hexId))) % (attack + defense);
            if ((roll < attack) == forceWin) {
                vm.setBlockhash(seedBlock, seed);
                break;
            }
        }
        vm.recordLogs();
        game.resolveRaid(attacker);
        (uint16 holder,,,,,) = game.hexes(hexId);
        won = holder == attacker;
    }

    function _sign(uint16 id, uint64 hexId, uint64 expiry, uint256 nonce) internal view returns (bytes memory) {
        bytes32 structHash = keccak256(
            abi.encode(
                keccak256("Checkin(uint16 tokenId,uint64 hexId,uint64 expiry,uint256 nonce)"), id, hexId, expiry, nonce
            )
        );
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", game.domainSeparator(), structHash));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(signerKey, digest);
        return abi.encodePacked(r, s, v);
    }

    // ---------------------------------------------------------------- stats

    function test_StatsRegistered() public view {
        (uint16 power, uint8 color, bool set) = game.stats(A2);
        assertEq(power, 200);
        assertEq(color, 2);
        assertTrue(set);
    }

    function test_RevertWhen_StatsRegisteredTwice() public {
        vm.expectRevert(ChogWorldOrder.StatsAlreadySet.selector);
        game.registerStats(A1, 100, 0, _proof(0));
    }

    function test_RevertWhen_BadProof() public {
        ChogWorldOrder fresh = new ChogWorldOrder(IERC721(address(nft)), IERC20(address(token)), _root(), signer, owner);
        vm.expectRevert(ChogWorldOrder.InvalidProof.selector);
        fresh.registerStats(A1, 999, 0, _proof(0));
        vm.expectRevert(ChogWorldOrder.InvalidProof.selector);
        fresh.registerStats(A1, 100, 0, _proof(1));
    }

    function test_RevertWhen_ClaimWithoutStats() public {
        ChogWorldOrder fresh = new ChogWorldOrder(IERC721(address(nft)), IERC20(address(token)), _root(), signer, owner);
        vm.prank(alice);
        vm.expectRevert(ChogWorldOrder.StatsMissing.selector);
        fresh.claim(A1, LAGOS);
    }

    function test_MulticallRegisterAndClaim() public {
        ChogWorldOrder fresh = new ChogWorldOrder(IERC721(address(nft)), IERC20(address(token)), _root(), signer, owner);
        bytes[] memory calls = new bytes[](2);
        calls[0] = abi.encodeCall(ChogWorldOrder.registerStats, (A1, 100, 0, _proof(0)));
        calls[1] = abi.encodeCall(ChogWorldOrder.claim, (A1, LAGOS));
        vm.prank(alice);
        fresh.multicall(calls);
        (uint16 holder, bool claimed,,,,) = fresh.hexes(LAGOS);
        assertTrue(claimed);
        assertEq(holder, A1);
    }

    // ---------------------------------------------------------------- claim and ownership

    function test_Claim() public {
        _claim(alice, A1, LAGOS);
        (uint16 holder, bool claimed, uint64 refreshedAt,, uint64 heldSince,) = game.hexes(LAGOS);
        assertEq(holder, A1);
        assertTrue(claimed);
        assertEq(refreshedAt, block.timestamp);
        assertEq(heldSince, block.timestamp);
        assertEq(game.strengthOf(LAGOS), 100);
    }

    function test_RevertWhen_ClaimNotOwner() public {
        vm.prank(bob);
        vm.expectRevert(ChogWorldOrder.NotChogOwner.selector);
        game.claim(A1, LAGOS);
    }

    function test_RevertWhen_ClaimInvalidHex() public {
        vm.startPrank(alice);
        vm.expectRevert(ChogWorldOrder.InvalidHex.selector);
        game.claim(A1, 12345);
        vm.expectRevert(ChogWorldOrder.InvalidHex.selector);
        game.claim(A1, 0x87589c986ffffff); // resolution 7
        vm.stopPrank();
    }

    function test_RevertWhen_ClaimHeldHex() public {
        _claim(alice, A1, LAGOS);
        vm.prank(bob);
        vm.expectRevert(ChogWorldOrder.HexHeld.selector);
        game.claim(B1, LAGOS);
    }

    function test_RevertWhen_ClaimCooldown() public {
        _claim(alice, A1, LAGOS);
        vm.prank(alice);
        vm.expectRevert(ChogWorldOrder.Cooldown.selector);
        game.claim(A1, NYC);
        vm.warp(block.timestamp + 1 minutes);
        _claim(alice, A1, NYC);
    }

    function test_TransferKeepsTurf() public {
        _claim(alice, A1, LAGOS);
        vm.prank(alice);
        nft.transferFrom(alice, bob, A1);

        (uint16 holder,,,,,) = game.hexes(LAGOS);
        assertEq(holder, A1);

        vm.warp(block.timestamp + 2 hours);
        vm.prank(alice);
        vm.expectRevert(ChogWorldOrder.NotChogOwner.selector);
        game.refresh(A1, LAGOS);
        vm.prank(bob);
        game.refresh(A1, LAGOS);
    }

    // ---------------------------------------------------------------- decay

    function test_DecayMath() public {
        _claim(alice, A1, LAGOS);
        assertEq(game.strengthOf(LAGOS), 100);
        vm.warp(block.timestamp + 36 hours);
        assertEq(game.strengthOf(LAGOS), 50);
        vm.warp(block.timestamp + 18 hours);
        assertEq(game.strengthOf(LAGOS), 25);
        vm.warp(block.timestamp + 18 hours);
        assertEq(game.strengthOf(LAGOS), 0);
    }

    function test_RefreshResetsDecay() public {
        _claim(alice, A1, LAGOS);
        vm.warp(block.timestamp + 36 hours);
        vm.prank(alice);
        game.refresh(A1, LAGOS);
        assertEq(game.strengthOf(LAGOS), 100);
    }

    function test_RevertWhen_RefreshCooldown() public {
        _claim(alice, A1, LAGOS);
        vm.prank(alice);
        vm.expectRevert(ChogWorldOrder.Cooldown.selector);
        game.refresh(A1, LAGOS);
    }

    function test_RevertWhen_RefreshAbandoned() public {
        _claim(alice, A1, LAGOS);
        vm.warp(block.timestamp + 72 hours);
        vm.prank(alice);
        vm.expectRevert(ChogWorldOrder.HexAbandoned.selector);
        game.refresh(A1, LAGOS);
    }

    function test_AbandonedHexCanBeClaimed() public {
        _claim(alice, A1, LAGOS);
        vm.warp(block.timestamp + 72 hours);
        _claim(bob, B1, LAGOS);
        (uint16 holder,,,,,) = game.hexes(LAGOS);
        assertEq(holder, B1);
        // Alice earned 72 hours, not the time after it faded.
        assertEq(game.pointsOf(A1), 72);
    }

    // ---------------------------------------------------------------- lists

    function test_PlayersListedOnRegister() public view {
        assertEq(game.playerCount(), 4);
        ChogWorldOrder.PlayerView[] memory ps = game.getPlayers(0, 10);
        assertEq(ps.length, 4);
        assertEq(ps[2].tokenId, 3);
        assertEq(ps[2].power, 200);
        assertEq(ps[2].tagColor, 2);
    }

    function test_HexListedOnceAcrossTakeovers() public {
        _claim(alice, A1, LAGOS);
        assertEq(game.hexCount(), 1);
        vm.warp(block.timestamp + 72 hours);
        _claim(bob, B1, LAGOS);
        vm.warp(block.timestamp + 1 minutes);
        _claim(bob, B1, NYC);
        assertTrue(_raid(alice, A1, NYC, true));
        assertEq(game.hexCount(), 2);

        ChogWorldOrder.HexView[] memory hs = game.getHexes(0, 10);
        assertEq(hs[0].hexId, LAGOS);
        assertEq(hs[0].tokenId, B1);
        assertEq(hs[1].hexId, NYC);
        assertEq(hs[1].tokenId, A1);
        assertEq(hs[1].strength, game.strengthOf(NYC));
    }

    function test_ConstructorRejectsZeroAddresses() public {
        vm.expectRevert(ChogWorldOrder.ZeroAddress.selector);
        new ChogWorldOrder(IERC721(address(0)), IERC20(address(token)), _root(), signer, owner);
        vm.expectRevert(ChogWorldOrder.ZeroAddress.selector);
        new ChogWorldOrder(IERC721(address(nft)), IERC20(address(0)), _root(), signer, owner);
        vm.expectRevert(ChogWorldOrder.ZeroAddress.selector);
        new ChogWorldOrder(IERC721(address(nft)), IERC20(address(token)), _root(), address(0), owner);
    }

    function test_PagingClamps() public {
        _claim(alice, A1, LAGOS);
        _claim(bob, B1, NYC);
        vm.warp(block.timestamp + 1 minutes);
        _claim(alice, A1, LONDON);
        assertEq(game.getHexes(1, 10).length, 2);
        assertEq(game.getHexes(1, 1)[0].hexId, NYC);
        assertEq(game.getHexes(3, 10).length, 0);
        assertEq(game.getPlayers(10, 10).length, 0);
    }

    function test_PlayerViewSettledSeconds() public {
        _claim(alice, A1, LAGOS);
        vm.warp(block.timestamp + 72 hours);
        _claim(bob, B1, LAGOS);
        assertEq(game.getPlayers(0, 1)[0].settledSeconds, 72 hours);
    }

    // ---------------------------------------------------------------- raids

    function test_RaidWin() public {
        _claim(bob, B1, LAGOS);
        assertTrue(_raid(alice, A1, LAGOS, true));
        (uint16 holder,, uint64 refreshedAt,, uint64 heldSince,) = game.hexes(LAGOS);
        assertEq(holder, A1);
        assertEq(refreshedAt, block.timestamp);
        assertEq(heldSince, block.timestamp);
    }

    function test_RaidLoss() public {
        _claim(bob, B1, LAGOS);
        assertFalse(_raid(alice, A1, LAGOS, false));
        (uint16 holder,,,,,) = game.hexes(LAGOS);
        assertEq(holder, B1);
        (, uint64 commitBlock,,,) = game.pendingRaid(A1);
        assertEq(commitBlock, 0);
    }

    function test_RaidWinSettlesDefenderPoints() public {
        _claim(bob, B1, LAGOS);
        vm.warp(block.timestamp + 5 hours);
        _raid(alice, A1, LAGOS, true);
        assertEq(game.pointsOf(B1), 5);
    }

    function test_RaidWinHalvesFortify() public {
        _claim(bob, B1, LAGOS);
        token.faucet();
        vm.startPrank(bob);
        token.faucet();
        token.approve(address(game), type(uint256).max);
        game.fortify(B1, LAGOS, 5_000 ether); // 50 strength, the cap for power 100
        vm.stopPrank();
        _raid(alice, A1, LAGOS, true);
        (,,, uint32 fortify,,) = game.hexes(LAGOS);
        assertEq(fortify, 25);
    }

    function test_RaidExpiredIsLoss() public {
        _claim(bob, B1, LAGOS);
        vm.prank(alice);
        game.commitRaid(A1, LAGOS);
        vm.roll(block.number + 2 + 257);
        vm.expectEmit(true, true, true, true);
        emit ChogWorldOrder.RaidResolved(A1, LAGOS, B1, false, true, 0, 0);
        game.resolveRaid(A1);
        (uint16 holder,,,,,) = game.hexes(LAGOS);
        assertEq(holder, B1);
    }

    function test_RevertWhen_ResolveTooEarly() public {
        _claim(bob, B1, LAGOS);
        vm.prank(alice);
        game.commitRaid(A1, LAGOS);
        vm.roll(block.number + 2);
        vm.expectRevert(ChogWorldOrder.TooEarly.selector);
        game.resolveRaid(A1);
    }

    function test_RevertWhen_DoubleResolve() public {
        _claim(bob, B1, LAGOS);
        _raid(alice, A1, LAGOS, false);
        vm.expectRevert(ChogWorldOrder.NoRaid.selector);
        game.resolveRaid(A1);
    }

    function test_RevertWhen_SelfRaid() public {
        _claim(alice, A1, LAGOS);
        vm.startPrank(alice);
        vm.expectRevert(ChogWorldOrder.OwnHex.selector);
        game.commitRaid(A1, LAGOS);
        vm.expectRevert(ChogWorldOrder.OwnHex.selector);
        game.commitRaid(A2, LAGOS);
        vm.stopPrank();
    }

    function test_RevertWhen_RaidCooldown() public {
        _claim(bob, B1, LAGOS);
        _claim(bob, B2, NYC);
        _raid(alice, A1, LAGOS, false);
        vm.prank(alice);
        vm.expectRevert(ChogWorldOrder.Cooldown.selector);
        game.commitRaid(A1, NYC);
        vm.warp(block.timestamp + 10 minutes);
        vm.prank(alice);
        game.commitRaid(A1, NYC);
    }

    function test_RevertWhen_RaidPending() public {
        _claim(bob, B1, LAGOS);
        _claim(bob, B2, NYC);
        vm.prank(alice);
        game.commitRaid(A1, LAGOS);
        vm.warp(block.timestamp + 10 minutes);
        vm.prank(alice);
        vm.expectRevert(ChogWorldOrder.RaidPending.selector);
        game.commitRaid(A1, NYC);
    }

    function test_RevertWhen_RaidUnclaimedOrAbandoned() public {
        vm.prank(alice);
        vm.expectRevert(ChogWorldOrder.NotHolder.selector);
        game.commitRaid(A1, LAGOS);
        _claim(bob, B1, LAGOS);
        vm.warp(block.timestamp + 72 hours);
        vm.prank(alice);
        vm.expectRevert(ChogWorldOrder.HexAbandoned.selector);
        game.commitRaid(A1, LAGOS);
    }

    function test_RaidOddsUseDecayedStrength() public {
        _claim(bob, B1, LAGOS);
        vm.warp(block.timestamp + 36 hours);
        vm.prank(alice);
        game.commitRaid(A2, LAGOS);
        vm.roll(block.number + 3);
        vm.expectEmit(true, true, true, true);
        emit ChogWorldOrder.RaidResolved(A2, LAGOS, B1, _wouldWin(A2, LAGOS, 200, 50), false, 200, 50);
        game.resolveRaid(A2);
    }

    function _wouldWin(uint16 attacker, uint64 hexId, uint256 a, uint256 d) internal view returns (bool) {
        bytes32 seed = blockhash(block.number - 1);
        return uint256(keccak256(abi.encode(seed, attacker, hexId))) % (a + d) < a;
    }

    function test_RaidVoidWhenSameWalletHoldsDefender() public {
        _claim(bob, B1, LAGOS);
        vm.prank(alice);
        game.commitRaid(A1, LAGOS);
        vm.prank(bob);
        nft.transferFrom(bob, alice, B1);
        vm.roll(block.number + 3);
        game.resolveRaid(A1);
        (uint16 holder,,,,,) = game.hexes(LAGOS);
        assertEq(holder, B1);
    }

    function test_RaidOddsFixedAtCommit() public {
        _claim(bob, B1, LAGOS);
        _claim(alice, A1, NYC);
        vm.prank(alice);
        game.commitRaid(A1, LAGOS);
        uint64 expiry = uint64(block.timestamp + 1 hours);
        bytes memory sig = _sign(A1, NYC, expiry, 1);
        vm.prank(alice);
        game.checkin(A1, NYC, expiry, 1, sig);
        assertEq(game.powerOf(A1), 125);
        vm.roll(block.number + 3);
        vm.expectEmit(true, true, true, true);
        emit ChogWorldOrder.RaidResolved(A1, LAGOS, B1, _wouldWin(A1, LAGOS, 100, 100), false, 100, 100);
        game.resolveRaid(A1);
    }

    function test_RaidVoidWhenDistrictChangesHands() public {
        _claim(bob, B1, LAGOS);
        vm.prank(alice);
        game.commitRaid(A1, LAGOS);
        vm.warp(block.timestamp + 72 hours);
        _claim(bob, B2, LAGOS);
        vm.roll(block.number + 3);
        vm.expectEmit(true, true, true, true);
        emit ChogWorldOrder.RaidResolved(A1, LAGOS, B2, false, false, 100, 100);
        game.resolveRaid(A1);
        (uint16 holder,,,,,) = game.hexes(LAGOS);
        assertEq(holder, B2);
    }

    // ---------------------------------------------------------------- fortify

    function test_FortifyCapAndCost() public {
        _claim(bob, B1, LAGOS);
        vm.startPrank(bob);
        token.faucet();
        token.approve(address(game), type(uint256).max);
        game.fortify(B1, LAGOS, 3_050 ether); // 30 strength, dust not taken
        assertEq(token.balanceOf(address(game)), 3_000 ether);
        game.fortify(B1, LAGOS, 5_000 ether); // only 20 more fits under the cap of 50
        assertEq(token.balanceOf(address(game)), 5_000 ether);
        vm.expectRevert(ChogWorldOrder.NothingToFortify.selector);
        game.fortify(B1, LAGOS, 1_000 ether);
        vm.stopPrank();
        assertEq(game.strengthOf(LAGOS), 150);
    }

    function test_RevertWhen_FortifyNotHolder() public {
        _claim(bob, B1, LAGOS);
        vm.startPrank(alice);
        token.faucet();
        token.approve(address(game), type(uint256).max);
        vm.expectRevert(ChogWorldOrder.NotHolder.selector);
        game.fortify(A1, LAGOS, 1_000 ether);
        vm.stopPrank();
    }

    function test_FortifyReentrancyGuarded() public {
        ReentrantToken evil = new ReentrantToken();
        ChogWorldOrder g = new ChogWorldOrder(IERC721(address(nft)), IERC20(address(evil)), _root(), signer, owner);
        g.registerStats(B1, 100, 1, _proof(1));
        vm.prank(bob);
        g.claim(B1, LAGOS);
        evil.arm(g, B1, LAGOS);
        vm.prank(bob);
        vm.expectRevert();
        g.fortify(B1, LAGOS, 1_000 ether);
    }

    // ---------------------------------------------------------------- check-in

    function test_Checkin() public {
        _claim(alice, A1, LAGOS);
        uint64 expiry = uint64(block.timestamp + 10 minutes);
        bytes memory sig = _sign(A1, LAGOS, expiry, 1);
        vm.prank(alice);
        game.checkin(A1, LAGOS, expiry, 1, sig);
        assertEq(game.bonusUntil(A1), block.timestamp + 24 hours);
        assertEq(game.powerOf(A1), 125);
    }

    function test_RevertWhen_CheckinReplay() public {
        _claim(alice, A1, LAGOS);
        uint64 expiry = uint64(block.timestamp + 10 minutes);
        bytes memory sig = _sign(A1, LAGOS, expiry, 1);
        vm.startPrank(alice);
        game.checkin(A1, LAGOS, expiry, 1, sig);
        vm.expectRevert(ChogWorldOrder.CheckinUsed.selector);
        game.checkin(A1, LAGOS, expiry, 1, sig);
        // A fresh nonce for the same district on the same day is also rejected.
        bytes memory sig2 = _sign(A1, LAGOS, expiry, 2);
        vm.expectRevert(ChogWorldOrder.CheckinUsed.selector);
        game.checkin(A1, LAGOS, expiry, 2, sig2);
        vm.stopPrank();
    }

    function test_RevertWhen_CheckinWrongHex() public {
        _claim(alice, A1, NYC);
        uint64 expiry = uint64(block.timestamp + 10 minutes);
        bytes memory sig = _sign(A1, LAGOS, expiry, 1);
        vm.prank(alice);
        vm.expectRevert(ChogWorldOrder.BadSignature.selector);
        game.checkin(A1, NYC, expiry, 1, sig);
    }

    function test_RevertWhen_CheckinExpired() public {
        _claim(alice, A1, LAGOS);
        uint64 expiry = uint64(block.timestamp + 10 minutes);
        bytes memory sig = _sign(A1, LAGOS, expiry, 1);
        vm.warp(expiry + 1);
        vm.prank(alice);
        vm.expectRevert(ChogWorldOrder.CheckinExpired.selector);
        game.checkin(A1, LAGOS, expiry, 1, sig);
    }

    function test_RevertWhen_CheckinWrongSigner() public {
        _claim(alice, A1, LAGOS);
        uint64 expiry = uint64(block.timestamp + 10 minutes);
        bytes32 structHash = keccak256(
            abi.encode(
                keccak256("Checkin(uint16 tokenId,uint64 hexId,uint64 expiry,uint256 nonce)"), A1, LAGOS, expiry, 1
            )
        );
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", game.domainSeparator(), structHash));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(0xB0B, digest);
        vm.prank(alice);
        vm.expectRevert(ChogWorldOrder.BadSignature.selector);
        game.checkin(A1, LAGOS, expiry, 1, abi.encodePacked(r, s, v));
    }

    // ---------------------------------------------------------------- seasons and admin

    function test_SeasonRollover() public {
        vm.expectRevert(ChogWorldOrder.WrongPhase.selector);
        game.endSeason();
        vm.warp(game.seasonEnd());
        game.endSeason();
        assertEq(game.season(), 2);
    }

    function test_PointsSplitAcrossSeasons() public {
        vm.warp(game.seasonEnd() - 10 hours);
        _claim(bob, B1, LAGOS);
        vm.warp(game.seasonEnd() + 1 hours);
        game.endSeason();
        vm.warp(block.timestamp + 3 hours);
        assertEq(game.pendingSeconds(LAGOS), 3 hours);
        assertEq(game.pendingSecondsIn(LAGOS, 1), 10 hours);
        _raid(alice, A1, LAGOS, true);
        assertEq(game.heldSeconds(1, B1), 10 hours);
        assertEq(game.heldSeconds(2, B1), 3 hours);
        uint256[] memory s1 = game.getSeasonSeconds(1, 0, 10);
        assertEq(s1[1], 10 hours);
    }

    function test_SettleIsPermissionlessAndNotDoubleCounted() public {
        _claim(bob, B1, LAGOS);
        vm.warp(block.timestamp + 5 hours);
        uint64[] memory ids = new uint64[](2);
        ids[0] = LAGOS;
        ids[1] = NYC;
        vm.prank(makeAddr("carol"));
        game.settle(ids);
        game.settle(ids);
        assertEq(game.heldSeconds(1, B1), 5 hours);
        assertEq(game.pendingSeconds(LAGOS), 0);
        vm.warp(block.timestamp + 2 hours);
        _raid(alice, A1, LAGOS, true);
        assertEq(game.heldSeconds(1, B1), 7 hours);
    }

    function test_SettleSkipsFadedTimeAndEmptySeasons() public {
        _claim(bob, B1, LAGOS);
        vm.warp(game.seasonEnd());
        game.endSeason();
        vm.warp(game.seasonEnd());
        game.endSeason();
        uint64[] memory ids = new uint64[](1);
        ids[0] = LAGOS;
        game.settle(ids);
        assertEq(game.heldSeconds(1, B1), 72 hours);
        assertEq(game.heldSeconds(2, B1), 0);
        assertEq(game.heldSeconds(3, B1), 0);
    }

    function test_PointsStopAtSeasonEnd() public {
        vm.warp(game.seasonEnd() - 10 hours);
        _claim(bob, B1, LAGOS);
        vm.warp(block.timestamp + 15 hours);
        assertEq(game.pendingSeconds(LAGOS), 10 hours);
        _raid(alice, A1, LAGOS, true);
        assertEq(game.heldSeconds(1, B1), 10 hours);
    }

    function _seasonWithWinners() internal {
        _claim(bob, B1, LAGOS);
        vm.warp(block.timestamp + 1 hours);
        _claim(alice, A1, NYC);
        vm.warp(block.timestamp + 1 hours);
        vm.startPrank(bob);
        game.refresh(B1, LAGOS);
        token.faucet();
        token.approve(address(game), type(uint256).max);
        game.fortify(B1, LAGOS, 5_000 ether);
        vm.stopPrank();
        vm.warp(game.seasonEnd());
        game.endSeason();
        uint64[] memory ids = new uint64[](2);
        ids[0] = LAGOS;
        ids[1] = NYC;
        game.settle(ids);
    }

    function test_PayWinnersSplitsPool() public {
        _seasonWithWinners();
        uint256 pool = token.balanceOf(address(game));
        uint256 bobBefore = token.balanceOf(bob);
        vm.prank(owner);
        game.payWinners([B1, A1, uint16(0)]);
        assertEq(token.balanceOf(bob) - bobBefore, pool / 2);
        assertEq(token.balanceOf(alice), pool * 3 / 10);
        assertEq(token.balanceOf(address(game)), pool / 5);
        assertTrue(game.seasonPaid(1));

        vm.prank(owner);
        vm.expectRevert(ChogWorldOrder.WrongPhase.selector);
        game.payWinners([B1, A1, uint16(0)]);
    }

    function test_RevertWhen_PayWinnersOutOfOrder() public {
        _seasonWithWinners();
        vm.startPrank(owner);
        vm.expectRevert(ChogWorldOrder.BadWinners.selector);
        game.payWinners([A1, B1, uint16(0)]);
        vm.expectRevert(ChogWorldOrder.BadWinners.selector);
        game.payWinners([B1, B1, uint16(0)]);
        vm.expectRevert(ChogWorldOrder.BadWinners.selector);
        game.payWinners([B1, B2, uint16(0)]);
        vm.expectRevert(ChogWorldOrder.BadWinners.selector);
        game.payWinners([B1, uint16(0), A1]);
        vm.stopPrank();
    }

    function test_PayWinnersOnlyOwnerAndWindow() public {
        _claim(bob, B1, LAGOS);
        vm.prank(owner);
        vm.expectRevert(ChogWorldOrder.WrongPhase.selector);
        game.payWinners([B1, uint16(0), uint16(0)]);

        vm.warp(game.seasonEnd());
        game.endSeason();
        uint64[] memory ids = new uint64[](1);
        ids[0] = LAGOS;
        game.settle(ids);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        game.payWinners([B1, uint16(0), uint16(0)]);

        vm.warp(block.timestamp + 3 days + 1);
        vm.prank(owner);
        vm.expectRevert(ChogWorldOrder.WrongPhase.selector);
        game.payWinners([B1, uint16(0), uint16(0)]);
    }

    function test_RevertWhen_CheckinNotHolder() public {
        _claim(bob, B1, LAGOS);
        uint64 expiry = uint64(block.timestamp + 10 minutes);
        bytes memory sig = _sign(A1, LAGOS, expiry, 1);
        vm.prank(alice);
        vm.expectRevert(ChogWorldOrder.NotHolder.selector);
        game.checkin(A1, LAGOS, expiry, 1, sig);
    }

    function test_RevertWhen_CheckinFaded() public {
        _claim(alice, A1, LAGOS);
        vm.warp(block.timestamp + 72 hours);
        uint64 expiry = uint64(block.timestamp + 10 minutes);
        bytes memory sig = _sign(A1, LAGOS, expiry, 1);
        vm.prank(alice);
        vm.expectRevert(ChogWorldOrder.HexAbandoned.selector);
        game.checkin(A1, LAGOS, expiry, 1, sig);
    }

    function test_PauseBlocksWrites() public {
        vm.prank(owner);
        game.pause();
        vm.startPrank(alice);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        game.claim(A1, LAGOS);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        game.commitRaid(A1, LAGOS);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        game.refresh(A1, LAGOS);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        game.fortify(A1, LAGOS, 1);
        vm.stopPrank();
        vm.prank(owner);
        game.unpause();
        _claim(alice, A1, LAGOS);
    }

    function test_RevertWhen_PauseNotOwner() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        game.pause();
    }

    // ---------------------------------------------------------------- fuzz

    function testFuzz_ValidHexAcceptsRes6Cells(uint64 baseCell, uint64 digits) public view {
        baseCell = baseCell % 122;
        uint64 id = (uint64(1) << 59) | (uint64(6) << 52) | (baseCell << 45);
        uint64 d = digits & ((uint64(1) << 18) - 1); // 6 digits x 3 bits
        id |= d << 27;
        id |= (uint64(1) << 27) - 1; // unused digits are all 7
        assertTrue(game.isValidHex(id));
    }

    function testFuzz_StrengthNeverExceedsFull(uint32 elapsed) public {
        _claim(alice, A2, LAGOS);
        vm.warp(block.timestamp + elapsed);
        assertLe(game.strengthOf(LAGOS), 200);
    }
}

/// @dev Token that tries to re-enter fortify from transferFrom.
contract ReentrantToken {
    ChogWorldOrder target;
    uint16 id;
    uint64 hexId;

    function arm(ChogWorldOrder t, uint16 i, uint64 h) external {
        target = t;
        id = i;
        hexId = h;
    }

    function transferFrom(address, address, uint256) external returns (bool) {
        target.fortify(id, hexId, 1_000 ether);
        return true;
    }
}
