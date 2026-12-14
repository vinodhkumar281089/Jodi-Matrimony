package lab;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static io.restassured.RestAssured.given;
import static io.restassured.module.jsv.JsonSchemaValidator.matchesJsonSchemaInClasspath;
import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;

/** Lesson 6: contract testing. Validate the SHAPE of a response, map it to a Java object, and check speed. */
class ContractApiTest extends BaseApiTest {

    @Test
    @DisplayName("GET /api/profiles/1 matches the JSON schema")
    void responseMatchesSchema() {
        given().spec(authSpec)
        .when()
                .get("/api/profiles/1")
        .then()
                .statusCode(200)
                .body(matchesJsonSchemaInClasspath("profile-response-schema.json"));
    }

    @Test
    @DisplayName("deserialize one profile into a Java object")
    void deserializeToPojo() {
        Profile p = given().spec(authSpec)
        .when()
                .get("/api/profiles/1")
        .then()
                .statusCode(200)
                .extract().jsonPath().getObject("data", Profile.class);

        assertEquals(1, p.id);
        assertEquals("Priya Sharma", p.name);
        assertTrue(p.age >= 18, "age must be an adult age");
    }

    @Test
    @DisplayName("deserialize a list and check a rule across every element")
    void deserializeList() {
        List<Profile> all = given().spec(authSpec)
                .queryParam("limit", 50)
        .when()
                .get("/api/profiles")
        .then()
                .statusCode(200)
                .extract().jsonPath().getList("data", Profile.class);

        assertFalse(all.isEmpty());
        all.forEach(p -> {
            assertTrue(p.age >= 18 && p.age <= 70, p.name + " has an invalid age " + p.age);
            assertNotNull(p.city);
        });
    }

    @Test
    @DisplayName("listing responds quickly")
    void responseTime() {
        given().spec(authSpec)
        .when()
                .get("/api/profiles")
        .then()
                .statusCode(200)
                .time(lessThan(1000L));
    }

    @Test
    @DisplayName("response headers carry useful metadata")
    void headers() {
        given().spec(authSpec)
        .when()
                .get("/api/profiles")
        .then()
                .statusCode(200)
                .contentType("application/json")
                .header("X-Total-Count", not(emptyOrNullString()))
                .header("X-Request-Id", notNullValue());
    }
}
