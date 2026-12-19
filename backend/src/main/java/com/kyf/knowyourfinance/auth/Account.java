package com.kyf.knowyourfinance.auth;

import jakarta.persistence.*;

@Entity
@Table(name = "kyf_accounts")
public class Account {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 254)
    private String email;

    @Column(unique = true, length = 40)
    private String username;

    @Column(nullable = false, length = 100)
    private String passwordHash;

    // Whether the person has confirmed this email address. The column defaults
    // to true so accounts that existed before email verification are treated as
    // already verified and never nagged; new accounts are created unverified
    // (the field below starts false), so only they get a verification email.
    @Column(name = "email_verified", nullable = false, columnDefinition = "boolean not null default true")
    private boolean emailVerified = false;

    /** BCrypt hash of the one-time recovery code; empty for accounts made before codes existed. */
    @Column(length = 100)
    private String recoveryHash;

    protected Account() {}

    Account(String email, String passwordHash) {
        this(email, null, passwordHash);
    }

    Account(String email, String username, String passwordHash) {
        this.email = email;
        this.username = username;
        this.passwordHash = passwordHash;
    }

    public long ownerId() {
        return -id;
    }

    Long id() {
        return id;
    }

    String email() {
        return email;
    }

    String username() {
        return username;
    }

    void changeEmail(String newEmail) {
        this.email = newEmail;
    }

    String passwordHash() {
        return passwordHash;
    }

    boolean emailVerified() {
        return emailVerified;
    }

    void markEmailVerified() {
        this.emailVerified = true;
    }

    String recoveryHash() {
        return recoveryHash;
    }

    void changePassword(String newPasswordHash) {
        this.passwordHash = newPasswordHash;
    }

    void replaceRecoveryHash(String newRecoveryHash) {
        this.recoveryHash = newRecoveryHash;
    }
}
