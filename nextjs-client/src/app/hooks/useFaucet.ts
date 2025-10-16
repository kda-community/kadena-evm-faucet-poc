import {
  createPublicClient,
  createWalletClient,
  http,
  defineChain,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import {
  BaseError,
  ContractFunctionRevertedError,
  ContractFunctionExecutionError,
  formatEther,
  parseGwei,
} from "viem";
import { useState, useEffect } from "react";
import faucetABI from "../contracts/faucet-abi.json";

const FAUCET_CONTRACT_ADDRESS = process.env
  .NEXT_PUBLIC_FAUCET_CONTRACT_ADDRESS as `0x${string}`;
const FAUCET_PRIVATE_KEY = process.env
  .NEXT_PUBLIC_FAUCET_PRIVATE_KEY as `0x${string}`;
const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL as string;
const MAX_PRIORITY_FEE_CAP_GWEI =
  (process.env.NEXT_PUBLIC_MAX_PRIORITY_FEE_CAP_GWEI as string) ?? "0.000001"; // 1000 wei cap default

export function createChainwebChain(chainId: number, rpcUrl: string) {
  return defineChain({
    id: chainId,
    name: "Kadena Chainweb EVM",
    network: `kadena_${chainId}`,
    nativeCurrency: {
      decimals: 18,
      name: "KDA",
      symbol: "KDA",
    },
    rpcUrls: {
      default: { http: [rpcUrl] },
      public: { http: [rpcUrl] },
    },
  });
}

// Create chain instance
const chainwebEVMChain = createChainwebChain(626000, RPC_URL);

// Create the faucet account from private key
const account = privateKeyToAccount(FAUCET_PRIVATE_KEY);

// Create the public client for reading from the blockchain
const publicClient = createPublicClient({
  chain: chainwebEVMChain,
  transport: http(RPC_URL),
});

// Create the wallet client for writing to the blockchain
const walletClient = createWalletClient({
  account,
  chain: chainwebEVMChain,
  transport: http(RPC_URL),
});

const formatErrorMessage = (err: BaseError): string => {
  const revertError = err.walk(
    (err) => err instanceof ContractFunctionRevertedError
  );
  if (revertError instanceof ContractFunctionRevertedError) {
    const errorName = revertError.data?.errorName ?? "";

    switch (errorName) {
      case "CooldownPeriodNotElapsed": {
        const [, lastClaimed, cooldownPeriod] = revertError.data?.args ?? [];
        const nextAvailable = new Date(Number(lastClaimed) * 1000);
        const hours = Number(cooldownPeriod) / 3600;
        return `Please wait until ${nextAvailable.toLocaleString()}. Cooldown period is ${hours} hours.`;
      }
      case "InsufficientNativeTokenBalance":
        return "Faucet is out of funds";
      case "InvalidRecipient":
        return "Invalid recipient address";
      case "TransferNativeTokenFailed":
        return "Transfer failed";
      default:
        return "Transaction failed";
    }
  }
  return err.shortMessage || "Transaction failed";
};

export function useFaucet() {
  // State for token amount, faucet balance, and loading status
  const [dispenseAmount, setDispenseAmount] = useState("0");
  const [faucetBalance, setFaucetBalance] = useState("0");
  const [isLoading, setIsLoading] = useState(false);

  // Read the dispensed token amount and contract balance when the component mounts
  useEffect(() => {
    const getAmounts = async () => {
      try {
        // Get dispense amount (how much will be sent)
        const amount = (await publicClient.readContract({
          address: FAUCET_CONTRACT_ADDRESS,
          abi: faucetABI,
          functionName: "nativeTokenAmount",
        })) as bigint;

        // Get faucet's current balance
        const balance = await publicClient.getBalance({
          address: FAUCET_CONTRACT_ADDRESS,
        });

        setDispenseAmount(formatEther(amount));
        setFaucetBalance(formatEther(balance));
      } catch (err) {
        console.error("Error reading amounts:", err);
      }
    };

    getAmounts();
  }, []);

  // Function to dispense tokens
  const dispenseTokens = async (
    recipient: string
  ): Promise<{ error?: string }> => {
    setIsLoading(true);
    try {
      console.log("Attempting dispense to:", recipient);

      // Estimating and setting a cap so that the faucet doesn't get caught up in the high gas feedback loop that happens when relying only on Viem's estimation
      const block = await publicClient.getBlock();
      const baseFeePerGas = block.baseFeePerGas ?? BigInt(0);
      const estimatedFees = await publicClient.estimateFeesPerGas();
      const cappedPriorityFee = parseGwei(MAX_PRIORITY_FEE_CAP_GWEI);

      console.log("Base fee per gas:", baseFeePerGas.toString());
      console.log(
        "Estimated max priority fee per gas:",
        estimatedFees.maxPriorityFeePerGas.toString()
      );
      console.log(
        "Capped max priority fee per gas:",
        cappedPriorityFee.toString()
      );

      // Use estimated or capped value, whichever is lower
      const maxPriorityFee =
        estimatedFees.maxPriorityFeePerGas > cappedPriorityFee
          ? cappedPriorityFee
          : estimatedFees.maxPriorityFeePerGas;

      const maxFeePerGas = baseFeePerGas + maxPriorityFee;

      console.log("Using max priority fee per gas:", maxPriorityFee.toString());
      console.log("Using max fee per gas:", maxFeePerGas.toString());

      // First simulate the transaction to check for errors
      const { request } = await publicClient.simulateContract({
        address: FAUCET_CONTRACT_ADDRESS,
        abi: faucetABI,
        functionName: "dispenseNativeToken",
        args: [recipient],
        account: account,
        maxPriorityFeePerGas: maxPriorityFee,
        maxFeePerGas: maxFeePerGas,
      });

      console.log("Simulated request:", request);
      console.log("Simulation successful, sending transaction...");

      // If simulation succeeds, send the actual transaction
      const hash = await walletClient.writeContract(request);
      console.log("Transaction hash:", hash);

      // Wait for transaction to be mined
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      console.log("Transaction receipt:", receipt);

      // After successful transaction, update the faucet balance
      const newBalance = await publicClient.getBalance({
        address: FAUCET_CONTRACT_ADDRESS,
      });

      setFaucetBalance(formatEther(newBalance));
      setIsLoading(false);
      return {};
    } catch (err) {
      setIsLoading(false);
      if (err instanceof ContractFunctionExecutionError) {
        return { error: formatErrorMessage(err) };
      }
      console.error("Other error:", err);
      return { error: "Failed to request tokens" };
    }
  };

  return {
    dispenseAmount,
    faucetBalance,
    dispenseTokens,
    isLoading,
  };
}
