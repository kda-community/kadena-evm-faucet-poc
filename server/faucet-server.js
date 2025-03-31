require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { ethers } = require('ethers');
const fs = require('fs');
const path = require('path');

// Create Express app
const app = express();
app.use(cors());
app.use(express.json());

// Configure provider - when testing locally, connect to chaibweb node
const provider = new ethers.JsonRpcProvider(process.env.RPC_URL || 'http://127.0.0.1:8545/chain/0');

// Get private key from env or use hardhat default account
const PRIVATE_KEY = process.env.FAUCET_PRIVATE_KEY || '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
const faucetWallet = new ethers.Wallet(PRIVATE_KEY, provider);

// Track last request time by address
const lastRequestTime = {};
const lastTokenRequestTime = {};
const COOLDOWN_PERIOD = 24 * 60 * 60 * 1000; // 24 hours in milliseconds
const DEFAULT_AMOUNT = '0.1'; // ETH amount to send
const DEFAULT_TOKEN_AMOUNT = '100'; // Token amount to send

// Load the MockERC20 token contract
// We'll set this once the server starts
let tokenContract;

// Simple logging middleware
app.use((req, res, next) => {
    console.log(`${new Date().toISOString()} - ${req.method} ${req.url}`);
    next();
});

// Endpoint to request funds
app.post('/request-funds', async (req, res) => {
    try {
        const { address } = req.body;

        // Validate address
        if (!address || !ethers.isAddress(address)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid Ethereum address'
            });
        }

        // Check rate limiting
        const now = Date.now();
        if (lastRequestTime[address] && (now - lastRequestTime[address] < COOLDOWN_PERIOD)) {
            const timeLeft = Math.ceil((lastRequestTime[address] + COOLDOWN_PERIOD - now) / (60 * 1000));
            return res.status(429).json({
                success: false,
                message: `Rate limit exceeded. Try again in ${timeLeft} minutes.`
            });
        }

        // Get faucet balance to ensure sufficient funds
        const balance = await provider.getBalance(faucetWallet.address);
        const sendAmount = ethers.parseEther(DEFAULT_AMOUNT);

        if (balance < sendAmount) {
            return res.status(500).json({
                success: false,
                message: 'Faucet has insufficient funds'
            });
        }

        // Send transaction
        const tx = await faucetWallet.sendTransaction({
            to: address,
            value: sendAmount
        });

        console.log(`Sent ${DEFAULT_AMOUNT} ETH to ${address} in transaction ${tx.hash}`);

        // Update rate limiting
        lastRequestTime[address] = now;

        return res.json({
            success: true,
            transaction: tx.hash,
            amount: DEFAULT_AMOUNT,
            message: `Successfully sent ${DEFAULT_AMOUNT} ETH to ${address}`
        });
    } catch (error) {
        console.error('Error in request-funds:', error);
        return res.status(500).json({
            success: false,
            message: `Server error: ${error.message}`
        });
    }
});

// Endpoint to check faucet status
app.get('/status', async (req, res) => {
    try {
        const balance = await provider.getBalance(faucetWallet.address);
        const address = faucetWallet.address;

        // Add token balance if available
        let tokenInfo = null;
        if (tokenContract) {
            try {
                const tokenBalance = await tokenContract.balanceOf(faucetWallet.address);
                const symbol = await tokenContract.symbol();
                const decimals = await tokenContract.decimals();
                const tokenAddress = await tokenContract.getAddress();

                tokenInfo = {
                    address: tokenAddress,
                    symbol: symbol,
                    balance: ethers.formatUnits(tokenBalance, decimals),
                    decimals: Number(decimals) // Convert BigInt to Number
                };
            } catch (tokenError) {
                console.error('Error fetching token info:', tokenError);
            }
        } 

        console.log(`Faucet status: ${ethers.formatEther(balance)} ETH available at ${address}`);


        return res.json({
            success: true,
            address: address,
            balance: ethers.formatEther(balance),
            token: tokenInfo
        });
    } catch (error) {
        console.error('Error in status:', error);
        return res.status(500).json({
            success: false,
            message: `Server error: ${error.message}`
        });
    }
});

