// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";

/// @notice Practice-only Chog. Anyone can mint up to 3. Not the real Chog Genesis collection.
contract MockChog is ERC721 {
    uint256 public constant MAX_PER_WALLET = 3;
    uint16 public immutable maxSupply;
    uint16 public totalSupply;
    mapping(address => uint256) public minted;

    error SoldOut();
    error WalletLimit();

    constructor(uint16 maxSupply_) ERC721("Practice Chog", "PCHOG") {
        maxSupply = maxSupply_;
    }

    function mint() external returns (uint16 tokenId) {
        if (minted[msg.sender] >= MAX_PER_WALLET) revert WalletLimit();
        if (totalSupply >= maxSupply) revert SoldOut();
        minted[msg.sender] += 1;
        tokenId = ++totalSupply;
        _mint(msg.sender, tokenId);
    }
}
