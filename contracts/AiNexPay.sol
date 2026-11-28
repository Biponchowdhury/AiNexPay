// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/**
 * @title AiNexPay
 * @notice Optional noncustodial payment helper that records a caller-supplied reference.
 * @dev Ordinary app payments use native transfers directly, without this helper.
 * On Arc, native amounts (msg.value) are 18-decimal USDC, whereas the ERC-20 USDC
 * interface uses 6 decimals. No conversion is performed between those representations.
 * Native value transfers to the zero address or blocklisted addresses revert on Arc.
 * Both payment routes are paused together and guarded against reentrancy.
 * There is no receive, fallback, custody accounting, or owner withdrawal facility.
 * Successful native payments forward exactly msg.value; token payments go directly
 * from payer to recipient. Forced native transfers or unsolicited ERC-20 transfers
 * cannot be prevented and any such balances cannot be recovered by this contract.
 * This is not a proxy; future helper versions can be registered in ContractConfig.
 * @custom:upgrade-strategy Not upgradeable: this is a plain contract, not a proxy. A new version is a
 * new deployment, registered in ContractConfig so clients can find it.
 */
contract AiNexPay is Ownable2Step, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @notice Payment amounts must be greater than zero.
    error ZeroAmount();

    /// @notice The recipient cannot be zero or this helper.
    /// @param recipient The rejected recipient address.
    error InvalidRecipient(address recipient);

    /// @notice The token address cannot be zero or this helper.
    /// @param token The rejected token address.
    error InvalidToken(address token);

    /// @notice The recipient rejected the native payment or the native send otherwise failed.
    /// @param recipient The intended recipient.
    /// @param amount The native amount in 18-decimal USDC units on Arc.
    error NativeTransferFailed(address recipient, uint256 amount);

    /// @notice A native payment was forwarded successfully.
    /// @param sender The payer.
    /// @param recipient The payment recipient.
    /// @param amount The native amount in 18-decimal USDC units on Arc.
    /// @param paymentReference An opaque caller-provided reference, optionally zero.
    event PaymentSent(
        address indexed sender,
        address indexed recipient,
        uint256 amount,
        bytes32 indexed paymentReference
    );

    /// @notice A token transfer completed through SafeERC20.
    /// @dev Amount is the requested transfer amount, not a balance-delta guarantee for
    /// fee-on-transfer, rebasing, or otherwise nonstandard tokens. Tokens are caller-selected.
    /// @param token The ERC-20 token address.
    /// @param sender The payer whose allowance is consumed.
    /// @param recipient The payment recipient.
    /// @param amount The amount in the token's smallest units (6 decimals for Arc ERC-20 USDC).
    /// @param paymentReference An opaque caller-provided reference, optionally zero.
    event TokenPaymentSent(
        address indexed token,
        address indexed sender,
        address indexed recipient,
        uint256 amount,
        bytes32 paymentReference
    );

    /// @notice Initializes the helper owner with payments initially unpaused.
    /// @dev Ownable rejects a zero initial owner with OwnableInvalidOwner.
    /// @param initialOwner The nonzero address granted ownership.
    constructor(address initialOwner) Ownable(initialOwner) {}

    /// @notice Forwards a native payment and records its reference.
    /// @dev Reverts atomically if the recipient call fails. Native amounts on Arc
    /// are 18-decimal USDC. On Arc, zero-address or blocklisted value transfers revert.
    /// @param recipient The nonzero recipient, which must not be this helper.
    /// @param paymentReference An opaque reference; do not place sensitive plaintext in it.
    function pay(address payable recipient, bytes32 paymentReference)
        external
        payable
        whenNotPaused
        nonReentrant
    {
        if (msg.value == 0) revert ZeroAmount();
        _validateRecipient(recipient);

        (bool success, ) = recipient.call{value: msg.value}("");
        if (!success) revert NativeTransferFailed(recipient, msg.value);

        emit PaymentSent(msg.sender, recipient, msg.value, paymentReference);
    }

    /// @notice Transfers approved ERC-20 tokens directly from the caller to the recipient.
    /// @dev Nonpayable: no native value can be attached. The caller must first approve
    /// this helper for amount. SafeERC20 propagates token failures and rejects tokens
    /// without code. No token balances are deliberately held by this helper.
    /// @param token The ERC-20 token, neither zero nor this helper.
    /// @param recipient The nonzero recipient, which must not be this helper.
    /// @param amount The positive amount in token smallest units, not native units.
    /// @param paymentReference An opaque reference; do not place sensitive plaintext in it.
    function payToken(IERC20 token, address recipient, uint256 amount, bytes32 paymentReference)
        external
        whenNotPaused
        nonReentrant
    {
        if (amount == 0) revert ZeroAmount();
        _validateRecipient(recipient);
        if (address(token) == address(0) || address(token) == address(this)) {
            revert InvalidToken(address(token));
        }

        token.safeTransferFrom(msg.sender, recipient, amount);
        emit TokenPaymentSent(address(token), msg.sender, recipient, amount, paymentReference);
    }

    /// @notice Ownership renunciation is disabled so the helper can never be left paused with no owner.
    error RenounceDisabled();

    /// @notice Always reverts. Transfer ownership with the two-step flow instead.
    /// @dev Renouncing while paused would make unpause() permanently uncallable.
    function renounceOwnership() public view override onlyOwner {
        revert RenounceDisabled();
    }

    /// @notice Pauses both payment routes; only the owner may call.
    /// @dev Reverts with EnforcedPause if already paused.
    function pause() external onlyOwner {
        _pause();
    }

    /// @notice Resumes both payment routes; only the owner may call.
    /// @dev Reverts with ExpectedPause if not paused.
    function unpause() external onlyOwner {
        _unpause();
    }

    /// @notice Checks that a payment cannot target zero or this helper.
    /// @param recipient The intended payment recipient.
    function _validateRecipient(address recipient) private view {
        if (recipient == address(0) || recipient == address(this)) {
            revert InvalidRecipient(recipient);
        }
    }
}
