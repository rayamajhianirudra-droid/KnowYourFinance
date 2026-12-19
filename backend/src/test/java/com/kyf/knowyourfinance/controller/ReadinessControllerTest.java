package com.kyf.knowyourfinance.controller;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@org.springframework.context.annotation.Import(com.kyf.knowyourfinance.auth.SecurityConfiguration.class)
@WebMvcTest(ReadinessController.class)
class ReadinessControllerTest {

    @Autowired MockMvc mvc;
    @MockBean JdbcTemplate database;

    @Test
    void readyWhenTheDatabaseAnswers() throws Exception {
        when(database.queryForObject(eq("SELECT 1"), eq(Integer.class))).thenReturn(1);

        mvc.perform(get("/api/health/ready"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ready"))
                .andExpect(jsonPath("$.database").value("up"));
    }

    @Test
    void notReadyWhenTheDatabaseIsDownAndTheErrorIsNotShown() throws Exception {
        when(database.queryForObject(eq("SELECT 1"), eq(Integer.class)))
                .thenThrow(new DataAccessResourceFailureException("db.secret-host.example refused"));

        mvc.perform(get("/api/health/ready"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.database").value("down"))
                .andExpect(jsonPath("$.error").doesNotExist());
    }
}
