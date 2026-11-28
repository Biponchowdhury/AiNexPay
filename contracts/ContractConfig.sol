// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {EnumerableSet} from "@openzeppelin/contracts/utils/structs/EnumerableSet.sol";

/**
 * @title ContractConfig
 * @notice Owner-managed, enumerable registry of AiNexPay project addresses.
 * @dev Clients can resolve replacement contracts through this registry; this is not a proxy.
 * EOAs and the zero key are allowed. Ownership transfers require acceptance by the new owner.
 * @custom:upgrade-strategy Not upgradeable: this is a plain contract, not a proxy. Registry entries
 * only change which addresses clients discover; they never alter code that is already deployed.
 */
contract ContractConfig is Ownable2Step {
    using EnumerableSet for EnumerableSet.Bytes32Set;

    /// @notice A registry entry cannot point to the zero address.
    error ZeroAddress();

    /// @notice The requested key has no registered address.
    /// @param key The missing registry key.
    error ContractNotFound(bytes32 key);

    /// @notice An entry was created or changed.
    /// @param key The registry key.
    /// @param previous The previous address, or zero for a new key.
    /// @param current The newly registered address.
    event ContractSet(bytes32 indexed key, address previous, address current);

    /// @notice An existing entry was removed.
    /// @param key The removed registry key.
    /// @param previous The address registered before removal.
    event ContractRemoved(bytes32 indexed key, address previous);

    /// @notice Number of actual registry changes since deployment, initially zero.
    /// @dev Ownership changes and setting an unchanged address do not increment this value.
    uint256 public version;

    /// @dev Maps each registered key to its nonzero address.
    mapping(bytes32 key => address addr) private _contracts;

    /// @dev Set of currently registered keys, with no stable enumeration order.
    EnumerableSet.Bytes32Set private _keys;

    /// @notice Initializes the registry owner.
    /// @dev Ownable rejects a zero initial owner with OwnableInvalidOwner.
    /// @param initialOwner The nonzero address granted ownership.
    constructor(address initialOwner) Ownable(initialOwner) {}

    /// @notice Ownership renunciation is disabled so the registry can never be left without an owner.
    error RenounceDisabled();

    /// @notice Always reverts. Hand the registry to a new owner with the two-step transfer instead.
    /// @dev Renouncing would permanently freeze setContract and removeContract.
    function renounceOwnership() public view override onlyOwner {
        revert RenounceDisabled();
    }

    /// @notice Creates or updates an entry; an unchanged address is a no-op.
    /// @dev Only the owner may call. Addresses need not have deployed code.
    /// @param key The registry key, including optionally bytes32(0).
    /// @param addr The nonzero address to register.
    function setContract(bytes32 key, address addr) external onlyOwner {
        if (addr == address(0)) revert ZeroAddress();
        address previous = _contracts[key];
        if (previous == addr) return;

        _contracts[key] = addr;
        _keys.add(key);
        ++version;
        emit ContractSet(key, previous, addr);
    }

    /// @notice Removes an existing registry entry.
    /// @dev Only the owner may call. Reverts with ContractNotFound if unset.
    /// @param key The registry key to remove.
    function removeContract(bytes32 key) external onlyOwner {
        address previous = _contracts[key];
        if (previous == address(0)) revert ContractNotFound(key);

        delete _contracts[key];
        _keys.remove(key);
        ++version;
        emit ContractRemoved(key, previous);
    }

    /// @notice Resolves a registered address, reverting if the key is unset.
    /// @param key The registry key to resolve.
    /// @return addr The nonzero registered address.
    function getContract(bytes32 key) external view returns (address addr) {
        addr = _contracts[key];
        if (addr == address(0)) revert ContractNotFound(key);
    }

    /// @notice Resolves a key without reverting when it is unset.
    /// @param key The registry key to resolve.
    /// @return found Whether the key is registered.
    /// @return addr The registered address, or zero if absent.
    function tryGetContract(bytes32 key) external view returns (bool found, address addr) {
        addr = _contracts[key];
        found = addr != address(0);
    }

    /// @notice Lists all currently registered keys in unspecified order.
    /// @dev Copies the entire set to memory; intended for off-chain queries as the registry grows.
    /// @return registeredKeys The current keys; removal can change their ordering.
    function keys() external view returns (bytes32[] memory registeredKeys) {
        return _keys.values();
    }
}
