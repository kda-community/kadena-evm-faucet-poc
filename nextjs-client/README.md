This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Next.js Faucet Implementation

### Added Dependencies
- `viem`: Ethereum library for contract interactions and transaction management

### Environment Setup
Create `.env.local` with:
```bash
NEXT_PUBLIC_RPC_URL=http://127.0.0.1:8545/chain/0
NEXT_PUBLIC_FAUCET_CONTRACT_ADDRESS=0x5FbDB2315678afecb367f032d93F642f64180aa3
NEXT_PUBLIC_FAUCET_PRIVATE_KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
```

### Key Components
- `src/app/hooks/useFaucet.ts`: React hook for faucet interactions
  - Manages contract state
  - Handles token dispensing
  - Processes contract errors
- `src/app/components/Faucet.tsx`: Main UI component
  - Address input and validation
  - Transaction status display
  - Error handling and user feedback
- `src/app/contracts/faucet-abi.json`: Contract ABI for type-safe interactions

### Implementation Notes
- Uses viem for direct contract calls without wallet connection
- Faucet wallet handles all transactions (no user wallet needed)
- Contract errors are parsed and displayed in user-friendly format
- Includes cooldown period validation and balance checking
- Updates faucet balance after successful transactions

### Usage
1. Start local Chainweb node (separate terminal):
```bash
npx hardhat node
```

2. Deploy faucet contract (separate terminal):
```bash
npx hardhat run scripts/deploy-faucet.js --network localhost
```

3. Start Next.js development server:
```bash
npm run dev
```

4. Access faucet at http://localhost:3000
