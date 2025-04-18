'use client'

import { useState } from 'react'
import { useFaucet } from '../hooks/useFaucet'
import { isAddress } from 'viem'

export function Faucet() {
    const [address, setAddress] = useState('')
    const [error, setError] = useState<string | null>(null)
    const [success, setSuccess] = useState<string | null>(null)
    const { dispenseTokens, isLoading, dispenseAmount, faucetBalance } = useFaucet()

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setError(null)
        setSuccess(null)

        if (!isAddress(address)) {
            setError('Invalid address format')
            return
        }

        try {
            const result = await dispenseTokens(address)
            if (result.error) {
                setError(result.error)
            } else {
                setSuccess('Tokens received successfully!')
                setAddress('')
            }
        } catch (error: unknown) {
            console.error('Caught error:', error)
            setError('Failed to request tokens')
        }
    }

    return (
        <div className="max-w-md mx-auto mt-10 p-6 bg-white rounded-lg shadow">
            <h1 className="text-2xl font-bold mb-4">Kadena EVM Faucet</h1>
            <div className="mb-4">
                <p className="text-gray-600">Request {dispenseAmount} KDA tokens</p>
                <p className="text-gray-600">Faucet balance: {faucetBalance} KDA</p>
            </div>
    
            <form onSubmit={handleSubmit}>
                <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Enter your address"
                    className="w-full p-2 border rounded mb-4"
                />
                <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full bg-blue-500 text-white p-2 rounded hover:bg-blue-600 disabled:bg-gray-400"
                >
                    {isLoading ? 'Requesting...' : 'Request Tokens'}
                </button>
            </form>
         

            {error && (
                <div className="mt-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded">
                    {error}
                </div>
            )}
            {success && (
                <div className="mt-4 p-3 bg-green-100 border border-green-400 text-green-700 rounded">
                    {success}
                </div>
            )}
        </div>
    )
}