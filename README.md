# Kadena Chainweb EVM Faucet POC

This POC demonstrates a basic faucet that dispenses native token without the need for a gas relay. The key is that there must be a faucet address that contains test KDA that it can dispense directly without requiring a call to a smart contract funciton. To configure the faucet private key, copy `.env.example` to `.env`. The default value is the private key for the Hardhat account 0 and will work for running locally.

This POC also demonstrates how the same faucet could dispense ERC20 tokens. If we decide to have an ERC20 representation of KDA (WKDA), that token should be obtained by calling the `deposit` on the contract (yet to be built) from a wallet. The purpose of the POC is to show that other types of ERC20 tokens can be dispensed if necessary for the purposes of testing. For instance, we might decide at some point to dispense test tokens that can be used to test a bridge. I think we should start with a faucet that only dispenses native KDA.

This POC is not meant to dictate what the frontend should look like or how the backend should be coded. It is mainly to demonstrate to those who aren't familiar with Ethereum and ethers.js how to interact with an EVM blockchain for the purposes of building the faucet.  Also note that the` @kadena/hardhat-chainweb`has been installed so that this hardhat project can be used to run against the Hardhat version of Chainweb EVM.


To run this POC
* Clone this repo
* Run `npm install`
* Run `cp .env.example .env`
* Start Chainweb by running `npx hardhat node`. You should see Chainweb chains 0 and 1 start up
* Deploy the MockERC20.sol token to all Chainweb chains  by running the following command in a separate terminal: `npx hardhat run scripts/deploy.js --chainweb localhost`. You should see this written to the terminal:
```
0x5FbDB2315678afecb367f032d93F642f64180aa3 on 0
0x5FbDB2315678afecb367f032d93F642f64180aa3 on 1

```
 This is the address of the deployed ERC20 token. It should be configured as the `TOKEN_ADDRESS` in the .env file. The default value is `0x5FbDB2315678afecb367f032d93F642f64180aa3`. If a different address is displayed in the terminal, you will need to update this value in the .env file.

* In the same terminal, run `node server/faucet-server.js` to start the express server and run the simple faucet backend.
* In a third terminal, run `open client/faucet-client.html` to open the simple frontend.


You can use the address for any of the accounts you see in the terminal you started Chainweb in (except Account 0 - this is the faucet account). Examples are `0x70997970C51812dc3A010C7d01b50e0d17dc79C8` and `0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC`. Paste an address into the Chainweb EVM Address input field and click "Request Funds". This submits a request to the `/request-funds` endpoint in `server/faucet-server.js`. This is the code that demonstrates how to use ethers.js to send a transaction that will transfer native token from the faucet account to the user's account. There is simple time delay throttling built into this POC as an example, but of course the frontend developer can decide to use other technicques to protect the faucet from being drained.

Click on the ERC20 Token tab to see how ERC20 tokens can be minted to the user. Clicking `Request Tokens` submits a request to the `/request-tokens` endpoint in `server/faucet-server.js`. Again, this is only to demonstrate how ERC20 tokens other than WKDA could be minted from the same faucet. We should first focus on dispensing native KDA. WKDA (when the time comes) should be wrapped and unwrapped from within a wallet.



