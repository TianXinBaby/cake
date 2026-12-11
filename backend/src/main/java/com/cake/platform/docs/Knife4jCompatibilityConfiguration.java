package com.cake.platform.docs;

import com.github.xiaoymin.knife4j.spring.configuration.Knife4jProperties;
import com.github.xiaoymin.knife4j.spring.extension.Knife4jOpenApiCustomizer;
import io.swagger.v3.oas.models.OpenAPI;
import org.springdoc.core.properties.SpringDocConfigProperties;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

/**
 * knife4j-openapi3-jakarta-spring-boot-starter 4.5.0 was compiled against springdoc 2.3.0, where
 * {@code SpringDocConfigProperties#getGroupConfigs()} returned {@code java.util.List}; springdoc 2.9.1
 * returns {@code java.util.Set}. The inherited {@code Knife4jOpenApiCustomizer#customise} therefore
 * throws {@code NoSuchMethodError} and makes {@code GET /v3/api-docs} fail with 500. Registering a
 * replacement bean of the same type (the auto-configuration is {@code @ConditionalOnMissingBean}) keeps
 * the rest of knife4j and the /doc.html front-end working; the Knife4j UI only needs the springdoc
 * document and does not require the group {@code x-openapi} extension metadata that hook used to add.
 */
@Configuration(proxyBeanMethods = false)
@Profile({"dev", "prod", "mysql-test"})
public class Knife4jCompatibilityConfiguration {

    @Bean
    @ConditionalOnProperty(name = "knife4j.enable", havingValue = "true")
    Knife4jOpenApiCustomizer knife4jOpenApiCustomizer(Knife4jProperties knife4jProperties,
            SpringDocConfigProperties springDocConfigProperties) {
        return new CompatibleKnife4jOpenApiCustomizer(knife4jProperties, springDocConfigProperties);
    }

    /** Only the binary-incompatible customization hook is replaced; the rest of the parent is untouched. */
    static final class CompatibleKnife4jOpenApiCustomizer extends Knife4jOpenApiCustomizer {
        CompatibleKnife4jOpenApiCustomizer(Knife4jProperties knife4jProperties,
                SpringDocConfigProperties springDocConfigProperties) {
            super(knife4jProperties, springDocConfigProperties);
        }

        @Override
        public void customise(OpenAPI openApi) {
            // Intentionally empty: see the class Javadoc for the springdoc 2.9.1 binary mismatch.
        }
    }
}
