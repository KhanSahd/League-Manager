package com.sahdkhan.leaguemanager.game;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.http.MediaType;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;
import static com.sahdkhan.leaguemanager.game.ExpoGateway.Status.*;
import static org.assertj.core.api.Assertions.assertThat;

class ExpoGatewayTest {
    @Test
    void acceptanceIsNotAReceipt() throws Exception {
        var json = new ObjectMapper();
        var result = ExpoGateway.parse(json.readTree("[{\"status\":\"ok\",\"id\":\"test\"}]"), null);
        assertThat(result.status()).isEqualTo(ACCEPTED);
        assertThat(result.ticket()).isEqualTo("test");
        assertThat(ExpoGateway.parse(json.readTree("{}"), "test").status()).isEqualTo(RETRY);
        assertThat(ExpoGateway.parse(json.readTree("{\"test\":{\"status\":\"ok\"}}"), "test").status()).isEqualTo(DELIVERED);
    }

    @Test
    void invalidTokensStopAndOnlyTransientErrorsRetry() throws Exception {
        var json = new ObjectMapper();
        var response = json.readTree("""
                {"a":{"status":"error","details":{"error":"DeviceNotRegistered"}},
                 "b":{"status":"error","details":{"error":"MessageRateExceeded"}},
                 "c":{"status":"error","details":{"error":"InvalidCredentials"}}}
                """);
        assertThat(ExpoGateway.parse(response, "a").status()).isEqualTo(UNREGISTERED);
        assertThat(ExpoGateway.parse(response, "b").status()).isEqualTo(RETRY);
        assertThat(ExpoGateway.parse(response, "c").status()).isEqualTo(FAILED);
    }

    @Test
    void sendsPrivateEnvelopeAndPollsTicketWithoutResending() {
        var builder = RestClient.builder().baseUrl("https://provider.invalid/push");
        var server = MockRestServiceServer.bindTo(builder).build();
        var client = new ExpoGateway(builder.build());
        var id = java.util.UUID.randomUUID();
        server.expect(requestTo("https://provider.invalid/push/send")).andExpect(content().json("""
                {"to":"fixture","title":"LockTalk","body":"Open the app to see a game update.",
                 "channelId":"games","ttl":3600,"sound":"default","data":{"deliveryId":"%s"}}
                """.formatted(id), true)).andRespond(withSuccess("""
                {"data":{"id":"ticket","status":"ok"}}
                """,MediaType.APPLICATION_JSON));
        server.expect(requestTo("https://provider.invalid/push/getReceipts")).andExpect(content().json("""
                {"ids":["ticket"]}
                """,true)).andRespond(withSuccess("""
                {"data":{"ticket":{"status":"ok"}}}
                """,MediaType.APPLICATION_JSON));
        assertThat(client.deliver("fixture",id,null).ticket()).isEqualTo("ticket");
        assertThat(client.deliver("fixture",id,"ticket").status()).isEqualTo(DELIVERED);
        server.verify();
    }
}
