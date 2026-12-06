package app.tracker.common;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.stream.Collectors;

import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;

import com.zaxxer.hikari.HikariDataSource;

/**
 * Hosted databases (Neon, Render, Heroku-style) hand out one connection string:
 * {@code postgresql://user:password@host/db?sslmode=require}. When DATABASE_URL is set,
 * we turn it into a JDBC data source, so it can be pasted as-is. Without it, the usual
 * DB_URL / DB_USER / DB_PASSWORD settings are used (local development).
 */
@Configuration
@ConditionalOnExpression("'${DATABASE_URL:}' != ''")
public class DatabaseUrlConfig {

    @Bean
    @ConfigurationProperties("spring.datasource.hikari")
    HikariDataSource dataSource(Environment env) {
        Parsed p = parse(env.getRequiredProperty("DATABASE_URL"));
        HikariDataSource ds = new HikariDataSource();
        ds.setJdbcUrl(p.jdbcUrl());
        ds.setUsername(p.user());
        ds.setPassword(p.password());
        return ds;
    }

    record Parsed(String jdbcUrl, String user, String password) {}

    static Parsed parse(String url) {
        URI u = URI.create(url.trim().replaceFirst("^postgres(ql)?://", "http://"));
        String[] userInfo = u.getRawUserInfo() == null ? new String[] {"", ""} : u.getRawUserInfo().split(":", 2);
        // pgjdbc understands sslmode; Neon's channel_binding is a libpq option it doesn't know.
        String query = u.getRawQuery() == null ? "" : Arrays.stream(u.getRawQuery().split("&"))
            .filter(kv -> !kv.startsWith("channel_binding="))
            .collect(Collectors.joining("&"));
        String jdbc = "jdbc:postgresql://" + u.getHost() + (u.getPort() > 0 ? ":" + u.getPort() : "")
            + u.getRawPath() + (query.isEmpty() ? "" : "?" + query);
        return new Parsed(jdbc, decode(userInfo[0]), userInfo.length > 1 ? decode(userInfo[1]) : "");
    }

    private static String decode(String s) {
        return URLDecoder.decode(s, StandardCharsets.UTF_8);
    }
}
