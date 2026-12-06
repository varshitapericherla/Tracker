package app.tracker.user;

import java.util.UUID;

import org.springframework.security.oauth2.jwt.Jwt;

/** The token's subject is the user's id. */
public final class CurrentUser {

    private CurrentUser() {}

    public static UUID id(Jwt jwt) {
        return UUID.fromString(jwt.getSubject());
    }
}
