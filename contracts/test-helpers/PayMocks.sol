// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {AiNexPay} from "../AiNexPay.sol";

/// @dev Recipient whose receive() tries to re-enter AiNexPay. If `bubble` is set the
/// inner revert is propagated (so the outer pay fails); otherwise it is swallowed and recorded.
contract ReentrantRecipient {
    enum Mode {
        PAY,
        PAY_TOKEN
    }

    AiNexPay public immutable target;
    IERC20 public token;
    Mode public mode;
    bool public bubble;
    bool public attempted;
    bool public reentrySucceeded;
    bytes public lastError;
    address public sink = address(0xBEEF);

    constructor(AiNexPay target_) {
        target = target_;
    }

    function configure(Mode mode_, bool bubble_, IERC20 token_) external {
        mode = mode_;
        bubble = bubble_;
        token = token_;
    }

    receive() external payable {
        attempted = true;
        if (mode == Mode.PAY) {
            try target.pay{value: msg.value}(payable(sink), bytes32(uint256(1))) {
                reentrySucceeded = true;
            } catch (bytes memory err) {
                lastError = err;
                if (bubble) {
                    assembly {
                        revert(add(err, 32), mload(err))
                    }
                }
            }
        } else {
            try target.payToken(token, sink, 1, bytes32(uint256(2))) {
                reentrySucceeded = true;
            } catch (bytes memory err) {
                lastError = err;
                if (bubble) {
                    assembly {
                        revert(add(err, 32), mload(err))
                    }
                }
            }
        }
    }
}

/// @dev Recipient that always rejects native value.
contract RejectingRecipient {
    receive() external payable {
        revert("no thanks");
    }
}

/// @dev Contract with no receive/fallback: native value sends revert.
contract NoReceiveRecipient {}

/// @dev Token whose transferFrom returns false without reverting.
contract FalseToken {
    function transferFrom(address, address, uint256) external pure returns (bool) {
        return false;
    }

    function transfer(address, uint256) external pure returns (bool) {
        return false;
    }
}

/// @dev Token whose transferFrom always reverts with a string reason.
contract RevertingToken {
    function transferFrom(address, address, uint256) external pure returns (bool) {
        revert("token: nope");
    }
}

/// @dev Token whose transferFrom re-enters AiNexPay.payToken / pay.
contract ReentrantToken {
    AiNexPay public immutable target;
    bool public swallow;
    bool public reentrySucceeded;
    bool public usePay;
    bytes public lastError;

    constructor(AiNexPay target_) {
        target = target_;
    }

    function configure(bool swallow_, bool usePay_) external {
        swallow = swallow_;
        usePay = usePay_;
    }

    function transferFrom(address, address to, uint256 amount) external returns (bool) {
        if (usePay) {
            try target.pay{value: 0}(payable(to), bytes32(0)) {
                reentrySucceeded = true;
            } catch (bytes memory err) {
                lastError = err;
                if (!swallow) {
                    assembly {
                        revert(add(err, 32), mload(err))
                    }
                }
            }
        } else {
            try target.payToken(IERC20(address(this)), to, amount, bytes32(0)) {
                reentrySucceeded = true;
            } catch (bytes memory err) {
                lastError = err;
                if (!swallow) {
                    assembly {
                        revert(add(err, 32), mload(err))
                    }
                }
            }
        }
        return true;
    }
}
