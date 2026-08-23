CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE matches (
    id SERIAL PRIMARY KEY,
    status VARCHAR(20) NOT NULL
        CHECK (status IN ('waiting', 'active', 'finished')),
    current_player_id INT,
    winner_player_id INT,
    created_at TIMESTAMP DEFAULT NOW(),
    started_at TIMESTAMP,
    finished_at TIMESTAMP
);

CREATE TABLE players (
    id SERIAL PRIMARY KEY,
    match_id INT NOT NULL,
    user_id INT NOT NULL,
    turn_order INT NOT NULL,
    joined_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (match_id, user_id),

    FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

ALTER TABLE matches
    ADD CONSTRAINT fk_current_player FOREIGN KEY (current_player_id) REFERENCES players(id) ON DELETE SET NULL,
    ADD CONSTRAINT fk_winner_player FOREIGN KEY (winner_player_id) REFERENCES players(id) ON DELETE SET NULL;

CREATE TABLE cards (
    id SERIAL PRIMARY KEY,
    actual_color VARCHAR(20) NOT NULL,
    back_color_1 VARCHAR(20) NOT NULL,
    back_color_2 VARCHAR(20) NOT NULL,
    back_color_3 VARCHAR(20) NOT NULL
);

CREATE TABLE game_cards (
    match_id INT NOT NULL,
    card_id INT NOT NULL,
    player_id INT,
    status VARCHAR(20) NOT NULL
        CHECK (status IN ('draw_pile', 'tank', 'scored')),
    pile_position INT NOT NULL,
    updated_at TIMESTAMP DEFAULT NOW(),

    PRIMARY KEY (match_id, card_id),
    FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
    FOREIGN KEY (card_id) REFERENCES cards(id) ON DELETE CASCADE,
    FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
);

CREATE TABLE messages (
    id SERIAL PRIMARY KEY,
    match_id INT NOT NULL,
    player_id INT NOT NULL,
    content TEXT NOT NULL,
    sent_at TIMESTAMP DEFAULT NOW(),

    FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
    FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
);

CREATE INDEX idx_players_match ON players (match_id);
CREATE INDEX idx_game_cards_match ON game_cards (match_id);
CREATE INDEX idx_messages_match ON messages (match_id);
