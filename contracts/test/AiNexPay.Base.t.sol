// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {AiNexPay} from "../AiNexPay.sol";
import {MockERC20} from "../test-helpers/MockERC20.sol";

abstract contract AiNexPayTestBase is Test {
    AiNexPay internal pay;
    MockERC20 internal token;

    address internal owner = makeAddr("owner");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal carol = makeAddr("carol");

    bytes32 internal constant REF = keccak256("invoice-42");

    function setUp() public virtual {
        pay = new AiNexPay(owner);
        token = new MockERC20("Mock USDC", "mUSDC", 6);
        vm.deal(alice, 1_000 ether);
        token.mint(alice, 1_000_000e6);
        vm.prank(alice);
        token.approve(address(pay), type(uint256).max);
    }
}
