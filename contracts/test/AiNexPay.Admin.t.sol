// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {AiNexPay} from "../AiNexPay.sol";
import {AiNexPayTestBase} from "./AiNexPay.Base.t.sol";

contract AiNexPayAdminTest is AiNexPayTestBase {
    // ---------------------------------------------------------------- deployment

    function test_Deploy_SetsOwnerAndStartsUnpaused() public view {
        assertEq(pay.owner(), owner);
        assertEq(pay.pendingOwner(), address(0));
        assertFalse(pay.paused());
        assertEq(address(pay).balance, 0);
    }

    function test_Deploy_RevertsOnZeroOwner() public {
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableInvalidOwner.selector, address(0)));
        new AiNexPay(address(0));
    }

    // ---------------------------------------------------------------- pause / unpause

    function test_Pause_OwnerCanPauseAndEmits() public {
        vm.expectEmit(false, false, false, true, address(pay));
        emit Pausable.Paused(owner);
        vm.prank(owner);
        pay.pause();
        assertTrue(pay.paused());
    }

    function test_Unpause_OwnerCanUnpauseAndEmits() public {
        vm.prank(owner);
        pay.pause();
        vm.expectEmit(false, false, false, true, address(pay));
        emit Pausable.Unpaused(owner);
        vm.prank(owner);
        pay.unpause();
        assertFalse(pay.paused());
    }

    function test_Pause_RevertsForNonOwner() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        pay.pause();
    }

    function test_Unpause_RevertsForNonOwner() public {
        vm.prank(owner);
        pay.pause();
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        pay.unpause();
        assertTrue(pay.paused());
    }

    function test_Pause_RevertsWhenAlreadyPaused() public {
        vm.startPrank(owner);
        pay.pause();
        vm.expectRevert(Pausable.EnforcedPause.selector);
        pay.pause();
        vm.stopPrank();
    }

    function test_Unpause_RevertsWhenNotPaused() public {
        vm.prank(owner);
        vm.expectRevert(Pausable.ExpectedPause.selector);
        pay.unpause();
    }

    // ---------------------------------------------------------------- Ownable2Step

    function test_TransferOwnership_StartsPendingAndEmits() public {
        vm.expectEmit(true, true, false, false, address(pay));
        emit Ownable2Step.OwnershipTransferStarted(owner, alice);
        vm.prank(owner);
        pay.transferOwnership(alice);
        assertEq(pay.owner(), owner, "owner unchanged until accept");
        assertEq(pay.pendingOwner(), alice);
    }

    function test_AcceptOwnership_CompletesTransferAndEmits() public {
        vm.prank(owner);
        pay.transferOwnership(alice);
        vm.expectEmit(true, true, false, false, address(pay));
        emit Ownable.OwnershipTransferred(owner, alice);
        vm.prank(alice);
        pay.acceptOwnership();
        assertEq(pay.owner(), alice);
        assertEq(pay.pendingOwner(), address(0));
    }

    function test_AcceptOwnership_RevertsForNonPendingOwner() public {
        vm.prank(owner);
        pay.transferOwnership(alice);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, bob));
        pay.acceptOwnership();
        assertEq(pay.owner(), owner);
    }

    function test_TransferOwnership_RevertsForNonOwner() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        pay.transferOwnership(bob);
    }

    function test_TransferOwnership_NewOwnerGainsAndOldOwnerLosesPauseRights() public {
        vm.prank(owner);
        pay.transferOwnership(alice);
        vm.prank(alice);
        pay.acceptOwnership();

        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, owner));
        pay.pause();

        vm.prank(alice);
        pay.pause();
        assertTrue(pay.paused());
    }

    function test_TransferOwnership_CanBeOverwrittenBeforeAccept() public {
        vm.startPrank(owner);
        pay.transferOwnership(alice);
        pay.transferOwnership(bob);
        vm.stopPrank();
        assertEq(pay.pendingOwner(), bob);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        pay.acceptOwnership();
    }

    // ---------------------------------------------------------------- renounce disabled

    function test_RenounceOwnership_RevertsForOwner() public {
        vm.prank(owner);
        vm.expectRevert(AiNexPay.RenounceDisabled.selector);
        pay.renounceOwnership();
        assertEq(pay.owner(), owner);
    }

    function test_RenounceOwnership_RevertsForNonOwnerWithUnauthorized() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        pay.renounceOwnership();
    }

    function test_RenounceOwnership_RevertsWhilePausedKeepingUnpauseAvailable() public {
        vm.startPrank(owner);
        pay.pause();
        vm.expectRevert(AiNexPay.RenounceDisabled.selector);
        pay.renounceOwnership();
        pay.unpause();
        vm.stopPrank();
        assertFalse(pay.paused());
    }
}
