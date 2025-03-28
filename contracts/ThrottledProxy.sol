// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";

/**
 * @title ThrottledProxy
 * @dev UUPS Upgradeable contract that manages the distribution of native and ERC20 tokens
 * with rate limiting (throttling) functionality.
 */
contract ThrottledProxy is
    Initializable,
    UUPSUpgradeable,
    OwnableUpgradeable,
    ReentrancyGuardUpgradeable
{
    // Mapping to track last claim time per address
    mapping(address => uint256) public lastClaimed;

    // Cooldown period in seconds
    uint256 public cooldownPeriod;

    // Amount to dispense for native token (in wei)
    uint256 public nativeTokenAmount;

    // Amount to dispense for ERC20 tokens
    mapping(address => uint256) public erc20DispenseAmounts;

    // List of supported ERC20 tokens
    address[] public supportedTokens;

    // Events
    event NativeTokenDispensed(address indexed recipient, uint256 amount);
    event ERC20Dispensed(
        address indexed token,
        address indexed recipient,
        uint256 amount
    );
    event TokenAdded(address indexed token, uint256 dispenseAmount);
    event CooldownUpdated(uint256 newPeriod);
    event NativeTokenAmountUpdated(uint256 newAmount);

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /**
     * @dev Initializes the contract with default values
     * @param initialOwner The address of the initial owner
     * @param _cooldownPeriod Initial cooldown period in seconds
     * @param _nativeTokenAmount Initial native token amount to dispense (in wei)
     */
    function initialize(
        address initialOwner,
        uint256 _cooldownPeriod,
        uint256 _nativeTokenAmount
    ) public initializer {
        __Ownable_init(initialOwner);
        __UUPSUpgradeable_init();
        __ReentrancyGuard_init();

        cooldownPeriod = _cooldownPeriod;
        nativeTokenAmount = _nativeTokenAmount;
    }

    /**
     * @dev Function to dispense native token
     * @notice Users can call this function to receive native tokens
     */
    function dispenseNativeToken() external nonReentrant {
        require(
            block.timestamp >= lastClaimed[msg.sender] + cooldownPeriod,
            "Cooldown period not elapsed"
        );
        require(
            address(this).balance >= nativeTokenAmount,
            "Insufficient funds in faucet"
        );

        lastClaimed[msg.sender] = block.timestamp;
        (bool success, ) = payable(msg.sender).call{value: nativeTokenAmount}(
            ""
        );
        require(success, "Native token transfer failed");

        emit NativeTokenDispensed(msg.sender, nativeTokenAmount);
    }

    /**
     * @dev Function to dispense ERC20 token
     * @param tokenAddress The address of the ERC20 token to dispense
     */
    function dispenseERC20Token(address tokenAddress) external nonReentrant {
        require(isTokenSupported(tokenAddress), "Token not supported");
        require(
            block.timestamp >= lastClaimed[msg.sender] + cooldownPeriod,
            "Cooldown period not elapsed"
        );

        uint256 amount = erc20DispenseAmounts[tokenAddress];
        require(amount > 0, "Dispense amount not set");

        IERC20 token = IERC20(tokenAddress);
        require(
            token.balanceOf(address(this)) >= amount,
            "Insufficient token balance in faucet"
        );

        lastClaimed[msg.sender] = block.timestamp;
        bool success = token.transfer(msg.sender, amount);
        require(success, "ERC20 transfer failed");

        emit ERC20Dispensed(tokenAddress, msg.sender, amount);
    }

    /**
     * @dev Add a supported token
     * @param tokenAddress The address of the ERC20 token to support
     * @param dispenseAmount The amount to dispense for this token
     */
    function addSupportedToken(
        address tokenAddress,
        uint256 dispenseAmount
    ) external onlyOwner {
        require(tokenAddress != address(0), "Invalid token address");
        require(dispenseAmount > 0, "Dispense amount must be greater than 0");

        if (!isTokenSupported(tokenAddress)) {
            supportedTokens.push(tokenAddress);
        }
        erc20DispenseAmounts[tokenAddress] = dispenseAmount;

        emit TokenAdded(tokenAddress, dispenseAmount);
    }

    /**
     * @dev Remove a supported token
     * @param tokenAddress The address of the ERC20 token to remove
     */
    function removeSupportedToken(address tokenAddress) external onlyOwner {
        require(isTokenSupported(tokenAddress), "Token not supported");

        for (uint i = 0; i < supportedTokens.length; i++) {
            if (supportedTokens[i] == tokenAddress) {
                // Replace with the last element and pop
                supportedTokens[i] = supportedTokens[
                    supportedTokens.length - 1
                ];
                supportedTokens.pop();
                break;
            }
        }

        // Reset the dispense amount
        erc20DispenseAmounts[tokenAddress] = 0;
    }

    /**
     * @dev Check if token is supported
     * @param tokenAddress The address of the ERC20 token to check
     * @return bool True if the token is supported, false otherwise
     */
    function isTokenSupported(address tokenAddress) public view returns (bool) {
        for (uint i = 0; i < supportedTokens.length; i++) {
            if (supportedTokens[i] == tokenAddress) {
                return true;
            }
        }
        return false;
    }

    /**
     * @dev Get all supported tokens
     * @return address[] Array of supported token addresses
     */
    function getAllSupportedTokens() external view returns (address[] memory) {
        return supportedTokens;
    }

    /**
     * @dev Update cooldown period
     * @param newPeriod New cooldown period in seconds
     */
    function setCooldownPeriod(uint256 newPeriod) external onlyOwner {
        cooldownPeriod = newPeriod;
        emit CooldownUpdated(newPeriod);
    }

    /**
     * @dev Update native token dispense amount
     * @param newAmount New native token amount to dispense (in wei)
     */
    function setNativeTokenAmount(uint256 newAmount) external onlyOwner {
        nativeTokenAmount = newAmount;
        emit NativeTokenAmountUpdated(newAmount);
    }

    /**
     * @dev Withdraw native tokens (owner only)
     * @param amount Amount of native tokens to withdraw
     */
    function withdrawNativeToken(uint256 amount) external onlyOwner {
        require(address(this).balance >= amount, "Insufficient balance");
        (bool success, ) = payable(owner()).call{value: amount}("");
        require(success, "Native token withdrawal failed");
    }

    /**
     * @dev Withdraw ERC20 tokens (owner only)
     * @param tokenAddress Address of the ERC20 token to withdraw
     * @param amount Amount of ERC20 tokens to withdraw
     */
    function withdrawERC20(
        address tokenAddress,
        uint256 amount
    ) external onlyOwner {
        IERC20 token = IERC20(tokenAddress);
        require(
            token.balanceOf(address(this)) >= amount,
            "Insufficient token balance"
        );
        bool success = token.transfer(owner(), amount);
        require(success, "ERC20 withdrawal failed");
    }

    /**
     * @dev UUPS upgrade authorization
     * @param newImplementation Address of the new implementation
     */
    function _authorizeUpgrade(
        address newImplementation
    ) internal override onlyOwner {}

    /**
     * @dev Function to receive ETH
     */
    receive() external payable {}
}
