CREATE TABLE facebook_media_approval (
    post_id VARCHAR(150) PRIMARY KEY,
    approved_until DATE NOT NULL,
    rights_reference VARCHAR(100) NOT NULL
);
CREATE TABLE facebook_media (
    post_id VARCHAR(150) PRIMARY KEY,
    object_prefix VARCHAR(200) NOT NULL,
    refreshed_at TIMESTAMP NOT NULL,
    width_px INT NOT NULL,
    height_px INT NOT NULL
);
