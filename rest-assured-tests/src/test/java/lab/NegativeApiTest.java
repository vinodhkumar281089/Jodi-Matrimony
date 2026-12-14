package lab;

import io.restassured.http.ContentType;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.util.Map;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.*;

/** Lesson 4: negative testing. Good testers spend as much time on what should fail as on what should work. */
class NegativeApiTest extends BaseApiTest {

    @ParameterizedTest(name = "{0} {1} (token: {3}) returns {2}")
    @CsvSource({
            "GET,    /api/profiles/9999,        404, true",
            "GET,    /api/profiles/abc,         400, true",
            "GET,    /api/profiles/1,           401, false",
            "GET,    /api/does-not-exist,       404, false",
            "DELETE, /api/profiles,             405, false",
            "GET,    /api/auth/me,              401, false",
            "GET,    /api/debug/status/418,     418, false",
            "GET,    /api/debug/status/503,     503, false",
    })
    @DisplayName("status code matrix")
    void statusCodeMatrix(String method, String path, int expected, boolean withToken) {
        given().spec(withToken ? authSpec : spec)
        .when()
                .request(method, path)
        .then()
                .statusCode(expected);
    }

    @Test
    @DisplayName("a made-up token is rejected differently from a missing token")
    void invalidToken() {
        given().spec(spec)
                .header("Authorization", "Bearer 00000000000000000000000000000000")
        .when()
                .get("/api/auth/me")
        .then()
                .statusCode(401)
                .body("error.code", equalTo("INVALID_TOKEN"));
    }

    @Test
    @DisplayName("invalid profile fields: every problem is reported at once")
    void invalidProfile() {
        String token = registerAndLogin(uniqueEmail());
        Map<String, Object> bad = sampleProfile("A", "female");   // name too short, gender in wrong case
        bad.put("age", 15);                                         // too young
        bad.put("pet", "dog");                                      // unknown field

        given().spec(spec)
                .header("Authorization", "Bearer " + token)
                .body(bad)
        .when()
                .post("/api/profiles")
        .then()
                .statusCode(400)
                .body("error.details.field", hasItems("name", "age", "gender", "pet"));
    }

    @Test
    @DisplayName("sending JSON with the wrong Content-Type returns 415")
    void wrongContentType() {
        given()
                .contentType(ContentType.TEXT)
                .body("{\"email\":\"a@b.co\",\"password\":\"x\"}")
        .when()
                .post("/api/auth/login")
        .then()
                .statusCode(415)
                .body("error.code", equalTo("UNSUPPORTED_MEDIA_TYPE"));
    }

    @Test
    @DisplayName("malformed JSON returns 400 INVALID_JSON")
    void malformedJson() {
        given()
                .contentType(ContentType.JSON)
                .body("{\"email\": ")
        .when()
                .post("/api/auth/login")
        .then()
                .statusCode(400)
                .body("error.code", equalTo("INVALID_JSON"));
    }

    @Test
    @DisplayName("you cannot delete somebody else's profile: 403 Forbidden")
    void cannotDeleteOthersProfile() {
        String owner = registerAndLogin(uniqueEmail());
        int ownerProfile = createProfile(owner, sampleProfile("Owner Person", "Female"));
        String intruder = registerAndLogin(uniqueEmail());

        given().spec(spec)
                .header("Authorization", "Bearer " + intruder)
        .when()
                .delete("/api/profiles/{id}", ownerProfile)
        .then()
                .statusCode(403)
                .body("error.code", equalTo("FORBIDDEN"));

        // and the profile is still there
        given().spec(authSpec).when().get("/api/profiles/{id}", ownerProfile).then().statusCode(200);
    }

    @Test
    @DisplayName("timeout testing: a 1 second endpoint answers inside a sensible window")
    void slowEndpoint() {
        given().spec(spec)
        .when()
                .get("/api/debug/delay/1000")
        .then()
                .statusCode(200)
                .time(both(greaterThan(900L)).and(lessThan(3000L)));
    }
}
