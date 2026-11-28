// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {AiNexPay} from "../AiNexPay.sol";
import {MockERC20} from "../test-helpers/MockERC20.sol";
import {AiNexPayTestBase} from "./AiNexPay.Base.t.sol";

contract AiNexPayFuzzTest is AiNexPayTestBase {
    /// Map a fuzzed address into a plain EOA-like recipient distinct from every actor.
    function _eoa(address a) internal view returns (address) {
        vm.assume(uint160(a) > 0xffff); // skip precompiles
        vm.assume(a != address(pay) && a != address(this) && a != alice && a != owner);
        vm.assume(a != address(vm) && a != 0x000000000000000000636F6e736F6c652e6c6f67);
        vm.assume(a != address(token));
        vm.assume(a.code.length == 0);
        return a;
    }

    function testFuzz_Pay_ForwardsExactAmountAndRetainsNothing(
        address recipient,
        uint256 amount,
        bytes32 ref
    ) public {
        recipient = _eoa(recipient);
        amount = bound(amount, 1, 1_000 ether);
        uint256 rBefore = recipient.balance;
        uint256 aBefore = alice.balance;

        vm.expectEmit(true, true, true, true, address(pay));
        emit AiNexPay.PaymentSent(alice, recipient, amount, ref);
        vm.prank(alice);
        pay.pay{value: amount}(payable(recipient), ref);

        assertEq(recipient.balance, rBefore + amount);
        assertEq(alice.balance, aBefore - amount);
        assertEq(address(pay).balance, 0);
    }

    function testFuzz_Pay_RevertsOnZeroValueForAnyRecipientAndRef(address recipient, bytes32 ref) public {
        vm.prank(alice);
        vm.expectRevert(AiNexPay.ZeroAmount.selector);
        pay.pay{value: 0}(payable(recipient), ref);
    }

    function testFuzz_Pay_ReferenceDoesNotAffectTransfer(bytes32 ref1, bytes32 ref2, uint96 amount) public {
        uint256 amt = bound(amount, 1, 100 ether);
        vm.startPrank(alice);
        pay.pay{value: amt}(payable(bob), ref1);
        pay.pay{value: amt}(payable(carol), ref2);
        vm.stopPrank();
        assertEq(bob.balance, amt);
        assertEq(carol.balance, amt);
        assertEq(address(pay).balance, 0);
    }

    function testFuzz_Pay_ForcedBalanceNeverChanges(uint96 forced, uint256 amount) public {
        amount = bound(amount, 1, 100 ether);
        vm.deal(address(pay), forced);
        vm.prank(alice);
        pay.pay{value: amount}(payable(bob), REF);
        assertEq(address(pay).balance, forced);
    }

    function testFuzz_PayToken_MovesExactAmountAndRetainsNothing(
        address recipient,
        uint256 amount,
        bytes32 ref
    ) public {
        recipient = _eoa(recipient);
        amount = bound(amount, 1, 1_000_000e6);
        uint256 rBefore = token.balanceOf(recipient);
        uint256 aBefore = token.balanceOf(alice);

        vm.expectEmit(true, true, true, true, address(pay));
        emit AiNexPay.TokenPaymentSent(address(token), alice, recipient, amount, ref);
        vm.prank(alice);
        pay.payToken(IERC20(address(token)), recipient, amount, ref);

        assertEq(token.balanceOf(recipient), rBefore + amount);
        assertEq(token.balanceOf(alice), aBefore - amount);
        assertEq(token.balanceOf(address(pay)), 0);
    }

    function testFuzz_PayToken_RevertsAboveBalance(uint256 amount) public {
        amount = bound(amount, token.balanceOf(alice) + 1, type(uint256).max);
        vm.prank(alice);
        vm.expectRevert();
        pay.payToken(IERC20(address(token)), bob, amount, REF);
    }

    function testFuzz_PauseBlocksAllPaymentsForAnyInput(address recipient, uint256 amount, bytes32 ref) public {
        amount = bound(amount, 1, 100 ether);
        vm.prank(owner);
        pay.pause();
        vm.startPrank(alice);
        vm.expectRevert();
        pay.pay{value: amount}(payable(recipient), ref);
        vm.expectRevert();
        pay.payToken(IERC20(address(token)), recipient, amount, ref);
        vm.stopPrank();
    }
}

/// @dev Invariant handler: drives bounded pay/payToken/pause/unpause calls and tracks ghost totals.
contract AiNexPayHandler is Test {
    AiNexPay public pay;
    MockERC20 public token;
    address public owner;
    address[] public recipients;

    uint256 public ghostNativeSent;
    uint256 public ghostTokenSent;
    uint256 public okPays;

    constructor(AiNexPay pay_, MockERC20 token_, address owner_) {
        pay = pay_;
        token = token_;
        owner = owner_;
        recipients.push(makeAddr("r0"));
        recipients.push(makeAddr("r1"));
        recipients.push(makeAddr("r2"));
        vm.deal(address(this), type(uint128).max);
        token.mint(address(this), type(uint128).max);
        token.approve(address(pay), type(uint256).max);
    }

    function recipientsSum() public view returns (uint256 nativeSum, uint256 tokenSum) {
        for (uint256 i; i < recipients.length; ++i) {
            nativeSum += recipients[i].balance;
            tokenSum += token.balanceOf(recipients[i]);
        }
    }

    function doPay(uint256 amount, uint256 idx, bytes32 ref) external {
        amount = bound(amount, 1, 1_000 ether);
        address r = recipients[idx % recipients.length];
        if (pay.paused()) return;
        pay.pay{value: amount}(payable(r), ref);
        ghostNativeSent += amount;
        ++okPays;
    }

    function doPayToken(uint256 amount, uint256 idx, bytes32 ref) external {
        amount = bound(amount, 1, 1_000_000e6);
        address r = recipients[idx % recipients.length];
        if (pay.paused()) return;
        pay.payToken(IERC20(address(token)), r, amount, ref);
        ghostTokenSent += amount;
        ++okPays;
    }

    function doPause() external {
        if (pay.paused()) return;
        vm.prank(owner);
        pay.pause();
    }

    function doUnpause() external {
        if (!pay.paused()) return;
        vm.prank(owner);
        pay.unpause();
    }
}

contract AiNexPayInvariantTest is AiNexPayTestBase {
    AiNexPayHandler internal handler;

    function setUp() public override {
        super.setUp();
        handler = new AiNexPayHandler(pay, token, owner);
        targetContract(address(handler));
    }

    /// PROPERTY: the helper never retains native value or tokens through its own payment flows.
    function invariant_NoBalanceRetained() public view {
        assertEq(address(pay).balance, 0);
        assertEq(token.balanceOf(address(pay)), 0);
    }

    /// PROPERTY: every unit paid reaches recipients (conservation).
    function invariant_PaidAmountsEqualRecipientReceipts() public view {
        (uint256 nativeSum, uint256 tokenSum) = handler.recipientsSum();
        assertEq(nativeSum, handler.ghostNativeSent());
        assertEq(tokenSum, handler.ghostTokenSent());
    }
}
