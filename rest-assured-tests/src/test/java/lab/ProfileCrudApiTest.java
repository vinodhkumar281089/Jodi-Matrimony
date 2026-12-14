package lab;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;

import java.util.Map;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.*;

/**
 * Lesson 2: a full CRUD flow where one call feeds the next.
 * POST gives us an id, and every later call uses it in the path.
 */
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class ProfileCrudApiTest extends BaseApiTest {

    static String token;
    static int profileId;

    @BeforeAll
    static void login() {
        token = registerAndLogin(uniqueEmail());
    }

    @Test
    @Order(1)
    void createProfile_returns201AndLocationHeader() {
        profileId = given().spec(spec)
                .header("Authorization", "Bearer " + token)
                .body(sampleProfile("Asha Verma", "Female"))
        .when()
                .post("/api/profiles")
        .then()
                .statusCode(201)
                .header("Location", containsString("/api/profiles/"))
                .body("data.name", equalTo("Asha Verma"))
                .body("data.city", equalTo("Chennai"))
                .body("data.id", notNullValue())
                .extract().path("data.id");
    }

    @Test
    @Order(2)
    void getProfile_usesPathParameter() {
        given().spec(authSpec)
                .pathParam("id", profileId)
        .when()
                .get("/api/profiles/{id}")
        .then()
                .statusCode(200)
                .body("data.id", equalTo(profileId))
                .body("data.profession", equalTo("QA Engineer"));
    }

    @Test
    @Order(3)
    void creatingSecondProfile_returns409() {
        given().spec(spec)
                .header("Authorization", "Bearer " + token)
                .body(sampleProfile("Second Try", "Female"))
        .when()
                .post("/api/profiles")
        .then()
                .statusCode(409)
                .body("error.code", equalTo("PROFILE_EXISTS"));
    }

    @Test
    @Order(4)
    void put_replacesTheWholeProfile() {
        Map<String, Object> full = sampleProfile("Asha Verma", "Female");
        full.put("city", "Coimbatore");
        full.put("about", "Loves filter coffee.");

        given().spec(spec)
                .header("Authorization", "Bearer " + token)
                .body(full)
        .when()
                .put("/api/profiles/{id}", profileId)
        .then()
                .statusCode(200)
                .body("data.city", equalTo("Coimbatore"))
                .body("data.about", equalTo("Loves filter coffee."));
    }

    @Test
    @Order(5)
    void put_withMissingFields_returns400() {
        given().spec(spec)
                .header("Authorization", "Bearer " + token)
                .body(Map.of("name", "Only a name"))
        .when()
                .put("/api/profiles/{id}", profileId)
        .then()
                .statusCode(400)
                .body("error.details.field", hasItems("age", "gender", "city"));
    }

    @Test
    @Order(6)
    void patch_changesOnlyTheFieldsYouSend() {
        given().spec(spec)
                .header("Authorization", "Bearer " + token)
                .body(Map.of("profession", "Test Architect"))
        .when()
                .patch("/api/profiles/{id}", profileId)
        .then()
                .statusCode(200)
                .body("data.profession", equalTo("Test Architect"))
                .body("data.city", equalTo("Coimbatore"));   // untouched by the PATCH
    }

    @Test
    @Order(7)
    void delete_returns204WithEmptyBody() {
        given().spec(spec)
                .header("Authorization", "Bearer " + token)
        .when()
                .delete("/api/profiles/{id}", profileId)
        .then()
                .statusCode(204)
                .body(emptyOrNullString());
    }

    @Test
    @Order(8)
    void getAfterDelete_returns404() {
        given().spec(authSpec)
        .when()
                .get("/api/profiles/{id}", profileId)
        .then()
                .statusCode(404)
                .body("error.code", equalTo("NOT_FOUND"));
    }
}
