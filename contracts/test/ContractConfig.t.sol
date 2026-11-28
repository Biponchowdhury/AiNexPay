// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ContractConfig} from "../ContractConfig.sol";

contract ContractConfigTest is Test {
    ContractConfig internal cfg;

    address internal owner = makeAddr("owner");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal addrA = makeAddr("addrA");
    address internal addrB = makeAddr("addrB");

    bytes32 internal constant KEY_A = keccak256("AiNexPay");
    bytes32 internal constant KEY_B = keccak256("Other");

    function setUp() public {
        cfg = new ContractConfig(owner);
    }

    // ---------------------------------------------------------------- deployment

    function test_Deploy_InitialState() public view {
        assertEq(cfg.owner(), owner);
        assertEq(cfg.version(), 0);
        assertEq(cfg.keys().length, 0);
    }

    function test_Deploy_RevertsOnZeroOwner() public {
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableInvalidOwner.selector, address(0)));
        new ContractConfig(address(0));
    }

    // ---------------------------------------------------------------- setContract

    function test_SetContract_NewKeyStoresBumpsVersionAndEmits() public {
        vm.expectEmit(true, false, false, true, address(cfg));
        emit ContractConfig.ContractSet(KEY_A, address(0), addrA);
        vm.prank(owner);
        cfg.setContract(KEY_A, addrA);

        assertEq(cfg.getContract(KEY_A), addrA);
        assertEq(cfg.version(), 1);
        bytes32[] memory ks = cfg.keys();
        assertEq(ks.length, 1);
        assertEq(ks[0], KEY_A);
    }

    function test_SetContract_UpdateEmitsPreviousAndBumpsVersion() public {
        vm.startPrank(owner);
        cfg.setContract(KEY_A, addrA);
        vm.expectEmit(true, false, false, true, address(cfg));
        emit ContractConfig.ContractSet(KEY_A, addrA, addrB);
        cfg.setContract(KEY_A, addrB);
        vm.stopPrank();

        assertEq(cfg.getContract(KEY_A), addrB);
        assertEq(cfg.version(), 2);
        assertEq(cfg.keys().length, 1);
    }

    function test_SetContract_UnchangedAddressIsNoOp() public {
        vm.startPrank(owner);
        cfg.setContract(KEY_A, addrA);
        vm.recordLogs();
        cfg.setContract(KEY_A, addrA);
        vm.stopPrank();
        assertEq(vm.getRecordedLogs().length, 0, "no event on no-op");
        assertEq(cfg.version(), 1);
        assertEq(cfg.keys().length, 1);
    }

    function test_SetContract_AllowsZeroKeyAndEoa() public {
        vm.prank(owner);
        cfg.setContract(bytes32(0), alice); // alice is an EOA
        assertEq(cfg.getContract(bytes32(0)), alice);
    }

    function test_SetContract_RevertsOnZeroAddress() public {
        vm.prank(owner);
        vm.expectRevert(ContractConfig.ZeroAddress.selector);
        cfg.setContract(KEY_A, address(0));
    }

    function test_SetContract_RevertsOnZeroAddressEvenWhenKeyUnset() public {
        vm.prank(owner);
        vm.expectRevert(ContractConfig.ZeroAddress.selector);
        cfg.setContract(bytes32(0), address(0));
        assertEq(cfg.version(), 0);
    }

    function test_SetContract_RevertsForNonOwner() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        cfg.setContract(KEY_A, addrA);
    }

    // ---------------------------------------------------------------- removeContract

    function test_RemoveContract_RemovesBumpsVersionAndEmits() public {
        vm.startPrank(owner);
        cfg.setContract(KEY_A, addrA);
        cfg.setContract(KEY_B, addrB);
        vm.expectEmit(true, false, false, true, address(cfg));
        emit ContractConfig.ContractRemoved(KEY_A, addrA);
        cfg.removeContract(KEY_A);
        vm.stopPrank();

        assertEq(cfg.version(), 3);
        (bool found, address a) = cfg.tryGetContract(KEY_A);
        assertFalse(found);
        assertEq(a, address(0));
        bytes32[] memory ks = cfg.keys();
        assertEq(ks.length, 1);
        assertEq(ks[0], KEY_B);
    }

    function test_RemoveContract_RevertsWhenUnset() public {
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(ContractConfig.ContractNotFound.selector, KEY_A));
        cfg.removeContract(KEY_A);
    }

    function test_RemoveContract_RevertsOnSecondRemoval() public {
        vm.startPrank(owner);
        cfg.setContract(KEY_A, addrA);
        cfg.removeContract(KEY_A);
        vm.expectRevert(abi.encodeWithSelector(ContractConfig.ContractNotFound.selector, KEY_A));
        cfg.removeContract(KEY_A);
        vm.stopPrank();
    }

    function test_RemoveContract_RevertsForNonOwner() public {
        vm.prank(owner);
        cfg.setContract(KEY_A, addrA);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        cfg.removeContract(KEY_A);
        assertEq(cfg.getContract(KEY_A), addrA);
    }

    function test_RemoveContract_KeyCanBeReRegistered() public {
        vm.startPrank(owner);
        cfg.setContract(KEY_A, addrA);
        cfg.removeContract(KEY_A);
        cfg.setContract(KEY_A, addrB);
        vm.stopPrank();
        assertEq(cfg.getContract(KEY_A), addrB);
        assertEq(cfg.keys().length, 1);
        assertEq(cfg.version(), 3);
    }

    // ---------------------------------------------------------------- views

    function test_GetContract_RevertsWhenUnset() public {
        vm.expectRevert(abi.encodeWithSelector(ContractConfig.ContractNotFound.selector, KEY_A));
        cfg.getContract(KEY_A);
    }

    function test_TryGetContract_FoundAndNotFound() public {
        (bool found, address a) = cfg.tryGetContract(KEY_A);
        assertFalse(found);
        assertEq(a, address(0));

        vm.prank(owner);
        cfg.setContract(KEY_A, addrA);
        (found, a) = cfg.tryGetContract(KEY_A);
        assertTrue(found);
        assertEq(a, addrA);
    }

    function test_Keys_ListsAllRegisteredKeys() public {
        vm.startPrank(owner);
        cfg.setContract(KEY_A, addrA);
        cfg.setContract(KEY_B, addrB);
        vm.stopPrank();
        bytes32[] memory ks = cfg.keys();
        assertEq(ks.length, 2);
        assertTrue((ks[0] == KEY_A && ks[1] == KEY_B) || (ks[0] == KEY_B && ks[1] == KEY_A));
    }

    // ---------------------------------------------------------------- Ownable2Step

    function test_TransferOwnership_TwoStepFlowAndEvents() public {
        vm.expectEmit(true, true, false, false, address(cfg));
        emit Ownable2Step.OwnershipTransferStarted(owner, alice);
        vm.prank(owner);
        cfg.transferOwnership(alice);
        assertEq(cfg.owner(), owner);
        assertEq(cfg.pendingOwner(), alice);

        vm.expectEmit(true, true, false, false, address(cfg));
        emit Ownable.OwnershipTransferred(owner, alice);
        vm.prank(alice);
        cfg.acceptOwnership();
        assertEq(cfg.owner(), alice);
        assertEq(cfg.pendingOwner(), address(0));
    }

    function test_TransferOwnership_DoesNotChangeVersion() public {
        vm.prank(owner);
        cfg.transferOwnership(alice);
        vm.prank(alice);
        cfg.acceptOwnership();
        assertEq(cfg.version(), 0);
    }

    function test_TransferOwnership_RevertsForNonOwner() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        cfg.transferOwnership(bob);
    }

    function test_AcceptOwnership_RevertsForNonPending() public {
        vm.prank(owner);
        cfg.transferOwnership(alice);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, bob));
        cfg.acceptOwnership();
    }

    function test_NewOwnerCanManageAndOldOwnerCannot() public {
        vm.prank(owner);
        cfg.transferOwnership(alice);
        vm.prank(alice);
        cfg.acceptOwnership();

        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, owner));
        cfg.setContract(KEY_A, addrA);

        vm.prank(alice);
        cfg.setContract(KEY_A, addrA);
        assertEq(cfg.getContract(KEY_A), addrA);
    }

    // ---------------------------------------------------------------- renounce disabled

    function test_RenounceOwnership_RevertsForOwner() public {
        vm.prank(owner);
        vm.expectRevert(ContractConfig.RenounceDisabled.selector);
        cfg.renounceOwnership();
        assertEq(cfg.owner(), owner);
    }

    function test_RenounceOwnership_RevertsForNonOwnerWithUnauthorized() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        cfg.renounceOwnership();
    }

    // ---------------------------------------------------------------- fuzz

    function testFuzz_SetThenGetRoundTrip(bytes32 key, address addr) public {
        vm.assume(addr != address(0));
        vm.prank(owner);
        cfg.setContract(key, addr);
        assertEq(cfg.getContract(key), addr);
        (bool found, address a) = cfg.tryGetContract(key);
        assertTrue(found);
        assertEq(a, addr);
        assertEq(cfg.version(), 1);
    }

    function testFuzz_SetRemoveLeavesRegistryEmpty(bytes32 key, address addr) public {
        vm.assume(addr != address(0));
        vm.startPrank(owner);
        cfg.setContract(key, addr);
        cfg.removeContract(key);
        vm.stopPrank();
        assertEq(cfg.keys().length, 0);
        (bool found,) = cfg.tryGetContract(key);
        assertFalse(found);
        assertEq(cfg.version(), 2);
    }

    function testFuzz_NonOwnerCannotMutate(address caller, bytes32 key, address addr) public {
        vm.assume(caller != owner);
        vm.startPrank(caller);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, caller));
        cfg.setContract(key, addr);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, caller));
        cfg.removeContract(key);
        vm.stopPrank();
    }
}
