package com.cake.platform.exception;

/**
 * A requirement-defined business failure that may carry public, non-sensitive data such as the
 * insufficient product and its current stock. Internal exception text is never exposed.
 */
public final class BusinessDataException extends BusinessException {
    private final Object data;

    public BusinessDataException(ErrorCode errorCode, Object data) {
        super(errorCode);
        this.data = data;
    }

    public Object data() { return data; }
}