// Endpoint to request ERC20 tokens
app.post('/request-tokens', async (req, res) => {
    try {
        const { address, amount } = req.body;
        const tokenAmount = amount || DEFAULT_TOKEN_AMOUNT;

        // Validate address
        if (!address || !ethers.isAddress(address)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid Ethereum address'
            });
        }

        // Check if token contract is initialized
        if (!tokenContract) {
            return res.status(500).json({
                success: false,
                message: 'Token contract not initialized'
            });
        }

        // Check rate limiting
        const now = Date.now();
        if (lastTokenRequestTime[address] && (now - lastTokenRequestTime[address] < COOLDOWN_PERIOD)) {
            const timeLeft = Math.ceil((lastTokenRequestTime[address] + COOLDOWN_PERIOD - now) / (60 * 1000));
            return res.status(429).json({
                success: false,
                message: `Rate limit exceeded. Try again in ${timeLeft} minutes.`
            });
        }

        // Send tokens
        const tokenDecimals = await tokenContract.decimals();
        const tokenSymbol = await tokenContract.symbol();
        const parsedAmount = ethers.parseUnits(tokenAmount, tokenDecimals);

        const tx = await tokenContract.transfer(address, parsedAmount);
        await tx.wait();

        console.log(`Sent ${tokenAmount} ${tokenSymbol} to ${address} in transaction ${tx.hash}`);

        // Update rate limiting
        lastTokenRequestTime[address] = now;

        return res.json({
            success: true,
            transaction: tx.hash,
            amount: tokenAmount,
            token: tokenSymbol,
            message: `Successfully sent ${tokenAmount} ${tokenSymbol} to ${address}`
        });
    } catch (error) {
        console.error('Error in request-tokens:', error);
        return res.status(500).json({
            success: false,
            message: `Server error: ${error.message}`
        });
    }
});

// Simple health check endpoint
app.get('/', (req, res) => {
    res.json({ status: 'Faucet server running' });
});

// Function to initialize the token contract
async function initializeTokenContract() {
    try {

        // Check for token address
        const TOKEN_ADDRESS = process.env.TOKEN_ADDRESS;

        if (!TOKEN_ADDRESS) {
            const error = new Error('TOKEN_ADDRESS environment variable is required but not set');
            console.error('ERROR:', error.message);
            console.error('Please set TOKEN_ADDRESS in your .env file to the address of your ERC20 token.');
            throw error; // This will stop execution and prevent the server from continuing
        }

        console.log(`Connecting to token at address: ${TOKEN_ADDRESS}`);

        // Read the ABI from a file
        const abiPath = path.join(__dirname, '../client/erc20-abi.json');

        if (!fs.existsSync(abiPath)) {
            const error = new Error(`ERC20 ABI file not found at: ${abiPath}`);
            console.error('ERROR:', error.message);
            throw error;
        }

        const abi = JSON.parse(fs.readFileSync(abiPath, 'utf8'));
        console.log('Successfully loaded ERC20 ABI from file');

        // Initialize the contract with the provided address
        tokenContract = new ethers.Contract(TOKEN_ADDRESS, abi, faucetWallet)

        // Get token details to verify connection
        try {
            const symbol = await tokenContract.symbol();
            const tokenBalance = await tokenContract.balanceOf(faucetWallet.address);
            const decimals = await tokenContract.decimals();

            console.log(`Token initialized: ${symbol}`);
            console.log(`Faucet token balance: ${ethers.formatUnits(tokenBalance, decimals)} ${symbol}`);

            return tokenContract;
        } catch (error) {
            console.error('Failed to connect to token contract. Please verify the TOKEN_ADDRESS is correct.');
            console.error(error);
            return null;
        }
    } catch (error) {
        console.error('Failed to initialize token contract:', error);
        return null;
    }
}

// Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, async () => {
    console.log(`Faucet server running on port ${PORT}`);
    console.log(`Faucet address: ${faucetWallet.address}`);

    // Initialize the token contract after the server starts
    await initializeTokenContract();
});