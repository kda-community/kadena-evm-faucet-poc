// scripts/deploy-faucet.js
const fs = require('fs');
const path = require('path');
const { chainweb, ethers, network } = require('hardhat');

async function main() {
    console.log(`Deploying ThrottledFaucet`);
    const provider = ethers.provider;
    console.log(`Provider: ${provider}`);
    const PRIVATE_KEY = process.env.FAUCET_PRIVATE_KEY || '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
    const faucetWallet = new ethers.Wallet(PRIVATE_KEY, provider);

    console.log("network", network);

    // Check if the wallet is connected
    if (!faucetWallet) {
        console.error('Failed to connect to the wallet');
        return;
    }
    console.log(`Faucet wallet address: ${faucetWallet.address}`);

    const faucetWalletBalance = await provider.getBalance(faucetWallet.address);
    console.log(`Faucet wallet balance: ${ethers.formatEther(faucetWalletBalance)} KDA`);

    // Get the signer address to use as the owner
    const [deployer] = await ethers.getSigners();
    console.log(`Deployer address: ${deployer.address}`);

    // Define constructor arguments
    const cooldownPeriod = 86400; // 24 hours in seconds
    const nativeTokenAmount = ethers.parseEther("0.01"); // 0.01 native tokens

    // Create directories if they don't exist
    const deploymentDir = path.join(__dirname, '../contracts/deployments');
    fs.mkdirSync(deploymentDir, { recursive: true });
    console.log(`Deployment directory: ${deploymentDir}`);

    // Get the chain IDs for fund calculation
    const chainIds = await chainweb.getChainIds();
    const chainCount = chainIds.length;
    console.log(`Deploying to ${chainCount} chains: ${chainIds.join(', ')}`);


    // Deploy to each chain using runOverChains
    const deployments = await chainweb.runOverChains(async (chainId) => {
        console.log(`\n==== Deploying to chain ${chainId} ====`);

        try {
            // Get the contract factory
            const ThrottledFaucet = await ethers.getContractFactory("ThrottledFaucet");

            // Deploy the contract
            console.log(`Deploying contract on chain ${chainId}...`);
            const deployTx = await ThrottledFaucet.deploy(
                cooldownPeriod,
                nativeTokenAmount
            );

            // For ethers v6, we need to wait for the transaction to be mined
            const deployReceipt = await deployTx.deploymentTransaction().wait();
            console.log(`Deployment transaction confirmed: ${deployReceipt.hash}`);

            const faucetContract = deployTx;
            const contractAddress = await faucetContract.getAddress();
            console.log(`Contract deployed at ${contractAddress} on chain ${chainId}`);

            // Fund smart contract with native tokens
            try {
                // Calculate amount to send (half of the proportional balance per chain)
                const fundAmount = faucetWalletBalance / BigInt(chainCount * 2);
                console.log(`Funding contract with ${ethers.formatEther(fundAmount)} KDA`);

                const fundTx = await faucetWallet.sendTransaction({
                    to: contractAddress,
                    value: fundAmount
                });
                await fundTx.wait();
                console.log(`Funding transaction confirmed: ${fundTx.hash}`);

                const contractBalance = await provider.getBalance(contractAddress);
                console.log(`Contract balance now: ${ethers.formatEther(contractBalance)} KDA`);
            } catch (error) {
                console.error(`Error funding contract on chain ${chainId}: ${error.message}`);
            }



            // Create deployment JSON
            const deploymentData = {
                chain: chainId,
                address: contractAddress,
                deployer: deployer.address,
                params: {
                    cooldownPeriod,
                    nativeTokenAmount: nativeTokenAmount.toString()
                },
                deployedAt: new Date().toISOString()
            };

            // Create directory for this chain
            const networkDir = path.join(deploymentDir, network.name);
            fs.mkdirSync(networkDir, { recursive: true });

            // Write to file
            const filePath = path.join(networkDir, `ThrottledFaucet.json`);
            fs.writeFileSync(
                filePath,
                JSON.stringify(deploymentData, null, 2)
            );
            console.log(`Deployment data saved to ${filePath}`);
            console.log(`==== Finished deploying to chain ${chainId} ====\n`);

            // Return the deployment info for this chain
            return {
                chainId,
                address: contractAddress,
                contract: faucetContract
            };

        } catch (error) {
            console.error(`Error deploying to chain ${chainId}:`, error);
            return null;
        }
    });

    // Filter out any failed deployments
    const successfulDeployments = deployments.filter(d => d !== null);
    console.log(`Successfully deployed to ${successfulDeployments.length} chains`);

    console.log("Deployment process completed");
}

main()
    .then(() => process.exit(0))
    .catch(error => {
        console.error("Deployment failed:", error);
        process.exit(1);
    });