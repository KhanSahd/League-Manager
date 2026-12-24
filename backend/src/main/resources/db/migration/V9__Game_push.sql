CREATE TABLE push_device (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    generation UUID NOT NULL DEFAULT gen_random_uuid(),
    token VARCHAR(256) NOT NULL UNIQUE,
    refreshed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (id, user_id)
);
CREATE TABLE push_subscription (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id UUID NOT NULL,
    user_id UUID NOT NULL,
    league_id UUID NOT NULL,
    team_id UUID,
    UNIQUE (device_id, league_id),
    FOREIGN KEY (device_id, user_id) REFERENCES push_device(id, user_id) ON DELETE CASCADE,
    FOREIGN KEY (user_id, league_id) REFERENCES league_member(user_id, league_id) ON DELETE CASCADE,
    FOREIGN KEY (league_id, team_id) REFERENCES team(league_id, id) ON DELETE CASCADE
);
CREATE INDEX ix_push_scope ON push_subscription(league_id, team_id);
CREATE TABLE push_delivery (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subscription_id UUID NOT NULL REFERENCES push_subscription(id) ON DELETE CASCADE,
    game_id UUID NOT NULL REFERENCES game(id) ON DELETE CASCADE,
    revision BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    due TIMESTAMPTZ DEFAULT now(),
    attempts INT NOT NULL DEFAULT 0,
    ticket TEXT,
    token_generation UUID,
    outcome TEXT,
    UNIQUE(subscription_id, game_id, revision)
);
CREATE INDEX ix_push_due ON push_delivery(due) WHERE due IS NOT NULL;
