package com.sahdkhan.leaguemanager.game;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.client.RestClientException;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@Component
class ExpoGateway {
    enum Status { ACCEPTED, DELIVERED, UNREGISTERED, FAILED, RETRY }
    record Outcome(Status status, String ticket) {
        Outcome(Status status) { this(status, null); }
    }
    private final RestClient client;

    @org.springframework.beans.factory.annotation.Autowired
    ExpoGateway(RestClient.Builder builder, @Value("${PUSH_EXPO_ACCESS_TOKEN:}") String accessToken) {
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(3000);
        factory.setReadTimeout(5000);
        builder.baseUrl("https://exp.host/--/api/v2/push").requestFactory(factory);
        if (!accessToken.isBlank()) builder.defaultHeader("Authorization", "Bearer " + accessToken);
        client = builder.build();
    }

    ExpoGateway(RestClient client) { this.client = client; }

    Outcome deliver(String token, UUID delivery, String ticket) {
        boolean receipt = ticket != null;
        var body = receipt ? Map.of("ids", List.of(ticket)) : Map.of(
                "to", token, "title", "LockTalk", "body", "Open the app to see a game update.",
                "sound", "default", "channelId", "games", "ttl", 3600,
                "data", Map.of("deliveryId", delivery));
        try {
            var response = client.post().uri(receipt ? "/getReceipts" : "/send")
                    .contentType(MediaType.APPLICATION_JSON).body(body).retrieve().body(JsonNode.class);
            if (response == null) return new Outcome(Status.RETRY);
            return parse(response.path("data"), ticket);
        } catch (RestClientResponseException e) {
            return new Outcome(e.getStatusCode().is5xxServerError() || e.getStatusCode().value() == 429
                    ? Status.RETRY : Status.FAILED);
        } catch (RestClientException e) {
            // Provider exceptions can include device identifiers. Never log raw errors.
            return new Outcome(Status.RETRY);
        }
    }

    static Outcome parse(JsonNode data, String ticket) {
        var item = ticket == null ? data : data.path(ticket);
        if (item.isArray()) item = item.path(0);
        if ("ok".equals(item.path("status").asText())) {
            if (ticket != null) return new Outcome(Status.DELIVERED);
            String id = item.path("id").asText("");
            if (!id.isBlank()) return new Outcome(Status.ACCEPTED, id);
        }
        if (!"error".equals(item.path("status").asText())) return new Outcome(Status.RETRY);
        return new Outcome(switch (item.path("details").path("error").asText()) {
            case "DeviceNotRegistered" -> Status.UNREGISTERED;
            case "MessageRateExceeded" -> Status.RETRY;
            default -> Status.FAILED;
        });
    }
}
