import { QueryClient } from '@tanstack/react-query';
import { createAppKit } from '@reown/appkit/react';
import { WagmiAdapter } from '@reown/appkit-adapter-wagmi';
import { base, baseSepolia, defineChain, mainnet } from '@reown/appkit/networks';

export const arcTestnet = defineChain({
  id: 5042002,
  caipNetworkId: 'eip155:5042002',
  chainNamespace: 'eip155',
  name: 'Arc Testnet',
  nativeCurrency: {
    name: 'USDC',
    symbol: 'USDC',
    decimals: 18,
  },
  rpcUrls: {
    default: {
      http: ['https://rpc.testnet.arc.network'],
    },
  },
  blockExplorers: {
    default: {
      name: 'ArcScan',
      url: 'https://testnet.arcscan.app',
    },
  },
  testnet: true,
});

export const projectId =
  import.meta.env.VITE_REOWN_PROJECT_ID ||
  import.meta.env.VITE_WALLETCONNECT_PROJECT_ID ||
  'b56e18d47c72ab683b10814fe9495694';

export const networks = [arcTestnet, baseSepolia, base, mainnet];

export const wagmiAdapter = new WagmiAdapter({
  networks,
  projectId,
  ssr: false,
});

export const wagmiConfig = wagmiAdapter.wagmiConfig;
export const queryClient = new QueryClient();

if (typeof window !== 'undefined') {
  createAppKit({
    adapters: [wagmiAdapter],
    networks,
    defaultNetwork: arcTestnet,
    projectId,
    metadata: {
      name: 'Limiance Admin',
      description: 'Limiance Exchange Launchpad & Treasury Admin',
      url: window.location.origin,
      icons: [`${window.location.origin}/favicon.ico`],
    },
    features: {
      analytics: false,
      email: false,
      socials: false,
    },
  });
}

export const DEFAULT_FACTORY_ADDRESS =
  import.meta.env.VITE_LAUNCHPAD_FACTORY_ADDRESS || '0x3F3a5473A518c76BACaBA591cB50880Ab599962c';

export const ARC_LIM_TOKEN_ADDRESS =
  import.meta.env.VITE_LIM_TOKEN_ADDRESS || '0x586e856dF1EcA604F04606D98526E150A894a731';

export const LAUNCHPAD_CHAINS = [
  {
    chainId: 5042002,
    name: 'Arc Testnet',
    factoryAddress: DEFAULT_FACTORY_ADDRESS,
    limTokenAddress: ARC_LIM_TOKEN_ADDRESS,
  },
  {
    chainId: 84532,
    name: 'Base Sepolia',
    factoryAddress: import.meta.env.VITE_FACTORY_BASE_SEPOLIA || '',
    limTokenAddress: '',
  },
  {
    chainId: 8453,
    name: 'Base',
    factoryAddress: import.meta.env.VITE_FACTORY_BASE || '',
    limTokenAddress: '',
  },
  {
    chainId: 1,
    name: 'Ethereum',
    factoryAddress: import.meta.env.VITE_FACTORY_ETHEREUM || '',
    limTokenAddress: '',
  },
];

export const getFactoryForChain = (chainId) =>
  LAUNCHPAD_CHAINS.find((c) => c.chainId === Number(chainId))?.factoryAddress || '';

export const LAUNCHPAD_FACTORY_ABI = [
  {
    type: 'function',
    name: 'createProject',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'id', type: 'bytes32' },
      {
        name: 'input',
        type: 'tuple',
        components: [
          { name: 'saleToken', type: 'address' },
          { name: 'treasury', type: 'address' },
          { name: 'stakingAllocation', type: 'address' },
          { name: 'startTime', type: 'uint64' },
          { name: 'endTime', type: 'uint64' },
          { name: 'softCap', type: 'uint256' },
          { name: 'hardCap', type: 'uint256' },
          { name: 'perUserCap', type: 'uint256' },
          { name: 'minContribution', type: 'uint256' },
          { name: 'saleType', type: 'uint8' },
          { name: 'allocationMode', type: 'uint8' },
          { name: 'maxOversubscriptionBps', type: 'uint256' },
          { name: 'tgeBps', type: 'uint16' },
          { name: 'vestingCliff', type: 'uint64' },
          { name: 'vestingDuration', type: 'uint64' },
          { name: 'refundPeriod', type: 'uint64' },
          { name: 'claimGrace', type: 'uint64' },
        ],
      },
    ],
    outputs: [
      {
        name: 'p',
        type: 'tuple',
        components: [
          { name: 'sale', type: 'address' },
          { name: 'claim', type: 'address' },
          { name: 'escrow', type: 'address' },
          { name: 'vesting', type: 'address' },
          { name: 'saleToken', type: 'address' },
          { name: 'treasury', type: 'address' },
          { name: 'createdAt', type: 'uint64' },
        ],
      },
    ],
  },
  {
    type: 'function',
    name: 'setPaymentAsset',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'id', type: 'bytes32' },
      { name: 'asset', type: 'address' },
      { name: 'rate', type: 'uint256' },
    ],
    outputs: [],
  },
  {
    type: 'event',
    name: 'ProjectCreated',
    inputs: [
      { name: 'id', type: 'bytes32', indexed: true },
      { name: 'sale', type: 'address', indexed: false },
      { name: 'claim', type: 'address', indexed: false },
      { name: 'escrow', type: 'address', indexed: false },
      { name: 'vesting', type: 'address', indexed: false },
      { name: 'saleToken', type: 'address', indexed: false },
      { name: 'treasury', type: 'address', indexed: false },
    ],
  },
];
