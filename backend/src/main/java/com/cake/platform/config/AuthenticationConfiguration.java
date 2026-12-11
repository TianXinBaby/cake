package com.cake.platform.config;

import java.time.Clock;
import java.util.Arrays;
import com.cake.platform.security.*;
import com.cake.platform.service.auth.AuthenticationService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.mybatis.spring.annotation.MapperScan;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.core.Ordered;
import org.springframework.core.env.Environment;
import org.springframework.context.annotation.*;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

@Configuration(proxyBeanMethods = false)
@Profile({"dev", "prod", "mysql-test"})
@EnableMethodSecurity
@MapperScan("com.cake.platform.mapper")
public class AuthenticationConfiguration {
    /** GET-only documentation resources of Springdoc/Knife4j; granted anonymously in dev/mysql-test only. */
    private static final String[] DOCUMENTATION_GET_PATHS = {
            "/doc.html", "/doc.html/**", "/webjars/**", "/v3/api-docs", "/v3/api-docs/**",
            "/v3/api-docs.yaml", "/swagger-ui.html", "/swagger-ui/**", "/knife4j/**", "/favicon.ico"};

    @Bean
    FilterRegistrationBean<RequestTraceFilter> authenticationRequestTrace(RequestTraceFilter filter) {
        var registration = new FilterRegistrationBean<>(filter);
        registration.setOrder(Ordered.HIGHEST_PRECEDENCE);
        return registration;
    }
    @Bean
    PasswordEncoder passwordEncoder() { return new BCryptPasswordEncoder(10); }
    @Bean
    JwtService jwtService(@Value("${cake.security.jwt-secret-base64:}") String key) {
        return new JwtService(key, Clock.systemUTC());
    }
    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http, AuthenticationService service, ObjectMapper json,
            Environment environment) throws Exception {
        boolean apiDocumentation = apiDocumentationEnabled(environment);
        http.csrf(csrf -> csrf.disable()).formLogin(form -> form.disable()).httpBasic(basic -> basic.disable())
                .logout(logout -> logout.disable()).requestCache(cache -> cache.disable())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint((req, res, error) -> AuthErrorResponses.write(json, req, res,
                                new AuthFailure(AuthErrorCode.UNAUTHENTICATED)))
                        .accessDeniedHandler((req, res, error) -> AuthErrorResponses.write(json, req, res,
                                new AuthFailure(AuthErrorCode.FORBIDDEN))))
                .authorizeHttpRequests(auth -> {
                    auth.requestMatchers(HttpMethod.POST, "/api/auth/login", "/api/auth/register").permitAll()
                            .requestMatchers(HttpMethod.GET, "/api/products", "/api/products/*", "/api/categories",
                                    "/api/merchants", "/api/merchants/*").permitAll();
                    if (apiDocumentation) {
                        auth.requestMatchers(HttpMethod.GET, DOCUMENTATION_GET_PATHS).permitAll();
                    } else {
                        // Production and any non-development profile: documentation and debug entry points are
                        // denied for every caller (including authenticated administrators), not merely unlinked.
                        auth.requestMatchers(DOCUMENTATION_GET_PATHS).denyAll();
                    }
                    auth.requestMatchers("/api/admin/**").hasRole("ADMIN")
                            .requestMatchers("/api/merchant/**").hasRole("MERCHANT")
                            .requestMatchers("/api/orders", "/api/orders/**").hasRole("CUSTOMER")
                            .anyRequest().authenticated();
                })
                .addFilterBefore(new JwtAuthenticationFilter(service, json), UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }

    /** Documentation and the debug UI are available only in dev and the isolated real-MySQL test profile. */
    private static boolean apiDocumentationEnabled(Environment environment) {
        String[] active = environment.getActiveProfiles();
        String[] profiles = active.length > 0 ? active : environment.getDefaultProfiles();
        return Arrays.stream(profiles).anyMatch(profile -> profile.equals("dev") || profile.equals("mysql-test"));
    }
}
