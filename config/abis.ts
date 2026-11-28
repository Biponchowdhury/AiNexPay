/**
 * Contract ABIs for the optional AiNexPay contracts. Human-readable form, kept in sync
 * with `contracts/AiNexPay.sol` and `contracts/ContractConfig.sol`.
 */

import { parseAbi } from 'viem'

export const AI_NEX_PAY_ABI = parseAbi([
  'constructor(address initialOwner)',
  'function pay(address recipient, bytes32 paymentReference) payable',
  'function payToken(address token, address recipient, uint256 amount, bytes32 paymentReference)',
  'function pause()',
  'function unpause()',
  'function paused() view returns (bool)',
  'function owner() view returns (address)',
  'function pendingOwner() view returns (address)',
  'function transferOwnership(address newOwner)',
  'function acceptOwnership()',
  'event PaymentSent(address indexed sender, address indexed recipient, uint256 amount, bytes32 indexed paymentReference)',
  'event TokenPaymentSent(address indexed token, address indexed sender, address indexed recipient, uint256 amount, bytes32 paymentReference)',
  'error ZeroAmount()',
  'error InvalidRecipient(address recipient)',
  'error InvalidToken(address token)',
  'error NativeTransferFailed(address recipient, uint256 amount)',
  'error RenounceDisabled()',
])

export const CONTRACT_CONFIG_ABI = parseAbi([
  'constructor(address initialOwner)',
  'function setContract(bytes32 key, address addr)',
  'function removeContract(bytes32 key)',
  'function getContract(bytes32 key) view returns (address addr)',
  'function tryGetContract(bytes32 key) view returns (bool found, address addr)',
  'function keys() view returns (bytes32[] registeredKeys)',
  'function version() view returns (uint256)',
  'function owner() view returns (address)',
  'function pendingOwner() view returns (address)',
  'function transferOwnership(address newOwner)',
  'function acceptOwnership()',
  'event ContractSet(bytes32 indexed key, address previous, address current)',
  'event ContractRemoved(bytes32 indexed key, address previous)',
  'error ZeroAddress()',
  'error ContractNotFound(bytes32 key)',
  'error RenounceDisabled()',
])
