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

// Load the faucet contract
// We'll set this once the server starts
let faucetContract;
let nativeTokenAmount;
let cooldownPeriod;

// Configure provider - when testing locally, connect to chaibweb node. Each chainweb node has its own RPC URL
const provider = new ethers.JsonRpcProvider(process.env.RPC_URL || 'http://127.0.0.1:8545/chain/0');

// Get private key from env or use hardhat default account
const PRIVATE_KEY = process.env.FAUCET_PRIVATE_KEY || '0xdf57089febbacf7ba0bc227dafbffa9fc08a93fdc68e1e42411a14efcf23656e';
const faucetWallet = new ethers.Wallet(PRIVATE_KEY, provider);




// Simple logging middleware
app.use((req, res, next) => {
    console.log(`${new Date().toISOString()} - ${req.method} ${req.url}`);
    next();
});

// Endpoint to request funds
app.post('/request-funds', async (req, res) => {
    try {
        console.log('Received request-funds:', req.body);

        const { address } = req.body;
        const faucetContractAddress = await faucetContract.getAddress();
        console.log(`Faucet contract address: ${faucetContractAddress}`);

        // Validate recipient address
        if (!address || !ethers.isAddress(address)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid Ethereum address'
            });
        }

        // Role check
        const FAUCET_ROLE = await faucetContract.FAUCET_ROLE();
        if (!await faucetContract.hasRole(FAUCET_ROLE, faucetWallet.address)) {
            console.error(`Faucet wallet ${faucetWallet.address} missing FAUCET_ROLE`);
            return res.status(503).json({
                success: false,
                message: 'Faucet service temporarily unavailable'
            });
        }

        // Check contract balance
        const contractBalance = await provider.getBalance(faucetContractAddress);
        if (contractBalance < nativeTokenAmount) {
            console.log(`Contract balance: ${ethers.formatEther(contractBalance)} KDA`);
            return res.status(503).json({
                success: false,
                message: 'Faucet is out of funds'
            });
        }


        // Simulate the transaction first using staticCall

        try {
            console.log("Simulating transaction with staticCall");
            await faucetContract.connect(faucetWallet).dispenseNativeToken.staticCall(address);

        } catch (staticCallError) {
            const customError = decodeError(staticCallError);
            console.error('Static call failed:', {
                error: staticCallError,
                decoded: customError,
                contractBalance: ethers.formatEther(contractBalance),
                nativeTokenAmount: ethers.formatEther(await faucetContract.nativeTokenAmount())
            });

            let errorMessage = 'Transaction would fail: ';
            if (customError) {
                switch (customError.name) {
                    case 'InsufficientNativeTokenBalance(uint256,uint256)':
                        errorMessage += `Contract has insufficient balance`;
                        break;
                    case 'CooldownPeriodNotElapsed(address,uint256,uint256)':
                        errorMessage += `Cooldown period not elapsed`;
                        break;
                    case 'InvalidRecipient(address)':
                        errorMessage += `Invalid recipient address`;
                        break;
                    case `TransferNativeTokenFailed(address,uint256)`:
                        errorMessage += `Transfer failed`;
                        break;
                    default:
                        errorMessage += staticCallError.message;
                }
            } else {
                errorMessage += staticCallError.message;
            }

            return res.status(400).json({
                success: false,
                message: errorMessage,
                details: {
                    error: customError?.name || 'Unknown error',
                    balance: ethers.formatEther(contractBalance),
                    requiredAmount: ethers.formatEther(await faucetContract.nativeTokenAmount())
                }
            });
        }



        // If simulation succeeds, proceed with actual transaction
        console.log(`Simulation succeeded. Sending stransaction to dispense native token to ${address}`);
        const tx = await faucetContract.connect(faucetWallet).dispenseNativeToken(address);
        const receipt = await tx.wait();

        //const nativeTokenAmount = await faucetContract.nativeTokenAmount();

        console.log(`Sent ${nativeTokenAmount} KDA to ${address} in transaction ${tx.hash}`);

        return res.json({
            success: true,
            transaction: tx.hash,
            amount: ethers.formatEther(nativeTokenAmount),
            message: `Successfully sent ${ethers.formatEther(nativeTokenAmount)} KDA to ${address}`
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
        const balance = await provider.getBalance(await faucetContract.getAddress());
        const address = await faucetContract.getAddress();
        console.log(`Faucet address: ${address}`);

        let faucetInfo = null;
        if (faucetContract) {
            try {
                const nativeDispenseAmount = await faucetContract.nativeTokenAmount();
                const nativTokenBalance = await provider.getBalance(address);
                const cooldownPeriod = await faucetContract.cooldownPeriod();

                faucetInfo = {
                    address: address,
                    nativeDispenseAmount: nativeDispenseAmount.toString(),
                    balance: ethers.formatEther(balance),
                    cooldownPeriod: Number(cooldownPeriod),
                };
            } catch (faucetError) {
                console.error('Error fetching token info:', faucetError);
            }
        }

        console.log(`Faucet status: ${ethers.formatEther(balance)} KDA available at ${address}`);


        return res.json({
            success: true,
            address: address,
            balance: ethers.formatEther(balance),
            faucet: faucetInfo
        });
    } catch (error) {
        console.error('Error in status:', error);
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

// Function to initialize the faucet contract
async function initializeFaucetContract() {
    try {
        // Test provider connection first
        try {
            await provider.getNetwork();
        } catch (providerError) {
            console.error('Failed to connect to provider:', {
                error: providerError.message,
                provider: provider._getConnection().url 
            });
            throw new Error(`Provider connection failed: ${providerError.message}`);
        }

        // Check for token address
        const FAUCET_CONTRACT_ADDRESS = process.env.FAUCET_CONTRACT_ADDRESS;
        console.log('FAUCET_CONTRACT_ADDRESS:', FAUCET_CONTRACT_ADDRESS);

        if (!FAUCET_CONTRACT_ADDRESS) {
            const error = new Error('FAUCET_CONTRACT_ADDRESS environment variable is required but not set');
            console.error('ERROR:', error.message);
            console.error('Please set FAUCET_CONTRACT_ADDRESS in your .env file to the address of your ERC20 token.');
            throw error;
        }

        // Check if the faucet contract is deployed
        const code = await provider.getCode(FAUCET_CONTRACT_ADDRESS);
        if (code === '0x') {
            console.error('Faucet contract not deployed at the specified address');
            return null;
        }

        // Read the ABI from a file
        const abiPath = path.join(__dirname, '../client/faucet-abi.json');

        if (!fs.existsSync(abiPath)) {
            const error = new Error(`Faucet ABI file not found at: ${abiPath}`);
            console.error('ERROR:', error.message);
            throw error;
        }

        const abi = JSON.parse(fs.readFileSync(abiPath, 'utf8'));
        console.log('Successfully loaded Faucet ABI from file');

        // Initialize the contract with the provided address and ABI
        faucetContract = new ethers.Contract(FAUCET_CONTRACT_ADDRESS, abi, faucetWallet)

        console.log(`Connected to faucet at address: ${FAUCET_CONTRACT_ADDRESS}`);

        // Get faucet details to verify connection
        nativeTokenAmount = await faucetContract.nativeTokenAmount();
        cooldownPeriod = await faucetContract.cooldownPeriod();
        console.log(`Faucet initialized: ${ethers.formatEther(nativeTokenAmount)} KDA dispense amount, ${cooldownPeriod} seconds cooldown`);

        const network = await provider.getNetwork();

        console.log('Network details:', {
            chainId: network.chainId,
            provider: provider
        });

        // Test balance on both chains. Would need to loop through all chains in a real env
        const chain0Balance = await (new ethers.JsonRpcProvider('http://127.0.0.1:8545/chain/0'))
            .getBalance(await faucetContract.getAddress());
        const chain1Balance = await (new ethers.JsonRpcProvider('http://127.0.0.1:8545/chain/1'))
            .getBalance(await faucetContract.getAddress());

        console.log('Balance on chain 0:', ethers.formatEther(chain0Balance), 'KDA');
        console.log('Balance on chain 1:', ethers.formatEther(chain1Balance), 'KDA');

        return faucetContract;
    } catch (error) {
        console.error('Failed to initialize token contract:', error);
        return null;
    }
}

function decodeError(error) {
    try {
        // If it's a contract revert with decoded data, return it
        if (error.code === "CALL_EXCEPTION" && error.revert) {
            return {
                name: error.revert.name,
                args: error.revert.args
            };
        }

        // For all other errors, return standardized format with original error data
        return {
            name: error.code || 'UnknownError',
            message: error.message,
            data: error
        };
    } catch (e) {
        console.error('Error while decoding error:', e);
        return {
            name: 'UnknownError',
            message: e.message,
            data: error
        };
    }
}

function createGenericError(error) {
    return {
        name: 'UnknownError',
        message: error.message || 'An unknown error occurred',
        data: {
            code: error.code,
            reason: error.reason,
            message: error.message,
            stack: error.stack
        }
    };
}

// Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, async () => {
    console.log(`Faucet server running on port ${PORT}`);
    console.log(`Faucet wallet address: ${faucetWallet.address}`);

    // Initialize the faucet contract after the server starts
    await initializeFaucetContract();
});