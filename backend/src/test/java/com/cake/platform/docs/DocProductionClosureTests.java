package com.cake.platform.docs;

import java.util.Properties;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.YamlPropertiesFactoryBean;
import org.springframework.core.io.ClassPathResource;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Static profile-closure checks: the production profile must disable Springdoc and Knife4j, while the
 * development profile must enable the same documentation entry points. No Spring context or database
 * is required.
 */
class DocProductionClosureTests {

    @Test
    void productionProfileClosesDocumentationAndDebugEntry() {
        Properties production = load("application-prod.yml");
        assertThat(production.getProperty("springdoc.api-docs.enabled")).isEqualTo("false");
        assertThat(production.getProperty("springdoc.swagger-ui.enabled")).isEqualTo("false");
        assertThat(production.getProperty("knife4j.enable")).isEqualTo("false");
        assertThat(production.getProperty("knife4j.production")).isEqualTo("true");
    }

    @Test
    void developmentProfileEnablesDocumentation() {
        Properties development = load("application-dev.yml");
        assertThat(development.getProperty("springdoc.api-docs.enabled")).isEqualTo("true");
        assertThat(development.getProperty("springdoc.swagger-ui.enabled")).isEqualTo("true");
        assertThat(development.getProperty("knife4j.enable")).isEqualTo("true");
        assertThat(development.getProperty("knife4j.setting.language")).isEqualTo("zh_cn");
    }

    private static Properties load(String classpathResource) {
        var factory = new YamlPropertiesFactoryBean();
        factory.setResources(new ClassPathResource(classpathResource));
        Properties properties = factory.getObject();
        assertThat(properties).as(classpathResource).isNotNull();
        return properties;
    }
}
