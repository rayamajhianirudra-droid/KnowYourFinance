package com.kyf.knowyourfinance.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.kyf.knowyourfinance.dto.BackupFile;
import com.kyf.knowyourfinance.dto.RestoreResult;
import com.kyf.knowyourfinance.service.BackupService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(com.kyf.knowyourfinance.auth.SecurityConfiguration.class)
@WebMvcTest(BackupController.class)
@AuthenticatedTestAccount
class BackupControllerTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @MockBean BackupService backups;

    @Test
    void exportUsesTheSignedInAccount() throws Exception {
        when(backups.export(1L)).thenReturn(new BackupFile(BackupFile.APP, BackupFile.VERSION, Instant.now(), List.of()));
        mvc.perform(get("/api/backup"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.app").value(BackupFile.APP))
                .andExpect(jsonPath("$.version").value(BackupFile.VERSION));
        verify(backups).export(1L);
    }

    @Test
    void restoreRejectsAFileThatIsNotABackup() throws Exception {
        String notABackup = json.writeValueAsString(Map.of("app", "something-else", "version", "9"));
        mvc.perform(restorePost().content(notABackup))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(backups);
    }

    @Test
    void restoreDefaultsToPreviewAndPassesTheSignedInAccount() throws Exception {
        when(backups.restore(eq(1L), any(), eq(true))).thenReturn(new RestoreResult(false, 2, 2, 0, 0));
        mvc.perform(restorePost().content(backupJson()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.applied").value(false));
        verify(backups).restore(eq(1L), any(), eq(true));
    }

    @Test
    void restoreAppliesWhenPreviewIsFalse() throws Exception {
        when(backups.restore(eq(1L), any(), eq(false))).thenReturn(new RestoreResult(true, 2, 2, 0, 0));
        mvc.perform(restorePost().param("preview", "false").content(backupJson()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.applied").value(true));
    }

    private MockHttpServletRequestBuilder restorePost() {
        return post("/api/backup/restore").with(csrf()).contentType(MediaType.APPLICATION_JSON);
    }

    private String backupJson() throws Exception {
        return json.writeValueAsString(new BackupFile(BackupFile.APP, BackupFile.VERSION, Instant.now(), List.of()));
    }
}
