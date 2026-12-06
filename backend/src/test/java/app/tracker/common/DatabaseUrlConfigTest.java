package app.tracker.common;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class DatabaseUrlConfigTest {

    @Test
    void neonStyleUrlBecomesJdbc() {
        var p = DatabaseUrlConfig.parse(
            "postgresql://app_user:p%40ss@ep-cool-1234.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require");
        assertThat(p.jdbcUrl()).isEqualTo("jdbc:postgresql://ep-cool-1234.ap-southeast-1.aws.neon.tech/neondb?sslmode=require");
        assertThat(p.user()).isEqualTo("app_user");
        assertThat(p.password()).isEqualTo("p@ss");
    }

    @Test
    void portAndPostgresSchemeWork() {
        var p = DatabaseUrlConfig.parse("postgres://u:pw@db.example.com:6543/tracker");
        assertThat(p.jdbcUrl()).isEqualTo("jdbc:postgresql://db.example.com:6543/tracker");
        assertThat(p.password()).isEqualTo("pw");
    }
}
