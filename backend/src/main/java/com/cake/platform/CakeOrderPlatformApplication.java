package com.cake.platform;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class CakeOrderPlatformApplication {

    public static void main(String[] args) {
        SpringApplication.run(CakeOrderPlatformApplication.class, args);
    }
}
