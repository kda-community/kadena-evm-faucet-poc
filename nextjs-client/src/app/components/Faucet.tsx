'use client'

import { useState } from 'react'
import { useFaucet } from '../hooks/useFaucet'
import { isAddress } from 'viem'

export function Faucet() {
  const [address, setAddress] = useState('')
  const { dispenseTokens, isLoading, amount } = useFaucet()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isAddress(address)) {
      alert('Invalid address')
      return
    }
    
    try {
      await dispenseTokens(address)
      alert('Tokens requested successfully')
    } catch (error) {
      console.error('Error requesting tokens:', error)
      alert('Error requesting tokens')
    }
  }

  return (
    <div className="max-w-md mx-auto mt-10 p-6 bg-white rounded-lg shadow">
      <h1 className="text-2xl font-bold mb-4">Kadena EVM Faucet</h1>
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
    </div>
  )
}