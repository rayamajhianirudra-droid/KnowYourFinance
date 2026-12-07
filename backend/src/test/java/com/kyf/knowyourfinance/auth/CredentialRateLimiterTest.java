package com.kyf.knowyourfinance.auth;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class CredentialRateLimiterTest {

    @Test
    void thirtyAttemptsFromOneAddressPassAndTheNextIsRefused() {
        CredentialRateLimiter limiter = new CredentialRateLimiter();
        for (int i = 0; i < 30; i++) {
            assertDoesNotThrow(() -> limiter.check("10.0.0.1"));
        }
        ResponseStatusException refused = assertThrows(ResponseStatusException.class, () -> limiter.check("10.0.0.1"));
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, refused.getStatusCode());
    }

    @Test
    void oneBusyAddressDoesNotBlockAnother() {
        CredentialRateLimiter limiter = new CredentialRateLimiter();
        for (int i = 0; i < 30; i++) {
            limiter.check("10.0.0.1");
        }
        assertDoesNotThrow(() -> limiter.check("10.0.0.2"));
    }

    @Test
    void manyAddressesTogetherHitTheOverallLimit() {
        CredentialRateLimiter limiter = new CredentialRateLimiter();
        for (int i = 0; i < 120; i++) {
            limiter.check("10.0.1." + i);
        }
        assertThrows(ResponseStatusException.class, () -> limiter.check("10.0.2.1"));
    }
}
