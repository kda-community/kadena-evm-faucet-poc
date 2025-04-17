import { useReadContract, useWriteContract } from 'wagmi'
import faucetABI from '../contracts/faucet-abi.json'

const FAUCET_CONTRACT_ADDRESS = process.env.NEXT_PUBLIC_FAUCET_CONTRACT_ADDRESS as `0x${string}`

export function useFaucet() {
  const { data: amount } = useReadContract({
    address: FAUCET_CONTRACT_ADDRESS,
    abi: faucetABI,
    functionName: 'nativeTokenAmount'
  })

  const { writeContract: requestTokens, isPending: isLoading } = useWriteContract()

  const dispenseTokens = async (recipient: string) => {
    return requestTokens({
      address: FAUCET_CONTRACT_ADDRESS,
      abi: faucetABI,
      functionName: 'dispenseNativeToken',
      args: [recipient]
    })
  }

  return {
    amount,
    dispenseTokens,
    isLoading
  }
}