package com.kyf.knowyourfinance.auth;

import com.kyf.knowyourfinance.service.DataResetService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AccountRepository accounts;
    private final PasswordEncoder passwords;
    private final AccountRegistration registration;
    private final HttpSessionSecurityContextRepository sessions;
    private final CsrfTokenRepository csrfTokens;
    private final CredentialRateLimiter rateLimiter;
    private final DataResetService dataReset;
    private final EmailVerificationService emailVerification;
    private final String dummyHash;

    AuthController(AccountRepository accounts, PasswordEncoder passwords, AccountRegistration registration,
                   HttpSessionSecurityContextRepository sessions, CsrfTokenRepository csrfTokens,
                   CredentialRateLimiter rateLimiter, DataResetService dataReset,
                   EmailVerificationService emailVerification) {
        this.accounts = accounts;
        this.passwords = passwords;
        this.registration = registration;
        this.sessions = sessions;
        this.csrfTokens = csrfTokens;
        this.rateLimiter = rateLimiter;
        this.dataReset = dataReset;
        this.emailVerification = emailVerification;
        dummyHash = passwords.encode(java.util.UUID.randomUUID().toString());
    }

    @GetMapping("/csrf")
    public CsrfToken csrf(CsrfToken token) {
        return token;
    }

    @GetMapping("/session")
    public SessionView session(@AuthenticationPrincipal AccountPrincipal principal) {
        Account account = accounts.findByEmail(principal.email()).orElse(null);
        String username = account == null ? null : account.username();
        boolean verified = account == null || account.emailVerified();
        return new SessionView(principal.email(), username, verified);
    }

    @PostMapping("/signup")
    public SignupView signup(@Valid @RequestBody SignupRequest credentials,
                             HttpServletRequest request, HttpServletResponse response) {
        rateLimiter.check(request.getRemoteAddr());
        checkNewPassword(credentials.password());
        String email = credentials.normalizedEmail();
        String username = credentials.normalizedUsername();
        if (accounts.existsByEmail(email)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "An account with that email already exists.");
        }
        if (username != null) {
            if (!username.matches("^[A-Za-z0-9._-]{3,30}$")) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Username must be 3 to 30 characters using letters, numbers, dots, underscores, or hyphens.");
            }
            if (accounts.existsByUsernameIgnoreCase(username)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "That username is already taken.");
            }
        }
        try {
            String fullName = formatFullName(credentials.firstName(), credentials.middleName(), credentials.lastName());
            Account account = registration.register(email, username, credentials.password(), fullName);
            String recoveryCode = issueRecoveryCode(account);
            emailVerification.issueFor(account);
            SessionView session = authenticate(account, request, response);
            return new SignupView(session.email(), session.username(), fullName, recoveryCode, session.emailVerified());
        } catch (DataIntegrityViolationException duplicate) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Could not create this account.");
        }
    }

    /**
     * POST /api/auth/verify-email - confirms an email address from the one-time
     * link. Public (the person may not be signed in when they open the link)
     * and rate limited. A missing, expired, or already-used token is refused
     * with a generic message.
     */
    @PostMapping("/verify-email")
    public MessageResponse verifyEmail(@Valid @RequestBody TokenRequest request, HttpServletRequest http) {
        rateLimiter.check(http.getRemoteAddr());
        if (!emailVerification.verify(request.token())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "This verification link is invalid or has expired.");
        }
        return new MessageResponse("Your email is verified. Thank you.");
    }

    /**
     * POST /api/auth/resend-verification - sends a fresh verification link to
     * the signed-in account. Does nothing (but answers the same) when the email
     * is already verified, so it never reveals more than the person's own state.
     */
    @PostMapping("/resend-verification")
    public MessageResponse resendVerification(@AuthenticationPrincipal AccountPrincipal principal,
                                              HttpServletRequest http) {
        rateLimiter.check(http.getRemoteAddr());
        accounts.findByEmail(principal.email()).ifPresent(emailVerification::issueFor);
        return new MessageResponse("If your email still needs confirming, a new link is on its way.");
    }

    @PostMapping("/signin")
    public SessionView signin(@Valid @RequestBody SigninRequest credentials,
                              HttpServletRequest request, HttpServletResponse response) {
        rateLimiter.check(request.getRemoteAddr());
        checkPasswordLength(credentials.password());
        String lookup = credentials.resolvedIdentifier();
        if (lookup.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter your username or email address.");
        }
        Account account = accounts.findByEmail(lookup.toLowerCase(Locale.ROOT))
                .or(() -> accounts.findByUsernameIgnoreCase(lookup))
                .orElse(null);
        boolean valid = passwords.matches(credentials.password(), account == null ? dummyHash : account.passwordHash());
        if (!valid || account == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid username, email, or password.");
        }
        return authenticate(account, request, response);
    }

    @PutMapping("/email")
    public SessionView updateEmail(@AuthenticationPrincipal AccountPrincipal principal,
                                   @Valid @RequestBody EmailUpdate update,
                                   HttpServletRequest request, HttpServletResponse response) {
        rateLimiter.check(request.getRemoteAddr());
        String nextEmail = update.normalizedEmail();
        Account account = accounts.findByEmail(principal.email()).orElse(null);
        if (account == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Session expired.");
        }
        if (!nextEmail.equals(account.email()) && accounts.existsByEmail(nextEmail)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "An account with that email already exists.");
        }
        account.changeEmail(nextEmail);
        accounts.save(account);
        return authenticate(account, request, response);
    }

    /**
     * Deletes the signed-in account and everything stored for it. The
     * password is asked for again so that a left-open browser cannot
     * remove an account.
     */
    @DeleteMapping("/account")
    public ResponseEntity<Void> deleteAccount(@AuthenticationPrincipal AccountPrincipal principal,
                                              @Valid @RequestBody PasswordConfirmation confirmation,
                                              HttpServletRequest request) {
        rateLimiter.check(request.getRemoteAddr());
        checkPasswordLength(confirmation.password());
        Account account = accounts.findByEmail(principal.email()).orElse(null);
        if (account == null || !passwords.matches(confirmation.password(), account.passwordHash())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "That password is not correct.");
        }
        dataReset.reset(account.ownerId(), true);
        accounts.delete(account);
        var session = request.getSession(false);
        if (session != null) {
            session.invalidate();
        }
        SecurityContextHolder.clearContext();
        return ResponseEntity.noContent().build();
    }

    /** Sets a new password for the signed-in account; the current password must be given. */
    @PostMapping("/password")
    public ResponseEntity<Void> changePassword(@AuthenticationPrincipal AccountPrincipal principal,
                                               @Valid @RequestBody PasswordChange change,
                                               HttpServletRequest request) {
        rateLimiter.check(request.getRemoteAddr());
        checkPasswordLength(change.currentPassword());
        checkNewPassword(change.newPassword());
        Account account = accounts.findByEmail(principal.email()).orElse(null);
        if (account == null || !passwords.matches(change.currentPassword(), account.passwordHash())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Your current password is not correct.");
        }
        account.changePassword(passwords.encode(change.newPassword()));
        accounts.save(account);
        return ResponseEntity.noContent().build();
    }

    /** Replaces the recovery code with a new one, shown once. The old code stops working. */
    @PostMapping("/recovery-code")
    public RecoveryView newRecoveryCode(@AuthenticationPrincipal AccountPrincipal principal,
                                        @Valid @RequestBody PasswordConfirmation confirmation,
                                        HttpServletRequest request) {
        rateLimiter.check(request.getRemoteAddr());
        checkPasswordLength(confirmation.password());
        Account account = accounts.findByEmail(principal.email()).orElse(null);
        if (account == null || !passwords.matches(confirmation.password(), account.passwordHash())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "That password is not correct.");
        }
        return new RecoveryView(issueRecoveryCode(account));
    }

    /**
     * For someone who forgot their password: the email plus the recovery code
     * saved at sign-up sets a new password. The code works once; a fresh one
     * is returned to be saved. A wrong email and a wrong code look the same.
     */
    @PostMapping("/reset-password")
    @org.springframework.transaction.annotation.Transactional
    public RecoveryView resetPassword(@Valid @RequestBody PasswordReset reset, HttpServletRequest request) {
        rateLimiter.check(request.getRemoteAddr());
        checkNewPassword(reset.newPassword());
        // Lock the row so two requests with the same one-time code cannot both pass the check below.
        Account account = accounts.lockByEmail(reset.normalizedEmail()).orElse(null);
        String stored = account == null || account.recoveryHash() == null ? dummyHash : account.recoveryHash();
        boolean valid = passwords.matches(RecoveryCodes.normalize(reset.recoveryCode()), stored);
        if (!valid || account == null || account.recoveryHash() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "The email or recovery code is not correct.");
        }
        account.changePassword(passwords.encode(reset.newPassword()));
        return new RecoveryView(issueRecoveryCode(account));
    }

    private String issueRecoveryCode(Account account) {
        String code = RecoveryCodes.generate();
        account.replaceRecoveryHash(passwords.encode(RecoveryCodes.normalize(code)));
        accounts.save(account);
        return code;
    }

    private static void checkNewPassword(String password) {
        checkPasswordLength(password);
        boolean hasUpper = password.chars().anyMatch(Character::isUpperCase);
        boolean hasLower = password.chars().anyMatch(Character::isLowerCase);
        boolean hasDigit = password.chars().anyMatch(Character::isDigit);
        boolean hasSpecial = password.chars().anyMatch(c -> !Character.isLetterOrDigit(c) && !Character.isWhitespace(c));
        if (password.length() < 8 || !hasUpper || !hasLower || !hasDigit || !hasSpecial) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Password must be at least 8 characters and include uppercase, lowercase, a number, and a special character.");
        }
    }

    private static String formatFullName(String firstName, String middleName, String lastName) {
        String first = firstName == null ? "" : firstName.trim().replaceAll("\\s+", " ");
        String middle = middleName == null ? "" : middleName.trim();
        String last = lastName == null ? "" : lastName.trim().replaceAll("\\s+", " ");
        if (first.isEmpty() && last.isEmpty()) return null;
        StringBuilder sb = new StringBuilder();
        if (!first.isEmpty()) sb.append(first);
        if (!middle.isEmpty()) {
            if (!sb.isEmpty()) sb.append(' ');
            sb.append(Character.toUpperCase(middle.charAt(0))).append('.');
        }
        if (!last.isEmpty()) {
            if (!sb.isEmpty()) sb.append(' ');
            sb.append(last);
        }
        return sb.toString();
    }

    private SessionView authenticate(Account account, HttpServletRequest request, HttpServletResponse response) {
        request.getSession();
        request.changeSessionId();
        csrfTokens.saveToken(null, request, response);
        AccountPrincipal principal = new AccountPrincipal(account.ownerId(), account.email());
        var context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(principal, null, List.of()));
        SecurityContextHolder.setContext(context);
        sessions.saveContext(context, request, response);
        return new SessionView(account.email(), account.username(), account.emailVerified());
    }

    private static void checkPasswordLength(String password) {
        if (password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Password exceeds 72 UTF-8 bytes.");
        }
    }

    public record SignupRequest(@Size(max = 40) String firstName,
                                @Size(max = 40) String middleName,
                                @Size(max = 40) String lastName,
                                @Size(max = 40) String username,
                                @NotBlank @Email @Size(max = 254) String email,
                                @NotBlank @Size(max = 72) String password) {
        public SignupRequest {
            if (email != null) email = email.strip();
            if (username != null) username = username.strip();
        }

        String normalizedEmail() {
            return email.toLowerCase(Locale.ROOT);
        }

        String normalizedUsername() {
            return (username == null || username.isEmpty()) ? null : username;
        }
    }

    public record SigninRequest(@Size(max = 254) String identifier,
                                @Size(max = 254) String email,
                                @NotBlank @Size(max = 72) String password) {
        String resolvedIdentifier() {
            if (identifier != null && !identifier.isBlank()) return identifier.strip();
            return email == null ? "" : email.strip();
        }
    }

    public record EmailUpdate(@NotBlank @Email @Size(max = 254) String email) {
        public EmailUpdate {
            if (email != null) email = email.strip();
        }

        String normalizedEmail() {
            return email.toLowerCase(Locale.ROOT);
        }
    }

    public record PasswordConfirmation(@NotBlank @Size(max = 72) String password) {}

    public record PasswordChange(@NotBlank @Size(max = 72) String currentPassword,
                                 @NotBlank @Size(max = 72) String newPassword) {}

    public record PasswordReset(@NotBlank @Email @Size(max = 254) String email,
                                @NotBlank @Size(max = 64) String recoveryCode,
                                @NotBlank @Size(max = 72) String newPassword) {
        String normalizedEmail() {
            return email.strip().toLowerCase(Locale.ROOT);
        }
    }

    public record RecoveryView(String recoveryCode) {}

    public record SignupView(String email, String username, String fullName, String recoveryCode, boolean emailVerified) {}

    public record TokenRequest(@NotBlank @Size(max = 512) String token) {}

    public record MessageResponse(String message) {}

    public record SessionView(String email, String username, boolean emailVerified) {}
}
