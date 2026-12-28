package com.sahdkhan.leaguemanager.game;

import org.springframework.core.io.ClassPathResource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class WatchController {
    @GetMapping("/api/signup")
    ResponseEntity<ClassPathResource> signup() { return asset("signup.html","text/html"); }

    @GetMapping("/api/signup.js")
    ResponseEntity<ClassPathResource> signupScript() { return asset("signup.js","text/javascript"); }

    @GetMapping("/api/watch")
    ResponseEntity<ClassPathResource> page() { return asset("index.html","text/html"); }

    @GetMapping("/api/watch.css")
    ResponseEntity<ClassPathResource> css() { return asset("watch.css","text/css"); }

    @GetMapping("/api/watch.js")
    ResponseEntity<ClassPathResource> script() { return asset("watch.js","text/javascript"); }

    private ResponseEntity<ClassPathResource> asset(String name, String type) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .header("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
                .header("Referrer-Policy","no-referrer")
                .header("X-Robots-Tag","noindex, nofollow, noarchive")
                .contentType(MediaType.parseMediaType(type+";charset=UTF-8"))
                .body(new ClassPathResource("watch/"+name));
    }
}
