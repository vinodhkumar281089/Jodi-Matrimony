package lab;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;

import java.util.Map;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.*;

/**
 * Lesson 5: a business workflow with TWO users. Anita sends an interest, Vikram accepts it.
 * Look at the Inspector's Database tab while this runs: the interests table changes row by row.
 */
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class InterestFlowApiTest extends BaseApiTest {

    static String anita, vikram;
    static int anitaProfile, vikramProfile, interestId;

    @BeforeAll
    static void twoUsersWithProfiles() {
        anita = registerAndLogin(uniqueEmail());
        anitaProfile = createProfile(anita, sampleProfile("Anita Rao", "Female"));
        vikram = registerAndLogin(uniqueEmail());
        vikramProfile = createProfile(vikram, sampleProfile("Vikram Joshi", "Male"));
    }

    @Test
    @Order(1)
    @DisplayName("Anita sends an interest to Vikram: 201, status pending")
    void sendInterest() {
        interestId = given().spec(spec)
                .header("Authorization", "Bearer " + anita)
                .body(Map.of("message", "Hello Vikram!"))
        .when()
                .post("/api/profiles/{id}/interests", vikramProfile)
        .then()
                .statusCode(201)
                .body("data.status", equalTo("pending"))
                .body("data.from.name", equalTo("Anita Rao"))
                .body("data.to.name", equalTo("Vikram Joshi"))
                .extract().path("data.id");
    }

    @Test
    @Order(2)
    @DisplayName("sending it again returns 409")
    void duplicateInterest() {
        given().spec(spec)
                .header("Authorization", "Bearer " + anita)
        .when()
                .post("/api/profiles/{id}/interests", vikramProfile)
        .then()
                .statusCode(409)
                .body("error.code", equalTo("ALREADY_SENT"));
    }

    @Test
    @Order(3)
    @DisplayName("Vikram sees it in his received box")
    void receiverSeesInterest() {
        given().spec(spec)
                .header("Authorization", "Bearer " + vikram)
                .queryParam("box", "received")
        .when()
                .get("/api/interests")
        .then()
                .statusCode(200)
                .body("data.id", hasItem(interestId));
    }

    @Test
    @Order(4)
    @DisplayName("the sender cannot accept her own interest: 403")
    void senderCannotAccept() {
        given().spec(spec)
                .header("Authorization", "Bearer " + anita)
                .body(Map.of("status", "accepted"))
        .when()
                .put("/api/interests/{id}", interestId)
        .then()
                .statusCode(403);
    }

    @Test
    @Order(5)
    @DisplayName("Vikram accepts: 200, status accepted")
    void receiverAccepts() {
        given().spec(spec)
                .header("Authorization", "Bearer " + vikram)
                .body(Map.of("status", "accepted"))
        .when()
                .put("/api/interests/{id}", interestId)
        .then()
                .statusCode(200)
                .body("data.status", equalTo("accepted"))
                .body("data.respondedAt", notNullValue());
    }

    @Test
    @Order(6)
    @DisplayName("deciding twice returns 409")
    void cannotDecideTwice() {
        given().spec(spec)
                .header("Authorization", "Bearer " + vikram)
                .body(Map.of("status", "declined"))
        .when()
                .put("/api/interests/{id}", interestId)
        .then()
                .statusCode(409)
                .body("error.code", equalTo("ALREADY_DECIDED"));
    }

    @Test
    @Order(7)
    @DisplayName("sending an interest to yourself is a business-rule error: 422")
    void interestToSelf() {
        given().spec(spec)
                .header("Authorization", "Bearer " + anita)
        .when()
                .post("/api/profiles/{id}/interests", anitaProfile)
        .then()
                .statusCode(422)
                .body("error.code", equalTo("CANNOT_SELF_INTEREST"));
    }
}
