package com.kyf.knowyourfinance.auth;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Proves signed-in sessions live in PostgreSQL, not in the server's memory.
 *
 * It talks to the real server over HTTP, the way a browser does: it keeps the
 * session cookie by hand and sends it back. After signing up, the session must
 * be a row in spring_session. When that row is deleted, the same cookie must
 * stop working, which shows the server kept no copy of its own. That is what
 * lets a restarted backend, or a second copy of it, recognise everyone who is
 * already signed in.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers(disabledWithoutDocker = true)
class SharedSessionIntegrationTest {
    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void databaseProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "create-drop");
        // The test server speaks plain HTTP.
        registry.add("server.servlet.session.cookie.secure", () -> "false");
    }

    private static final String EMAIL = "shared-session@example.test";
    private static final String PASSWORD = "synthetic-password-1";

    @LocalServerPort int port;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper json;

    private final HttpClient http = HttpClient.newHttpClient();
    private String cookie;

    @Test
    void aSignedInSessionIsStoredInTheDatabaseAndOnlyThere() throws Exception {
        HttpResponse<String> csrf = send(HttpRequest.newBuilder(url("/api/auth/csrf")).GET());
        assertEquals(200, csrf.statusCode());
        String token = json.readTree(csrf.body()).get("token").asText();

        String body = json.writeValueAsString(java.util.Map.of("email", EMAIL, "password", PASSWORD));
        HttpResponse<String> signup = send(HttpRequest.newBuilder(url("/api/auth/signup"))
                .header("Content-Type", "application/json")
                .header("X-CSRF-TOKEN", token)
                .POST(HttpRequest.BodyPublishers.ofString(body)));
        assertEquals(200, signup.statusCode(), signup.body());

        HttpResponse<String> session = send(HttpRequest.newBuilder(url("/api/auth/session")).GET());
        assertEquals(200, session.statusCode());
        JsonNode view = json.readTree(session.body());
        assertEquals(EMAIL, view.get("email").asText());

        Integer rows = jdbc.queryForObject(
                "SELECT count(*) FROM spring_session WHERE principal_name = ?", Integer.class, EMAIL);
        assertEquals(1, rows, "the signed-in session should be one row in spring_session");

        for (String table : java.util.List.of("spring_session", "spring_session_attributes")) {
            Boolean on = jdbc.queryForObject(
                    "SELECT relrowsecurity FROM pg_class WHERE relname = ?", Boolean.class, table);
            assertTrue(Boolean.TRUE.equals(on), table + " needs row level security");
        }

        jdbc.update("DELETE FROM spring_session");
        HttpResponse<String> after = send(HttpRequest.newBuilder(url("/api/auth/session")).GET());
        assertEquals(401, after.statusCode(), "with the row gone the cookie must no longer sign anyone in");
    }

    @Test
    void theSchemaScriptCanRunAgainOnARestart() throws Exception {
        // The app runs session-schema.sql on every start. Running it once more
        // must not fail, or the second deploy would crash.
        var script = new org.springframework.core.io.ClassPathResource("session-schema.sql");
        assertTrue(script.exists());
        try (var connection = java.util.Objects.requireNonNull(jdbc.getDataSource()).getConnection()) {
            org.springframework.jdbc.datasource.init.ScriptUtils.executeSqlScript(connection, script);
        }
    }

    private URI url(String path) {
        return URI.create("http://localhost:" + port + path);
    }

    /** Sends a request with the current session cookie and keeps any new one. */
    private HttpResponse<String> send(HttpRequest.Builder request) throws Exception {
        if (cookie != null) {
            request.header("Cookie", cookie);
        }
        HttpResponse<String> response = http.send(request.build(), HttpResponse.BodyHandlers.ofString());
        for (String header : response.headers().allValues("Set-Cookie")) {
            if (header.startsWith("JSESSIONID=")) {
                String value = header.substring(0, header.indexOf(';') < 0 ? header.length() : header.indexOf(';'));
                cookie = value.equals("JSESSIONID=") ? null : value;
            }
        }
        return response;
    }
}
