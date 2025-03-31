// SPDX-License-Identifier: Unlicensed
pragma solidity 0.8.28;

//import { ERC20 } from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "hardhat/console.sol";

contract MockERC20NoInheritance  {
    constructor()  {
        console.log("MockERC20NoInheritance constructor");
    }

    function mint(address to, uint256 amount) pure external {
       console.log("minting %s tokens to %s", amount, to);
    }

    
}
