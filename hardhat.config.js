require("@nomicfoundation/hardhat-toolbox");
require('@kadena/hardhat-chainweb');
require('dotenv').config();



/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: "0.8.28",
    settings: {
      optimizer: {
        enabled: true,
        runs: 1000,
      },
      evmVersion: "prague",
    },
  },
  chainweb: {
    hardhat: {
      chains: 2,
    },
     localhost: {
      type: 'external',
      chains: 2,
      chainIdOffset: 626000,
      externalHostUrl:
        "http://127.0.0.1:8545",
      
    },
  },
};
