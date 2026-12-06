package app.tracker.common;

import java.time.Instant;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Tiny endpoint the app calls to check the backend is reachable. */
@RestController
@RequestMapping("/api")
public class PingController {

    public record Pong(String status, String app, Instant time) {}

    @GetMapping("/ping")
    public Pong ping() {
        return new Pong("ok", "tracker-backend", Instant.now());
    }
}
