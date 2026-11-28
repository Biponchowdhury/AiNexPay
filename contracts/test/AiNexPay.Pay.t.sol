// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {AiNexPay} from "../AiNexPay.sol";
import {AiNexPayTestBase} from "./AiNexPay.Base.t.sol";
import {
    ReentrantRecipient,
    RejectingRecipient,
    NoReceiveRecipient,
    FalseToken,
    RevertingToken,
    ReentrantToken
} from "../test-helpers/PayMocks.sol";

contract AiNexPayPayTest is AiNexPayTestBase {
    // ---------------------------------------------------------------- pay (native)

    function test_Pay_ForwardsExactValueAndLeavesNoBalance() public {
        uint256 bobBefore = bob.balance;
        uint256 aliceBefore = alice.balance;
        vm.prank(alice);
        pay.pay{value: 5 ether}(payable(bob), REF);
        assertEq(bob.balance, bobBefore + 5 ether);
        assertEq(alice.balance, aliceBefore - 5 ether);
        assertEq(address(pay).balance, 0);
    }

    function test_Pay_EmitsPaymentSent() public {
        vm.expectEmit(true, true, true, true, address(pay));
        emit AiNexPay.PaymentSent(alice, bob, 3 ether, REF);
        vm.prank(alice);
        pay.pay{value: 3 ether}(payable(bob), REF);
    }

    function test_Pay_AllowsZeroReference() public {
        vm.expectEmit(true, true, true, true, address(pay));
        emit AiNexPay.PaymentSent(alice, bob, 1, bytes32(0));
        vm.prank(alice);
        pay.pay{value: 1}(payable(bob), bytes32(0));
        assertEq(bob.balance, 1);
    }

    function test_Pay_RevertsOnZeroAmount() public {
        vm.prank(alice);
        vm.expectRevert(AiNexPay.ZeroAmount.selector);
        pay.pay{value: 0}(payable(bob), REF);
    }

    function test_Pay_RevertsOnZeroRecipient() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(AiNexPay.InvalidRecipient.selector, address(0)));
        pay.pay{value: 1 ether}(payable(address(0)), REF);
    }

    function test_Pay_RevertsOnSelfRecipient() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(AiNexPay.InvalidRecipient.selector, address(pay)));
        pay.pay{value: 1 ether}(payable(address(pay)), REF);
    }

    function test_Pay_ZeroAmountCheckedBeforeRecipient() public {
        vm.prank(alice);
        vm.expectRevert(AiNexPay.ZeroAmount.selector);
        pay.pay{value: 0}(payable(address(0)), REF);
    }

    function test_Pay_RevertsWhenPaused() public {
        vm.prank(owner);
        pay.pause();
        vm.prank(alice);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        pay.pay{value: 1 ether}(payable(bob), REF);
    }

    function test_Pay_WorksAfterUnpause() public {
        vm.startPrank(owner);
        pay.pause();
        pay.unpause();
        vm.stopPrank();
        vm.prank(alice);
        pay.pay{value: 1 ether}(payable(bob), REF);
        assertEq(bob.balance, 1 ether);
    }

    function test_Pay_RevertsWhenRecipientRejectsNative() public {
        RejectingRecipient r = new RejectingRecipient();
        uint256 aliceBefore = alice.balance;
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(AiNexPay.NativeTransferFailed.selector, address(r), 2 ether));
        pay.pay{value: 2 ether}(payable(address(r)), REF);
        assertEq(alice.balance, aliceBefore);
        assertEq(address(r).balance, 0);
        assertEq(address(pay).balance, 0);
    }

    function test_Pay_RevertsWhenRecipientHasNoReceive() public {
        NoReceiveRecipient r = new NoReceiveRecipient();
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(AiNexPay.NativeTransferFailed.selector, address(r), 1 ether));
        pay.pay{value: 1 ether}(payable(address(r)), REF);
        assertEq(address(pay).balance, 0);
    }

    function test_Pay_ForcedBalanceIsNotTouched() public {
        vm.deal(address(pay), 7 wei); // simulate a forced/selfdestruct transfer
        vm.prank(alice);
        pay.pay{value: 1 ether}(payable(bob), REF);
        assertEq(address(pay).balance, 7 wei);
        assertEq(bob.balance, 1 ether);
    }

    function test_Pay_CannotSendNativeToContractWithoutPayableEntry() public {
        // No receive/fallback: plain native transfers to the helper revert.
        vm.deal(address(this), 1 ether);
        (bool ok,) = address(pay).call{value: 1 ether}("");
        assertFalse(ok);
        assertEq(address(pay).balance, 0);
    }

    // ---------------------------------------------------------------- payToken

    function test_PayToken_TransfersDirectlyPayerToRecipient() public {
        uint256 aliceBefore = token.balanceOf(alice);
        vm.prank(alice);
        pay.payToken(IERC20(address(token)), bob, 250e6, REF);
        assertEq(token.balanceOf(bob), 250e6);
        assertEq(token.balanceOf(alice), aliceBefore - 250e6);
        assertEq(token.balanceOf(address(pay)), 0);
    }

    function test_PayToken_EmitsTokenPaymentSent() public {
        vm.expectEmit(true, true, true, true, address(pay));
        emit AiNexPay.TokenPaymentSent(address(token), alice, bob, 10e6, REF);
        vm.prank(alice);
        pay.payToken(IERC20(address(token)), bob, 10e6, REF);
    }

    function test_PayToken_ConsumesAllowance() public {
        vm.startPrank(alice);
        token.approve(address(pay), 100e6);
        pay.payToken(IERC20(address(token)), bob, 40e6, REF);
        vm.stopPrank();
        assertEq(token.allowance(alice, address(pay)), 60e6);
    }

    function test_PayToken_RevertsOnZeroAmount() public {
        vm.prank(alice);
        vm.expectRevert(AiNexPay.ZeroAmount.selector);
        pay.payToken(IERC20(address(token)), bob, 0, REF);
    }

    function test_PayToken_RevertsOnZeroRecipient() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(AiNexPay.InvalidRecipient.selector, address(0)));
        pay.payToken(IERC20(address(token)), address(0), 1e6, REF);
    }

    function test_PayToken_RevertsOnSelfRecipient() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(AiNexPay.InvalidRecipient.selector, address(pay)));
        pay.payToken(IERC20(address(token)), address(pay), 1e6, REF);
    }

    function test_PayToken_RevertsOnZeroToken() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(AiNexPay.InvalidToken.selector, address(0)));
        pay.payToken(IERC20(address(0)), bob, 1e6, REF);
    }

    function test_PayToken_RevertsOnSelfAsToken() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(AiNexPay.InvalidToken.selector, address(pay)));
        pay.payToken(IERC20(address(pay)), bob, 1e6, REF);
    }

    function test_PayToken_RevertsWhenPaused() public {
        vm.prank(owner);
        pay.pause();
        vm.prank(alice);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        pay.payToken(IERC20(address(token)), bob, 1e6, REF);
    }

    function test_PayToken_RevertsOnInsufficientAllowance() public {
        vm.startPrank(alice);
        token.approve(address(pay), 5e6);
        vm.expectRevert(
            abi.encodeWithSelector(IERC20Errors.ERC20InsufficientAllowance.selector, address(pay), 5e6, 6e6)
        );
        pay.payToken(IERC20(address(token)), bob, 6e6, REF);
        vm.stopPrank();
    }

    function test_PayToken_RevertsOnInsufficientBalance() public {
        vm.prank(bob); // bob has no tokens
        token.approve(address(pay), type(uint256).max);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(IERC20Errors.ERC20InsufficientBalance.selector, bob, 0, 1e6));
        pay.payToken(IERC20(address(token)), carol, 1e6, REF);
    }

    function test_PayToken_RevertsWhenTokenReturnsFalse() public {
        FalseToken ft = new FalseToken();
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SafeERC20.SafeERC20FailedOperation.selector, address(ft)));
        pay.payToken(IERC20(address(ft)), bob, 1e6, REF);
    }

    function test_PayToken_BubblesTokenRevert() public {
        RevertingToken rt = new RevertingToken();
        vm.prank(alice);
        vm.expectRevert(bytes("token: nope"));
        pay.payToken(IERC20(address(rt)), bob, 1e6, REF);
    }

    function test_PayToken_RevertsWhenTokenHasNoCode() public {
        address eoaToken = makeAddr("notAToken");
        vm.prank(alice);
        vm.expectRevert();
        pay.payToken(IERC20(eoaToken), bob, 1e6, REF);
    }

    function test_PayToken_RejectsNativeValue() public {
        bytes memory data =
            abi.encodeCall(AiNexPay.payToken, (IERC20(address(token)), bob, uint256(1e6), REF));
        vm.prank(alice);
        (bool ok,) = address(pay).call{value: 1 ether}(data);
        assertFalse(ok);
        assertEq(address(pay).balance, 0);
    }

    // ---------------------------------------------------------------- reentrancy

    function test_Reentrancy_PayIntoPayIsBlockedAndSwallowedPaymentCompletes() public {
        ReentrantRecipient r = new ReentrantRecipient(pay);
        r.configure(ReentrantRecipient.Mode.PAY, false, IERC20(address(0)));
        vm.prank(alice);
        pay.pay{value: 4 ether}(payable(address(r)), REF);
        assertTrue(r.attempted());
        assertFalse(r.reentrySucceeded());
        assertEq(bytes4(r.lastError()), ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
        // Recipient keeps exactly the single payment; nothing leaked to the sink.
        assertEq(address(r).balance, 4 ether);
        assertEq(address(0xBEEF).balance, 0);
        assertEq(address(pay).balance, 0);
    }

    function test_Reentrancy_PayIntoPayBubbledRevertsOuterCall() public {
        ReentrantRecipient r = new ReentrantRecipient(pay);
        r.configure(ReentrantRecipient.Mode.PAY, true, IERC20(address(0)));
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(AiNexPay.NativeTransferFailed.selector, address(r), 4 ether)
        );
        pay.pay{value: 4 ether}(payable(address(r)), REF);
        assertEq(address(r).balance, 0);
        assertEq(address(pay).balance, 0);
    }

    function test_Reentrancy_PayIntoPayTokenIsBlocked() public {
        ReentrantRecipient r = new ReentrantRecipient(pay);
        r.configure(ReentrantRecipient.Mode.PAY_TOKEN, false, IERC20(address(token)));
        token.mint(address(r), 10e6);
        vm.prank(address(r));
        token.approve(address(pay), type(uint256).max);
        vm.prank(alice);
        pay.pay{value: 1 ether}(payable(address(r)), REF);
        assertTrue(r.attempted());
        assertFalse(r.reentrySucceeded());
        assertEq(bytes4(r.lastError()), ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
        assertEq(token.balanceOf(address(0xBEEF)), 0);
        assertEq(token.balanceOf(address(r)), 10e6);
    }

    function test_Reentrancy_PayTokenIntoPayTokenIsBlocked() public {
        ReentrantToken rt = new ReentrantToken(pay);
        rt.configure(false, false);
        vm.prank(alice);
        vm.expectRevert(ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
        pay.payToken(IERC20(address(rt)), bob, 1, REF);
    }

    function test_Reentrancy_PayTokenIntoPayTokenSwallowedRecordsFailure() public {
        ReentrantToken rt = new ReentrantToken(pay);
        rt.configure(true, false);
        vm.prank(alice);
        pay.payToken(IERC20(address(rt)), bob, 1, REF);
        assertFalse(rt.reentrySucceeded());
        assertEq(bytes4(rt.lastError()), ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
    }

    function test_Reentrancy_PayTokenIntoPayIsBlocked() public {
        ReentrantToken rt = new ReentrantToken(pay);
        rt.configure(false, true);
        vm.prank(alice);
        vm.expectRevert(ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
        pay.payToken(IERC20(address(rt)), bob, 1, REF);
    }

    function test_Reentrancy_GuardResetsAfterPayment() public {
        ReentrantRecipient r = new ReentrantRecipient(pay);
        r.configure(ReentrantRecipient.Mode.PAY, false, IERC20(address(0)));
        vm.startPrank(alice);
        pay.pay{value: 1 ether}(payable(address(r)), REF);
        // A subsequent top-level call still works.
        pay.pay{value: 1 ether}(payable(bob), REF);
        vm.stopPrank();
        assertEq(bob.balance, 1 ether);
    }
}
