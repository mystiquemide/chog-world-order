// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";
import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ChogWorldOrder} from "../src/ChogWorldOrder.sol";

/// Checks the committed snapshot proofs against the contract's leaf encoding.
contract SnapshotTest is Test {
    ChogWorldOrder game;

    function _json() internal view returns (string memory) {
        return vm.readFile(string.concat(vm.projectRoot(), "/../data/proofs.json"));
    }

    function setUp() public {
        string memory json = _json();
        bytes32 root = vm.parseJsonBytes32(json, ".root");
        game = new ChogWorldOrder(IERC721(address(1)), IERC20(address(2)), root, address(3), address(this));
    }

    function _register(string memory json, uint16 id) internal {
        string memory key = string.concat(".proofs.", vm.toString(id));
        uint16 power = uint16(vm.parseJsonUint(json, string.concat(key, ".power")));
        uint8 color = uint8(vm.parseJsonUint(json, string.concat(key, ".tagColor")));
        bytes32[] memory proof = vm.parseJsonBytes32Array(json, string.concat(key, ".proof"));
        game.registerStats(id, power, color, proof);
        (uint16 p, uint8 c, bool set) = game.stats(id);
        assertEq(p, power);
        assertEq(c, color);
        assertTrue(set);
    }

    function test_SnapshotProofsVerify() public {
        uint16[6] memory ids = [uint16(1), 2, 561, 1002, 1968, 1969];
        string memory json = _json();
        for (uint256 i; i < ids.length; ++i) {
            _register(json, ids[i]);
        }
    }

    function test_RevertWhen_SnapshotPowerInflated() public {
        string memory json = _json();
        bytes32[] memory proof = vm.parseJsonBytes32Array(json, ".proofs.1.proof");
        uint8 color = uint8(vm.parseJsonUint(json, ".proofs.1.tagColor"));
        vm.expectRevert(ChogWorldOrder.InvalidProof.selector);
        game.registerStats(1, 999, color, proof);
    }
}
