# Kadena Chainweb EVM Faucet POC

This POC demonstrates a faucet dApp that dispenses native token without the need for a gas relay. The key is that there must be a faucet address that has test KDA and can make a call to the ThrottledFaucet smart contract. The important thing is that the faucet address makes the smart contract call and pays the gas, not the address that is receiving the KDA. The `deploy-faucet.js` script deploys the ThrottledFaucet contract and grants the ADMIN_ROLE to the deployer address. This address can configure the faucet and withdraw native tokens. The script also grants the FAUCET_ROLE to the faucet wallet address so that it is the only address that can call the `dispenseNativeToken` function.

This version of the POC does not include ERC20 functionality because it is not currently included in the `ThrottledFaucet` contract. If can be added if it we want to add functionality for dispensing ERC20 test tokens from `ThrottledFaucet`.

To configure the faucet wallet's private key, copy `.env.example` to `.env`. This is the address that will call the `ThrottledFaucet` smart contract. In this POC, it is also the address that funds each instance of `ThrottledFaucet` on each Chainweb EVM Chain. Since the contract deployer and faucet address should now be different, The default value is the private key for the Hardhat account 19 and will work for running locally. The deployer is Account 0, as is the norm when using hardhat.

The original version of the POC did not include a smart contract. The faucet address transferred KDA directly to the recipeient address from within a simple dApp built using a basic HTML page with an ExpressJS server as the backend. The `server/faucet-server.js` backend kept track of the last time each address requested tokens using a hash table. However, it turns out that the Kadena Developer Tools, the frontend into which this functionality will be built, does not have a statefull backend. It was therefor necessary to create a smart contract to keep track of each recipient's request times.
This POC is not meant to dictate what the frontend should look like or how the backend should be coded. It is mainly to demonstrate to those who aren't familiar with Ethereum and ethers.js how to interact with an EVM blockchain for the purposes of building the faucet. Also note that the` @kadena/hardhat-chainweb`has been installed so that this hardhat project can be used to run against the Hardhat version of Chainweb EVM.

To run this POC

- Clone this repo
- Run `npm install`
- Run `cp .env.example .env`
- Start Chainweb by running `npx hardhat node`. You should see Chainweb chains 0 and 1 start up
- Deploy the ThrotlledFaucet contract to all Chainweb chains by running the following command in a separate terminal: `npx hardhat run scripts/deploy-faucet.js --chainweb localhost`. You should see (among other things) this written to the terminal:

```
...
Faucet contract deployed at 0x5FbDB2315678afecb367f032d93F642f64180aa3 on chain 0
Faucet contract deployed at 0x5FbDB2315678afecb367f032d93F642f64180aa3 on chain 1

```

`0x5FbDB2315678afecb367f032d93F642f64180aa3` is the address of the deployed ThrottledFaucet. It should be configured as the `FAUCET_CONTRACT_ADDRESS` in the .env file. The default value is `0x5FbDB2315678afecb367f032d93F642f64180aa3`. If a different address is displayed in the terminal, you will need to update this value in the .env file.

- In the same terminal, run `node server/faucet-server.js` to start the express server and run the simple faucet backend.
- In a third terminal, run `open client/faucet-client.html` to open the simple frontend.

You can use the address for any of the accounts you see in the terminal you started Chainweb in (except Account 0 - this is the deployer account or Account 19 - this is the faucet wallet account). Examples are `0x70997970C51812dc3A010C7d01b50e0d17dc79C8` and `0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC`. Paste an address into the Chainweb EVM Address input field and click "Request Funds". This submits a request to the `/request-funds` endpoint in `server/faucet-server.js`. This is the code that demonstrates how to use ethers.js to call the smart contract function that will transfer the native token to the user's address.  There is simple time delay throttling built into the `dispenseNativeToken` function, but of course the frontend developer can decide toalso  use other technicques to protect the faucet from being drained.
