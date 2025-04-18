import { createPublicClient, createWalletClient, http, defineChain } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { BaseError, ContractFunctionRevertedError, ContractFunctionExecutionError, formatEther } from 'viem'
import { useState, useEffect } from 'react'
import faucetABI from '../contracts/faucet-abi.json'

const FAUCET_CONTRACT_ADDRESS = process.env.NEXT_PUBLIC_FAUCET_CONTRACT_ADDRESS as `0x${string}`
const FAUCET_PRIVATE_KEY = process.env.NEXT_PUBLIC_FAUCET_PRIVATE_KEY as `0x${string}`
const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL as string

export function createChainwebChain(chainId: number, rpcUrl: string) {
    return defineChain({
        id: chainId,
        name: 'Kadena Chainweb EVM',
        network: `kadena_${chainId}`,
        nativeCurrency: {
            decimals: 18,
            name: 'KDA',
            symbol: 'KDA',
        },
        rpcUrls: {
            default: { http: [rpcUrl] },
            public: { http: [rpcUrl] },
        },
    })
}

// Create chain instance
const chainwebEVMChain = createChainwebChain(626000, RPC_URL)

// Create the faucet account from private key
const account = privateKeyToAccount(FAUCET_PRIVATE_KEY)

// Create the public client for reading from the blockchain
const publicClient = createPublicClient({
    chain: chainwebEVMChain,
    transport: http(RPC_URL)
})

// Create the wallet client for writing to the blockchain
const walletClient = createWalletClient({
    account,
    chain: chainwebEVMChain,
    transport: http(RPC_URL)
})

const formatErrorMessage = (err: BaseError): string => {
    const revertError = err.walk(err => err instanceof ContractFunctionRevertedError)
    if (revertError instanceof ContractFunctionRevertedError) {
        const errorName = revertError.data?.errorName ?? ''
        
        switch (errorName) {
            case 'CooldownPeriodNotElapsed': {
                const [, lastClaimed, cooldownPeriod] = revertError.data?.args ?? []
                const nextAvailable = new Date(Number(lastClaimed) * 1000)
                const hours = Number(cooldownPeriod) / 3600
                return `Please wait until ${nextAvailable.toLocaleString()}. Cooldown period is ${hours} hours.`
            }
            case 'InsufficientNativeTokenBalance':
                return 'Faucet is out of funds'
            case 'InvalidRecipient':
                return 'Invalid recipient address'
            case 'TransferNativeTokenFailed':
                return 'Transfer failed'
            default:
                return 'Transaction failed'
        }
    }
    return err.shortMessage || 'Transaction failed'
}

export function useFaucet() {
    // State for token amount and loading status
    const [amount, setAmount] = useState('0')
    const [isLoading, setIsLoading] = useState(false)

    // Read the token amount when the component mounts
    useEffect(() => {
        const getAmount = async () => {
            try {
                const result = await publicClient.readContract({
                    address: FAUCET_CONTRACT_ADDRESS,
                    abi: faucetABI,
                    functionName: 'nativeTokenAmount',
                }) as bigint

                setAmount(formatEther(result))
            } catch (err) {
                console.error('Error reading token amount:', err)
            }
        }

        getAmount()
    }, []) // Empty dependency array means this runs once on mount

    // Function to dispense tokens
    const dispenseTokens = async (recipient: string): Promise<{ error?: string }> => {
        setIsLoading(true)
        try {
            console.log('Attempting dispense to:', recipient)

            // First simulate the transaction to check for errors
            const { request } = await publicClient.simulateContract({
                address: FAUCET_CONTRACT_ADDRESS,
                abi: faucetABI,
                functionName: 'dispenseNativeToken',
                args: [recipient],
                account
            })

            console.log('Simulated request:', request)
            console.log('Simulation successful, sending transaction...')

            // If simulation succeeds, send the actual transaction
            const hash = await walletClient.writeContract(request)
            console.log('Transaction hash:', hash)

            // Wait for transaction to be mined
            const receipt = await publicClient.waitForTransactionReceipt({ hash })
            console.log('Transaction receipt:', receipt)

            // After successful transaction, update the amount
            const newAmount = await publicClient.readContract({
                address: FAUCET_CONTRACT_ADDRESS,
                abi: faucetABI,
                functionName: 'nativeTokenAmount',
            }) as bigint

            setAmount(formatEther(newAmount))
            setIsLoading(false)
            return {}
        } catch (err) {
            setIsLoading(false)
            if (err instanceof ContractFunctionExecutionError) {
                return { error: formatErrorMessage(err) }
            }
            console.error('Other error:', err)
            return { error: 'Failed to request tokens' }
        }
    }

    return {
        amount,
        dispenseTokens,
        isLoading
    }
}