package com.sahdkhan.leaguemanager.auth;

import com.sahdkhan.leaguemanager.AbstractIntegrationTest;
import com.sahdkhan.leaguemanager.passwordReset.ResetToken;
import com.sahdkhan.leaguemanager.passwordReset.ResetTokenRepository;
import com.sahdkhan.leaguemanager.user.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import java.time.LocalDateTime;
import java.security.MessageDigest;
import java.util.Base64;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class AuthFlowTest extends AbstractIntegrationTest {

    @Test
    void missingOrInvalidSessionReturns401() {
        assertThat(rest.getForEntity("/api/me", String.class).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth("invalid");
        ResponseEntity<Map> response = rest.exchange("/api/me", HttpMethod.GET, new HttpEntity<>(headers), Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(response.getBody()).containsKey("message");
    }

    @Autowired private UserRepository users;
    @Autowired private ResetTokenRepository resetTokens;

    @Test
    void resetAcceptsOnlyAnUnexpiredTokenOnce() throws Exception {
        String email = UUID.randomUUID() + "@example.com";
        rest.postForEntity("/api/auth/register", registerRequest(email), Map.class);
        String raw = UUID.randomUUID().toString();
        ResetToken row = new ResetToken();
        row.setUser(users.findByEmail(email).orElseThrow());
        row.setToken(Base64.getUrlEncoder().withoutPadding().encodeToString(
                MessageDigest.getInstance("SHA-256").digest(raw.getBytes(java.nio.charset.StandardCharsets.UTF_8))));
        row.setExpiresAt(LocalDateTime.now().minusMinutes(1));
        resetTokens.save(row);
        String url = "/api/password-reset/reset-password";
        Map<String, String> body = Map.of("token", raw, "password", "updated-password");
        assertThat(rest.postForEntity(url, body, Map.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        row.setExpiresAt(LocalDateTime.now().plusMinutes(1));
        resetTokens.save(row);
        assertThat(rest.postForEntity(url, Map.of("token", raw, "password", ""), Map.class)
                .getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(rest.postForEntity(url, body, Map.class).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(rest.postForEntity(url, body, Map.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(rest.postForEntity("/api/auth/login", Map.of("email", email, "password", "updated-password"),
                Map.class).getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    private Map<String, String> registerRequest(String email) {
        return Map.of(
                "firstName", "Test",
                "lastName", "User",
                "email", email,
                "password", "correct-password"
        );
    }

    @Test
    void registerThenLogin_returnsUsableToken() {
        String email = "player-" + UUID.randomUUID() + "@example.com";

        ResponseEntity<Map> registerResponse = rest.postForEntity(
                "/api/auth/register", registerRequest(email), Map.class);
        assertThat(registerResponse.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(registerResponse.getBody()).containsKey("token");

        ResponseEntity<Map> loginResponse = rest.postForEntity(
                "/api/auth/login",
                Map.of("email", email, "password", "correct-password"),
                Map.class);
        assertThat(loginResponse.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(loginResponse.getBody()).containsKey("token");
    }

    @Test
    void login_withWrongPassword_returns401() {
        String email = "player-" + UUID.randomUUID() + "@example.com";
        rest.postForEntity("/api/auth/register", registerRequest(email), Map.class);

        ResponseEntity<Map> response = rest.postForEntity(
                "/api/auth/login",
                Map.of("email", email, "password", "wrong-password"),
                Map.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void register_withDuplicateEmail_returns400() {
        String email = "player-" + UUID.randomUUID() + "@example.com";
        rest.postForEntity("/api/auth/register", registerRequest(email), Map.class);

        ResponseEntity<Map> response = rest.postForEntity(
                "/api/auth/register", registerRequest(email), Map.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void register_withBlankName_returns400() {
        Map<String, String> invalid = Map.of(
                "firstName", "",
                "lastName", "User",
                "email", "player-" + UUID.randomUUID() + "@example.com",
                "password", "correct-password"
        );

        ResponseEntity<Map> response = rest.postForEntity("/api/auth/register", invalid, Map.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void usersEndpoint_noLongerExists() {
        ResponseEntity<String> response = rest.getForEntity("/api/auth/users", String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }
}
