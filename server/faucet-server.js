require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { ethers } = require('ethers');

// Create Express app
const app = express();
app.use(cors());
app.use(express.json());

// Configure provider - when testing locally, connect to Hardhat node
//const provider = new ethers.providers.JsonRpcProvider(process.env.RPC_URL || 'http://localhost:8545');
/*
const provider = new ethers.JsonRpcProvider(process.env.RPC_URL || 'http://localhost:8545', undefined, {
    staticNetwork: true
    });
    */
const provider = new ethers.JsonRpcProvider(process.env.RPC_URL || 'http://localhost:854');

console.log("Using provider: provider", provider);

// Get private key from env or use hardhat default account
const PRIVATE_KEY = process.env.FAUCET_PRIVATE_KEY || '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
const wallet = new ethers.Wallet(PRIVATE_KEY, provider);

// Track last request time by address
const lastRequestTime = {};
const COOLDOWN_PERIOD = 24 * 60 * 60 * 1000; // 24 hours in milliseconds
const DEFAULT_AMOUNT = '0.1'; // ETH amount to send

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
    const balance = await provider.getBalance(wallet.address);
    console.log(`Faucet balance: ${ethers.formatEther(balance)} ETH`);
    console.log(`Requested amount: ${DEFAULT_AMOUNT} ETH`);
    console.log(`Address: ${address}`);
    console.log(`Address balance: ${ethers.formatEther(await provider.getBalance(address))} ETH`);
    const sendAmount = ethers.parseEther(DEFAULT_AMOUNT);
    
    if (balance < sendAmount) {
      return res.status(500).json({ 
        success: false, 
        message: 'Faucet has insufficient funds' 
      });
    }
    
    // Send transaction
    const tx = await wallet.sendTransaction({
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
   
    const walletAddress = wallet.address;
    const balance =  await provider.getBalance(walletAddress);
    
    return res.json({
      success: true,
      address: walletAddress,
      balance: ethers.formatEther(balance),
      network: (await provider.getNetwork()).name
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

// Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Faucet server running on port ${PORT}`);
  console.log(`Faucet address: ${wallet.address}`);
});