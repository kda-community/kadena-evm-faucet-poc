// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ReentrancyGuardTransient} from "@openzeppelin/contracts/utils/ReentrancyGuardTransient.sol";

/**
 * @title ThrottledFaucet
 * @dev UUPS Upgradeable contract that manages the distribution of native and ERC20 tokens
 * with rate limiting (throttling) functionality.
 */
contract ThrottledFaucet is AccessControl, ReentrancyGuardTransient {
    // Role for setting configuring the faucet
    bytes32 public constant ADMIN_ROLE = keccak256("ADMIN_ROLE");

    // Role for dispensing and withdrawing tokens
    bytes32 public constant FAUCET_ROLE = keccak256("FAUCET_ROLE");

    // Mapping to track last claim time per address
    mapping(address => uint256) public lastClaimed;

    // Cooldown period in seconds
    uint256 public cooldownPeriod;

    // Amount to dispense for native token (in wei)
    uint256 public nativeTokenAmount;

    // Events
    event NativeTokenDispensed(
        address indexed executedBy,
        address indexed recipient,
        uint256 amount
    );
    event CooldownUpdated(
        address indexed executedBy,
        uint256 oldPeriod,
        uint256 newPeriod
    );
    event NativeTokenAmountUpdated(
        address indexed executedBy,
        uint256 oldAmount,
        uint256 newAmount
    );

    constructor(uint256 _cooldownPeriod, uint256 _nativeTokenAmount) {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        cooldownPeriod = _cooldownPeriod;
        nativeTokenAmount = _nativeTokenAmount;
    }

    /**
     * @dev Function to dispense native token
     * @notice Users can call this function to receive native tokens
     * @dev This function is called by an autorized address
     * @dev This function is rate-limited to prevent abuse
     * @dev The function checks if the cooldown period has elapsed since the last claim
     * @dev The function transfers the specified amount of native tokens to the recipient
     * @dev Emits a NativeTokenDispensed event upon successful transfer
     * @dev Reverts if the cooldown period has not elapsed or if the contract has insufficient funds
     * @dev Reverts if the transfer fails
     * @dev Uses nonReentrant modifier to prevent reentrancy attacks
     * @dev Uses onlyOwner modifier to restrict access to the contract owner
     * @param recipient Address to receive the native tokens
     */
    function dispenseNativeToken(
        address recipient
    ) external onlyRole(FAUCET_ROLE) nonReentrant {
        require(
            block.timestamp >= lastClaimed[recipient] + cooldownPeriod,
            "Cooldown period not elapsed"
        );
        require(
            address(this).balance >= nativeTokenAmount,
            "Insufficient funds in faucet"
        );

        lastClaimed[recipient] = block.timestamp;
        (bool success, ) = payable(recipient).call{value: nativeTokenAmount}(
            ""
        );
        require(success, "Native token transfer failed");

        emit NativeTokenDispensed(msg.sender, recipient, nativeTokenAmount);
    }

    /**
     * @dev Update cooldown period
     * @param newPeriod New cooldown period in seconds
     */
    function setCooldownPeriod(
        uint256 newPeriod
    ) external onlyRole(ADMIN_ROLE) {
        require(newPeriod > 0, "Cooldown period must be greater than 0");
        require(newPeriod != cooldownPeriod, "New period must be different");
        uint256 oldPeriod = cooldownPeriod;
        cooldownPeriod = newPeriod;
        emit CooldownUpdated(msg.sender, oldPeriod, newPeriod);
    }

    /**
     * @dev Update native token dispense amount
     * @param newAmount New native token amount to dispense (in wei)
     */
    function setNativeTokenAmount(
        uint256 newAmount
    ) external onlyRole(ADMIN_ROLE) {
        require(newAmount > 0, "Native token amount must be greater than 0");
        require(newAmount != nativeTokenAmount, "New amount must be different");
        uint256 oldAmount = nativeTokenAmount;
        nativeTokenAmount = newAmount;
        emit NativeTokenAmountUpdated(msg.sender, oldAmount, newAmount);
    }

    /**
     * @dev Withdraw native tokens (owner only)
     * @param amount Amount of native tokens to withdraw
     */
    function withdrawNativeToken(
        uint256 amount
    ) external onlyRole(FAUCET_ROLE) {
        require(address(this).balance >= amount, "Insufficient balance");
        (bool success, ) = payable(msg.sender).call{value: amount}("");
        require(success, "Native token withdrawal failed");
    }

    /**
     * @dev Function to receive ETH
     */
    receive() external payable {}
}
