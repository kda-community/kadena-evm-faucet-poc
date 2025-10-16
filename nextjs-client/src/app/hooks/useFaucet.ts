import { createPublicClient, http, defineChain, formatEther } from "viem";
import { useState, useEffect } from "react";
import faucetABI from "../contracts/faucet-abi.json";

const FAUCET_CONTRACT_ADDRESS = process.env
  .NEXT_PUBLIC_FAUCET_CONTRACT_ADDRESS as `0x${string}`;
const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL as string;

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

const chainwebEVMChain = createChainwebChain(626000, RPC_URL);

const publicClient = createPublicClient({
  chain: chainwebEVMChain,
  transport: http(RPC_URL),
});

export function useFaucet() {
  const [dispenseAmount, setDispenseAmount] = useState("0");
  const [faucetBalance, setFaucetBalance] = useState("0");
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const getAmounts = async () => {
      try {
        const amount = (await publicClient.readContract({
          address: FAUCET_CONTRACT_ADDRESS,
          abi: faucetABI,
          functionName: "nativeTokenAmount",
        })) as bigint;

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

  const dispenseTokens = async (
    recipient: string
  ): Promise<{ error?: string }> => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/dispense", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipient }),
      });

      const data = await res.json();

      if (!res.ok) {
        setIsLoading(false);
        return { error: data.error ?? "Failed to dispense tokens" };
      }

      setFaucetBalance(data.faucetBalance);
      setIsLoading(false);
      return {};
    } catch (err) {
      setIsLoading(false);
      console.error("Error:", err);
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
