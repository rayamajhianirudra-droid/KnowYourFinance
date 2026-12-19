package com.kyf.knowyourfinance.controller;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * Two kinds of health check, as large services use them:
 *
 *   /api/health        "liveness": the process is up and answering. It never
 *                      touches the database, so the host does not restart a
 *                      healthy server just because the database blinked.
 *   /api/health/ready  "readiness": the server can actually do its work,
 *                      which for us means the database answers. Monitoring and
 *                      the deploy smoke test use this one.
 *
 * Readiness runs one tiny query (SELECT 1) and answers 503 if it fails, so a
 * monitor can tell "the app is down" apart from "the database is down".
 */
@RestController
public class ReadinessController {

    private final JdbcTemplate database;

    public ReadinessController(JdbcTemplate database) {
        this.database = database;
    }

    @GetMapping("/api/health/ready")
    public ResponseEntity<Map<String, Object>> ready() {
        long started = System.nanoTime();
        try {
            database.queryForObject("SELECT 1", Integer.class);
            long millis = (System.nanoTime() - started) / 1_000_000;
            return ResponseEntity.ok(Map.of("status", "ready", "database", "up", "databaseMillis", millis));
        } catch (RuntimeException failure) {
            // Never echo the error itself: it can name the database host.
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("status", "not ready", "database", "down"));
        }
    }
}
