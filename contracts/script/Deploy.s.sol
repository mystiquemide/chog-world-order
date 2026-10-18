// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Script, console} from "forge-std/Script.sol";
import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ChogWorldOrder} from "../src/ChogWorldOrder.sol";
import {MockChog} from "../src/mocks/MockChog.sol";
import {MockChog20} from "../src/mocks/MockChog20.sol";

/// Real game against Chog Genesis and $CHOG.
/// Env: CHOG_NFT, CHOG_TOKEN, CHECKIN_SIGNER, OWNER. The stats root is read from data/proofs.json.
contract Deploy is Script {
    function run() external virtual returns (ChogWorldOrder game) {
        bytes32 root = _root();
        vm.startBroadcast();
        game = new ChogWorldOrder(
            IERC721(vm.envAddress("CHOG_NFT")),
            IERC20(vm.envAddress("CHOG_TOKEN")),
            root,
            vm.envAddress("CHECKIN_SIGNER"),
            vm.envAddress("OWNER")
        );
        vm.stopBroadcast();
        console.log("ChogWorldOrder", address(game));
    }

    function _root() internal view returns (bytes32) {
        string memory json = vm.readFile(string.concat(vm.projectRoot(), "/../data/proofs.json"));
        return vm.parseJsonBytes32(json, ".root");
    }
}

/// Practice game against open-mint mocks. Mock token IDs line up with the real snapshot,
/// so practice Chogs reuse the real stats proofs.
/// Env: CHECKIN_SIGNER, OWNER.
contract DeployPractice is Deploy {
    function run() external override returns (ChogWorldOrder game) {
        bytes32 root = _root();
        vm.startBroadcast();
        MockChog nft = new MockChog(1969);
        MockChog20 token = new MockChog20();
        game = new ChogWorldOrder(
            IERC721(address(nft)), IERC20(address(token)), root, vm.envAddress("CHECKIN_SIGNER"), vm.envAddress("OWNER")
        );
        vm.stopBroadcast();
        console.log("MockChog", address(nft));
        console.log("MockChog20", address(token));
        console.log("PracticeWorldOrder", address(game));
    }
}

/// New practice game on top of mocks that are already deployed.
/// Env: PRACTICE_NFT, PRACTICE_TOKEN, CHECKIN_SIGNER, OWNER.
contract DeployPracticeGame is Deploy {
    function run() external override returns (ChogWorldOrder game) {
        bytes32 root = _root();
        vm.startBroadcast();
        game = new ChogWorldOrder(
            IERC721(vm.envAddress("PRACTICE_NFT")),
            IERC20(vm.envAddress("PRACTICE_TOKEN")),
            root,
            vm.envAddress("CHECKIN_SIGNER"),
            vm.envAddress("OWNER")
        );
        vm.stopBroadcast();
        console.log("PracticeWorldOrder", address(game));
    }
}
