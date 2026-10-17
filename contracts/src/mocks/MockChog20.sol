// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @notice Practice-only $CHOG with a public faucet. Worthless by design.
contract MockChog20 is ERC20 {
    uint256 public constant FAUCET_AMOUNT = 10_000 ether;

    constructor() ERC20("Practice CHOG", "PCHOG20") {}

    function faucet() external {
        _mint(msg.sender, FAUCET_AMOUNT);
    }
}
