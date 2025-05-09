// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuardTransient} from "@openzeppelin/contracts/utils/ReentrancyGuardTransient.sol";

/**
 * @title ThrottledFaucet
 * @dev Faucet contract that dispenses native tokens to users
 * @dev Implements a cooldown period to prevent abuse
 * @dev Uses OpenZeppelin's AccessControl for role-based access control
 * @dev Uses OpenZeppelin's Pausable for emergency stop functionality
 * @dev Uses OpenZeppelin's ReentrancyGuardTransient to prevent reentrancy attacks
 * with rate limiting (throttling) functionality.
 */
contract ThrottledFaucet is AccessControl, Pausable, ReentrancyGuardTransient {
    // Constants for bounds
    uint256 public constant MIN_COOLDOWN = 1 hours;
    uint256 public constant MAX_COOLDOWN = 7 days;
    uint256 public constant MIN_NATIVE_AMOUNT = 0.01 ether;
    uint256 public constant MAX_NATIVE_AMOUNT = 20 ether;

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
    event CooldownPeriodUpdated(address indexed executedBy, uint256 oldPeriod, uint256 newPeriod);
    event NativeTokenAmountUpdated(
        address indexed executedBy,
        uint256 oldAmount,
        uint256 newAmount
    );
    event NativeTokenReceived(address indexed sender, uint256 amount);
    event NativeTokenWithdrawn(address indexed executedBy, uint256 amount);

    // Errors
    error InvalidRecipient(address recipient);
    error InvalidZeroValue(uint256 value);
    error InvalidSameValue(uint256 oldValue, uint256 newValue);
    error InvalidCooldownRange(uint256 period, uint256 min, uint256 max);
    error InvalidNativeAmountRange(uint256 amount, uint256 min, uint256 max);
    error InsufficientNativeTokenBalance(uint256 balance, uint256 nativeTokenAmount);
    error TransferNativeTokenFailed(address recipient, uint256 amount);
    error CooldownPeriodNotElapsed(address recipient, uint256 lastClaimed, uint256 cooldownPeriod);
    error InsufficientWithdrawalBalance(uint256 balance, uint256 withdrawalAmount);
    error WithdrawalFailed(address recipient, uint256 amount);

    /**
     * @notice Constructor to initialize the contract with a cooldown period and native token amount
     * @dev Sets the admin role to the deployer
     * @dev Reverts if the cooldown period is not within the specified range
     * @dev Reverts if the native token amount is not within the specified range
     * @param initialCooldownPeriod Cooldown period in seconds
     * @param initialTokenAmount Amount of native tokens to dispense (in wei)
     */
    constructor(uint256 initialCooldownPeriod, uint256 initialTokenAmount) {
        require(
            initialCooldownPeriod >= MIN_COOLDOWN && initialCooldownPeriod <= MAX_COOLDOWN,
            InvalidCooldownRange(initialCooldownPeriod, MIN_COOLDOWN, MAX_COOLDOWN)
        );
        require(
            initialTokenAmount >= MIN_NATIVE_AMOUNT && initialTokenAmount <= MAX_NATIVE_AMOUNT,
            InvalidNativeAmountRange(initialTokenAmount, MIN_NATIVE_AMOUNT, MAX_NATIVE_AMOUNT)
        );
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        cooldownPeriod = initialCooldownPeriod;
        nativeTokenAmount = initialTokenAmount;
    }

    /**
     * @notice Receives ETH
     * @dev reverts if the value is zero
     * @dev Emits a NativeTokenReceived event upon successful transfer
     */
    receive() external payable {
        require(msg.value > 0, InvalidZeroValue(msg.value));
        emit NativeTokenReceived(msg.sender, msg.value);
    }

    /**
     * @notice Pauses the contract
     * @dev Uses onlyRole modifier to restrict access to the ADMIN_ROLE
     */
    function pause() external onlyRole(ADMIN_ROLE) {
        _pause();
    }

    /**
     * @notice Unpauses the contract
     * @dev Uses onlyRole modifier to restrict access to the ADMIN_ROLE
     */
    function unpause() external onlyRole(ADMIN_ROLE) {
        _unpause();
    }

    /**
     * @notice Dispenses native token to the specified recipient
     * @dev Uses onlyRole modifier to restrict access to the FAUCET_ROLE
     * @dev Uses nonReentrant modifier to prevent reentrancy attacks
     * @dev Uses whenNotPaused modifier to ensure the contract is not paused
     * @dev Checks if the cooldown period has elapsed since the last claim
     * @dev Transfers the specified amount of native tokens to the recipient
     * @dev Reverts if the recipient address is zero
     * @dev Reverts if the cooldown period has not elapsed or if the contract has insufficient funds
     * @dev Reverts if the transfer fails
     * @dev Emits a NativeTokenDispensed event upon successful transfer
     * @param recipient Address to receive the native tokens
     */
    function dispenseNativeToken(
        address recipient
    ) external whenNotPaused onlyRole(FAUCET_ROLE) nonReentrant {
        require(recipient != address(0), InvalidRecipient(recipient));
        uint256 lastClaimedTime = lastClaimed[recipient];
        require(
            block.timestamp >= lastClaimedTime + cooldownPeriod,
            CooldownPeriodNotElapsed(recipient, lastClaimedTime, cooldownPeriod)
        );

        require(
            address(this).balance >= nativeTokenAmount,
            InsufficientNativeTokenBalance(address(this).balance, nativeTokenAmount)
        );

        lastClaimed[recipient] = block.timestamp;
        (bool success, ) = payable(recipient).call{value: nativeTokenAmount}("");
        require(success, TransferNativeTokenFailed(recipient, nativeTokenAmount));

        emit NativeTokenDispensed(msg.sender, recipient, nativeTokenAmount);
    }

    /**
     * @notice Updates the cooldown period
     * @dev Uses onlyRole modifier to restrict access to the ADMIN_ROLE
     * @dev Reverts if the new period is not within the specified range
     * @dev Reverts if the new period is the same as the old period
     * @dev Emits a CooldownPeriodUpdated event upon successful update
     * @param newPeriod New cooldown period in seconds
     */
    function setCooldownPeriod(uint256 newPeriod) external onlyRole(ADMIN_ROLE) {
        require(
            newPeriod >= MIN_COOLDOWN && newPeriod <= MAX_COOLDOWN,
            InvalidCooldownRange(newPeriod, MIN_COOLDOWN, MAX_COOLDOWN)
        );
        uint256 oldPeriod = cooldownPeriod;
        require(newPeriod != oldPeriod, InvalidSameValue(oldPeriod, newPeriod));

        cooldownPeriod = newPeriod;
        emit CooldownPeriodUpdated(msg.sender, oldPeriod, newPeriod);
    }

    /**
     * @notice Updates native token dispense amount
     * @dev Uses onlyRole modifier to restrict access to the ADMIN_ROLE
     * @dev Reverts if the new amount is not within the specified range
     * @dev Reverts if the new amount is the same as the old amount
     * @dev Emits a NativeTokenAmountUpdated event upon successful update
     * @param newAmount New native token amount to dispense (in wei)
     */
    function setNativeTokenAmount(uint256 newAmount) external onlyRole(ADMIN_ROLE) {
        require(
            newAmount >= MIN_NATIVE_AMOUNT && newAmount <= MAX_NATIVE_AMOUNT,
            InvalidNativeAmountRange(newAmount, MIN_NATIVE_AMOUNT, MAX_NATIVE_AMOUNT)
        );
        uint256 oldAmount = nativeTokenAmount;
        require(newAmount != oldAmount, InvalidSameValue(oldAmount, newAmount));

        nativeTokenAmount = newAmount;
        emit NativeTokenAmountUpdated(msg.sender, oldAmount, newAmount);
    }

    /**
     * @notice Withdraws native tokens to caller address
     * @dev Uses onlyRole modifier to restrict access to the ADMIN_ROLE
     * @dev Reverts if the amount is zero
     * @dev Reverts if the contract has insufficient balance
     * @dev Reverts if the transfer fails
     * @param amount Amount of native tokens to withdraw
     */
    function withdrawNativeToken(uint256 amount) external onlyRole(ADMIN_ROLE) {
        require(amount > 0, InvalidZeroValue(amount));
        require(
            address(this).balance >= amount,
            InsufficientWithdrawalBalance(address(this).balance, amount)
        );
        (bool success, ) = payable(msg.sender).call{value: amount}("");
        require(success, WithdrawalFailed(msg.sender, amount));
        emit NativeTokenWithdrawn(msg.sender, amount);
    }
}
