import { NextRequest, NextResponse } from "next/server";
import { privateKeyToAccount } from "viem/accounts";
import {
  createPublicClient,
  createWalletClient,
  http,
  defineChain,
  formatEther,
  parseGwei,
  BaseError,
  ContractFunctionRevertedError,
  ContractFunctionExecutionError,
} from "viem";
import faucetABI from "../../contracts/faucet-abi.json";

const FAUCET_CONTRACT_ADDRESS = process.env
  .NEXT_PUBLIC_FAUCET_CONTRACT_ADDRESS as `0x${string}`;
const FAUCET_PRIVATE_KEY = process.env.FAUCET_PRIVATE_KEY as `0x${string}`;
const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL as string;
const MAX_PRIORITY_FEE_CAP_GWEI =
  (process.env.NEXT_PUBLIC_MAX_PRIORITY_FEE_CAP_GWEI as string) ?? "0.000001";

function createChainwebChain(chainId: number, rpcUrl: string) {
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

const chainwebEVMChain = createChainwebChain(626000, RPC_URL);
const account = privateKeyToAccount(FAUCET_PRIVATE_KEY);

const publicClient = createPublicClient({
  chain: chainwebEVMChain,
  transport: http(RPC_URL),
});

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

export async function POST(req: NextRequest) {
  try {
    const { recipient } = await req.json();

    console.log("Recipient received:", recipient);
    console.log("RPC_URL:", RPC_URL);
    console.log("FAUCET_CONTRACT_ADDRESS:", FAUCET_CONTRACT_ADDRESS);
    console.log("FAUCET_PRIVATE_KEY exists:", !!FAUCET_PRIVATE_KEY);

    const block = await publicClient.getBlock();
    console.log("Block fetched:", block.number);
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

    const maxPriorityFee =
      estimatedFees.maxPriorityFeePerGas > cappedPriorityFee
        ? cappedPriorityFee
        : estimatedFees.maxPriorityFeePerGas;

    const maxFeePerGas = baseFeePerGas + maxPriorityFee;

    console.log("Using max priority fee per gas:", maxPriorityFee.toString());
    console.log("Using max fee per gas:", maxFeePerGas.toString());

    const { request } = await publicClient.simulateContract({
      address: FAUCET_CONTRACT_ADDRESS,
      abi: faucetABI,
      functionName: "dispenseNativeToken",
      args: [recipient],
      account: account,
      maxPriorityFeePerGas: maxPriorityFee,
      maxFeePerGas: maxFeePerGas,
    });

    const hash = await walletClient.writeContract(request);
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    const newBalance = await publicClient.getBalance({
      address: FAUCET_CONTRACT_ADDRESS,
    });

    return NextResponse.json({
      hash,
      receipt: {
        transactionHash: receipt.transactionHash,
        blockNumber: receipt.blockNumber.toString(),
        gasUsed: receipt.gasUsed.toString(),
        status: receipt.status,
      },
      faucetBalance: formatEther(newBalance),
    });
  } catch (err) {
    if (err instanceof ContractFunctionExecutionError) {
      return NextResponse.json(
        { error: formatErrorMessage(err) },
        { status: 400 }
      );
    }
    console.error("Other error:", err);
    return NextResponse.json(
      { error: "Failed to dispense tokens" },
      { status: 500 }
    );
  }
}
