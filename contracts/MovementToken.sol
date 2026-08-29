// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title MovementToken (MVT)
 * @notice The Movement DAO governance and utility token.
 */
contract MovementToken is ERC20, Ownable {
    uint8 private constant DECIMALS = 18;
    uint256 public constant INITIAL_SUPPLY = 3_000_000 * 10 ** DECIMALS; // 3 Million MVT

    constructor(
        string memory tokenName,
        string memory tokenSymbol,
        address initialRecipient
    ) ERC20(tokenName, tokenSymbol) Ownable(msg.sender) {
        address recipient = initialRecipient == address(0) ? msg.sender : initialRecipient;
        _mint(recipient, INITIAL_SUPPLY);
    }

    /**
     * @notice Mint additional tokens (only contract owner).
     */
    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
    }

    /**
     * @notice Burn caller tokens.
     */
    function burn(uint256 amount) external {
        _burn(msg.sender, amount);
    }
}
