package lab;

import io.restassured.http.ContentType;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

/**
 * Lesson 7: how a token is requested and how it travels in the next request.
 * Watch the Inspector: the token call and the call that uses it show up one after the other.
 */
class TokenApiTest extends BaseApiTest {

    private static final String EMAIL = "priya.sharma@example.com";
    private static final String DEMO_PASSWORD = "Test@1234";

    @Test
    @DisplayName("Step 1: request a token with a JSON body (OAuth-style response)")
    void tokenWithJsonBody() {
        given().spec(spec)
                .body(Map.of("email", EMAIL, "password", DEMO_PASSWORD))
        .when()
                .post("/api/auth/token")
        .then()
                .statusCode(200)
                .body("access_token", hasLength(32))
                .body("token_type", equalTo("Bearer"))
                .body("expires_in", greaterThan(0));
    }

    @Test
    @DisplayName("Step 1 (alternative): request a token with a form body, like real OAuth servers")
    void tokenWithFormBody() {
        given()
                .contentType(ContentType.URLENC)
                .formParam("grant_type", "password")
                .formParam("username", EMAIL)
                .formParam("password", DEMO_PASSWORD)
        .when()
                .post("/api/auth/token")
        .then()
                .statusCode(200)
                .body("access_token", notNullValue())
                .body("token_type", equalTo("Bearer"));
    }

    @Test
    @DisplayName("Step 2: send the token in the Authorization header of the next request")
    void useTheToken() {
        String token = given().spec(spec)
                .body(Map.of("email", EMAIL, "password", DEMO_PASSWORD))
        .when()
                .post("/api/auth/token")
        .then()
                .statusCode(200)
                .extract().path("access_token");

        given().spec(spec)
                .header("Authorization", "Bearer " + token)
        .when()
                .get("/api/auth/me")
        .then()
                .statusCode(200)
                .body("data.email", equalTo(EMAIL));
    }

    @Test
    @DisplayName("A token request with the wrong password returns 401")
    void wrongPassword() {
        given().spec(spec)
                .body(Map.of("email", EMAIL, "password", "wrong-pass1"))
        .when()
                .post("/api/auth/token")
        .then()
                .statusCode(401)
                .body("error.code", equalTo("INVALID_CREDENTIALS"));
    }

    @Test
    @DisplayName("An unsupported grant_type returns 400 and names the field")
    void unsupportedGrantType() {
        given()
                .contentType(ContentType.URLENC)
                .formParam("grant_type", "client_credentials")
                .formParam("username", EMAIL)
                .formParam("password", DEMO_PASSWORD)
        .when()
                .post("/api/auth/token")
        .then()
                .statusCode(400)
                .body("error.code", equalTo("UNSUPPORTED_GRANT_TYPE"))
                .body("error.details[0].field", equalTo("grant_type"));
    }

    @Test
    @DisplayName("Without a token a profile read returns 401 (only while the teacher's token mode is on)")
    void profileReadNeedsToken() {
        boolean tokenMode = given().spec(spec).when().get("/api/settings").then().statusCode(200)
                .extract().path("data.requireToken");
        assumeTrue(tokenMode, "Token mode is switched off by the teacher, so this test is skipped");

        given().spec(spec)
        .when()
                .get("/api/profiles")
        .then()
                .statusCode(401)
                .body("error.code", equalTo("UNAUTHORIZED"));
    }

    @Test
    @DisplayName("A made-up token returns 401 INVALID_TOKEN")
    void madeUpToken() {
        given().spec(spec)
                .header("Authorization", "Bearer 00000000000000000000000000000000")
        .when()
                .get("/api/auth/me")
        .then()
                .statusCode(401)
                .body("error.code", equalTo("INVALID_TOKEN"));
    }

    @Test
    @DisplayName("The wrong scheme (Basic instead of Bearer) returns 401 UNAUTHORIZED")
    void wrongScheme() {
        given().spec(spec)
                .header("Authorization", "Basic abc123")
        .when()
                .get("/api/auth/me")
        .then()
                .statusCode(401)
                .body("error.code", equalTo("UNAUTHORIZED"));
    }

    @Test
    @DisplayName("A token stops working after logout")
    void tokenDiesAfterLogout() {
        String token = registerAndLogin(uniqueEmail());

        given().spec(spec).header("Authorization", "Bearer " + token)
                .when().post("/api/auth/logout").then().statusCode(204);

        given().spec(spec).header("Authorization", "Bearer " + token)
                .when().get("/api/auth/me").then().statusCode(401);
    }

    // Exercise (see README): ask your teacher to set the token lifetime to 30 seconds in the Inspector
    // ("Token settings"). Request a token, call GET /api/auth/me (200), Thread.sleep(31_000), call it
    // again and assert 401 with error.code TOKEN_EXPIRED. Then request a new token and call it a third time.
}
