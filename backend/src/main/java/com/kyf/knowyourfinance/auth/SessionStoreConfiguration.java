package com.kyf.knowyourfinance.auth;

import org.springframework.boot.autoconfigure.condition.ConditionalOnClass;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.session.jdbc.PostgreSqlJdbcIndexedSessionRepositoryCustomizer;

/**
 * Sessions are stored in PostgreSQL by Spring Session (see application.properties).
 *
 * Two requests from the same browser can arrive at once, for example the
 * dashboard loading its report and its trends together. Both may try to save
 * the same session value. This customizer makes Spring Session use
 * PostgreSQL's INSERT ... ON CONFLICT DO UPDATE, so the second save updates
 * the row instead of failing with a duplicate key error.
 */
@Configuration
@ConditionalOnClass(PostgreSqlJdbcIndexedSessionRepositoryCustomizer.class)
class SessionStoreConfiguration {

    @Bean
    PostgreSqlJdbcIndexedSessionRepositoryCustomizer sessionUpsert() {
        return new PostgreSqlJdbcIndexedSessionRepositoryCustomizer();
    }
}
