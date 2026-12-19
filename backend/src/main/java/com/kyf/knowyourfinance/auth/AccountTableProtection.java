package com.kyf.knowyourfinance.auth;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Turns on row level security for every table the app owns. A hosted
 * PostgreSQL such as Supabase can expose new tables through a public API;
 * with row level security on and no policies, that API reads nothing,
 * while the backend's own database user (the table owner) still works.
 */
@Component
public class AccountTableProtection implements ApplicationRunner {
    private final JdbcTemplate database;

    AccountTableProtection(JdbcTemplate database) {
        this.database = database;
    }

    /** Every table the app creates. A new table must be added here too. */
    static final List<String> PROTECTED_TABLES = List.of(
            "kyf_accounts",
            "email_verification_tokens",
            "transactions",
            "monthly_budgets",
            "savings_goals",
            "subscription_decisions",
            "category_rules",
            "user_profile",
            "spring_session",
            "spring_session_attributes");

    @Override
    public void run(ApplicationArguments args) {
        for (String table : PROTECTED_TABLES) {
            // IF EXISTS: the session tables are missing when a test turns the
            // shared session store off.
            database.execute("ALTER TABLE IF EXISTS " + table + " ENABLE ROW LEVEL SECURITY");
        }
    }
}
