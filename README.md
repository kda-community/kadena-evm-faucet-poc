# Kadena Chainweb EVM Faucet POC

This POC demonstrates a faucet dApp that dispenses native token without the need for a gas relay. The key is that there must be a faucet address that has test KDA and can make a call to the ThrottledFaucet smart contract. The important thing is that the faucet address makes the smart contract call and pays the gas, not the address that is receiving the KDA. The `deploy-faucet.js` script deploys the ThrottledFaucet contract and grants the ADMIN_ROLE to the deployer address. This address can configure the faucet and withdraw native tokens. The script also grants the FAUCET_ROLE to the faucet wallet address so that it is the only address that can call the `dispenseNativeToken` function.

This version of the POC does not include ERC20 functionality because it is not currently included in the `ThrottledFaucet` contract. If can be added if it we want to add functionality for dispensing ERC20 test tokens from `ThrottledFaucet`.

To configure the faucet wallet's private key, copy `.env.example` to `.env`. This is the address that will call the `ThrottledFaucet` smart contract. In this POC, it is also the address that funds each instance of `ThrottledFaucet` on each Chainweb EVM Chain. Since the contract deployer and faucet address should now be different, The default value is the private key for the Hardhat account 19 and will work for running locally. The deployer is Account 0, as is the norm when using hardhat.

The original version of the POC did not include a smart contract. The faucet address transferred KDA directly to the recipeient address from within a simple dApp built using a basic HTML page with an ExpressJS server as the backend. The `server/faucet-server.js` backend kept track of the last time each address requested tokens using a hash table. However, it turns out that the Kadena Developer Tools, the frontend into which this functionality will be built, does not have a statefull backend. It was therefor necessary to create a smart contract to keep track of each recipient's request times.
This POC is not meant to dictate what the frontend should look like or how the backend should be coded. It is mainly to demonstrate to those who aren't familiar with Ethereum and ethers.js how to interact with an EVM blockchain for the purposes of building the faucet. Also note that the` @kadena/hardhat-chainweb`has been installed so that this hardhat project can be used to run against the Hardhat version of Chainweb EVM.

## Architecture Evolution
1. **Original Version**: Simple direct token transfers
   - Used ethers.js for basic wallet-to-wallet transfers
   - Frontend: Basic HTML
   - Backend: Express server with in-memory request tracking and throttling

2. **Smart Contract Version**: Added role management
   - Moved request tracking to smart contract (`ThrottledFaucet`)
   - Added role-based access (ADMIN_ROLE, FAUCET_ROLE)
   - Maintained ethers.js implementation as reference
   - Cooldown period and number of tokens dispensed moved from deployment script to .env file. Note: 20 is used to match the existing Chainweb faucet, but this is a very large amount of native tokens for an EVM faucet to dispense.

3. **Next.js Version**: Alternative implementation using viem
   - Initial POC used ethers.js since it only needed simple wallet-to-wallet transfers
   - When smart contract interaction was needed, created new example using:
     - Next.js (common framework for web3 dApps)
     - viem (newer library often paired with Next.js)
   - Note on wagmi:
     - Often used alongside viem for wallet connections
     - Not needed here since faucet wallet handles all transactions
   - Shows how to:
     - Make contract calls without wallet connections
     - Handle contract errors properly
     - Manage web3 state with React hooks
     - Use TypeScript for type-safe contract interactions

## Contract Features
- Role-based access control
- Configurable throttling
- Native token dispensing
- Admin withdrawal capability
- (ERC20 functionality can be added if needed)

## Configuration
1. Clone this repo
2. Install dependencies:
```bash
npm install
```
3. Set up environment:
```bash
cp .env.example .env
```

## Running Locally
1. Start Chainweb:
```bash
npx hardhat node
```

2. Deploy contracts (in new terminal):
```bash
npx hardhat run scripts/deploy-faucet.js --chainweb localhost
```
Note the deployed address (default: `0x5FbDB2315678afecb367f032d93F642f64180aa3`)

3. Update `.env` or `nextjs-client/.env.local` if needed:
- Set `FAUCET_CONTRACT_ADDRESS`  or `NEXT_PUBLIC_FAUCET_CONTRACT_ADDRESS` to deployed address
- Default faucet wallet is Hardhat account 19
- Default deployer is Hardhat account 0

## Running the Examples

### Express + HTML Version
1. Start the server:
```bash
node server/faucet-server.js
```

2. Open the frontend:
```bash
open client/faucet-client.html
```

### Next.js Version
1. Navigate to Next.js client:
```bash
cd nextjs-client
```

2. Start development server:
```bash
npm run dev
```

## Testing
You can use any Hardhat test account except:
- Account 0 (deployer)
- Account 19 (faucet wallet)

Example addresses:
- `0x70997970C51812dc3A010C7d01b50e0d17dc79C8`
- `0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC`

## Security
The `dispenseNativeToken` function includes basic time-delay throttling. Frontend developers can implement additional protection measures as needed.

## Implementation Notes
- Uses `@kadena/hardhat-chainweb` for local Chainweb EVM development
- Smart contract maintains request history instead of backend
- Frontend examples show different approaches to web3 interaction
- For Next.js implementation details, see [`nextjs-client/README.md`](nextjs-client/README.md)