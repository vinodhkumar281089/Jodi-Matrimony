package lab;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.*;

/** Lesson 1: status codes, JSON body assertions, and what a good error response looks like. */
class AuthApiTest extends BaseApiTest {

    @Test
    @DisplayName("Register a new user returns 201 and never leaks the password")
    void registerNewUser() {
        String email = uniqueEmail();

        given().spec(spec)
                .body(Map.of("name", "Test Student", "email", email, "password", PASSWORD))
        .when()
                .post("/api/auth/register")
        .then()
                .statusCode(201)
                .body("data.email", equalTo(email))
                .body("data.id", notNullValue())
                .body("data", not(hasKey("password")))
                .body("data", not(hasKey("passwordHash")));
    }

    @Test
    @DisplayName("Registering the same email twice returns 409 Conflict")
    void duplicateEmail() {
        String email = uniqueEmail();
        Map<String, String> body = Map.of("name", "Test Student", "email", email, "password", PASSWORD);

        given().spec(spec).body(body).when().post("/api/auth/register").then().statusCode(201);

        given().spec(spec).body(body)
        .when()
                .post("/api/auth/register")
        .then()
                .statusCode(409)
                .body("error.code", equalTo("EMAIL_EXISTS"));
    }

    @Test
    @DisplayName("Invalid input returns 400 and names every bad field")
    void invalidRegistration() {
        given().spec(spec)
                .body(Map.of("name", "X", "email", "not-an-email", "password", "abc"))
        .when()
                .post("/api/auth/register")
        .then()
                .statusCode(400)
                .body("error.code", equalTo("VALIDATION_ERROR"))
                .body("error.details.field", hasItems("name", "email", "password"));
    }

    @Test
    @DisplayName("Login returns a 32 character token")
    void loginReturnsToken() {
        given().spec(spec)
                .body(Map.of("email", "priya.sharma@example.com", "password", "Test@1234"))
        .when()
                .post("/api/auth/login")
        .then()
                .statusCode(200)
                .body("data.token", notNullValue())
                .body("data.token.length()", equalTo(32))
                .body("data.user.name", equalTo("Priya Sharma"));
    }

    @Test
    @DisplayName("Wrong password returns 401 with a deliberately vague message")
    void wrongPassword() {
        given().spec(spec)
                .body(Map.of("email", "priya.sharma@example.com", "password", "wrong-pass1"))
        .when()
                .post("/api/auth/login")
        .then()
                .statusCode(401)
                .body("error.code", equalTo("INVALID_CREDENTIALS"));
    }

    @Test
    @DisplayName("A protected endpoint without a token returns 401")
    void meWithoutToken() {
        given().spec(spec)
        .when()
                .get("/api/auth/me")
        .then()
                .statusCode(401)
                .body("error.code", equalTo("UNAUTHORIZED"));
    }

    @Test
    @DisplayName("Token from login works on a protected endpoint")
    void meWithToken() {
        String email = uniqueEmail();
        String token = registerAndLogin(email);

        given().spec(spec)
                .header("Authorization", "Bearer " + token)
        .when()
                .get("/api/auth/me")
        .then()
                .statusCode(200)
                .body("data.email", equalTo(email))
                .body("data.profileId", nullValue());
    }
}
