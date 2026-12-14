package lab;

import io.restassured.response.Response;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * Lesson 3: query parameters, asserting on lists, pagination, sorting, data-driven tests.
 * These tests do not depend on exact counts, so they are safe on a shared classroom server.
 */
class SearchApiTest extends BaseApiTest {

    @Test
    @DisplayName("city filter returns only that city")
    void filterByCity() {
        given().spec(authSpec)
                .queryParam("city", "Chennai")
        .when()
                .get("/api/profiles")
        .then()
                .statusCode(200)
                .body("data.size()", greaterThanOrEqualTo(1))
                .body("data.city", everyItem(equalTo("Chennai")));
    }

    @Test
    @DisplayName("age range filter: every result is inside the range")
    void filterByAgeRange() {
        given().spec(authSpec)
                .queryParam("minAge", 25)
                .queryParam("maxAge", 28)
        .when()
                .get("/api/profiles")
        .then()
                .statusCode(200)
                .body("data.age", everyItem(allOf(greaterThanOrEqualTo(25), lessThanOrEqualTo(28))));
    }

    @ParameterizedTest(name = "gender={0}")
    @CsvSource({"Female", "Male"})
    void filterByGender_dataDriven(String gender) {
        given().spec(authSpec)
                .queryParam("gender", gender)
        .when()
                .get("/api/profiles")
        .then()
                .statusCode(200)
                .body("data.gender", everyItem(equalTo(gender)));
    }

    @Test
    @DisplayName("sort=-age returns ages from high to low (checked in Java)")
    void sortDescendingByAge() {
        List<Integer> ages = given().spec(authSpec)
                .queryParam("sort", "-age")
                .queryParam("limit", 50)
        .when()
                .get("/api/profiles")
        .then()
                .statusCode(200)
                .extract().jsonPath().getList("data.age", Integer.class);

        List<Integer> expected = new ArrayList<>(ages);
        expected.sort(Comparator.reverseOrder());
        assertEquals(expected, ages);
    }

    @Test
    @DisplayName("pagination: limit, page and the X-Total-Count header agree")
    void pagination() {
        Response r = given().spec(authSpec)
                .queryParam("limit", 5)
                .queryParam("page", 1)
        .when()
                .get("/api/profiles")
        .then()
                .statusCode(200)
                .body("data.size()", equalTo(5))
                .body("meta.limit", equalTo(5))
                .body("meta.page", equalTo(1))
                .extract().response();

        int total = r.path("meta.total");
        assertEquals(String.valueOf(total), r.header("X-Total-Count"));
    }

    @Test
    @DisplayName("GPath: find one element inside the list by its field")
    void gpathFind() {
        given().spec(authSpec)
                .queryParam("limit", 50)
        .when()
                .get("/api/profiles")
        .then()
                .statusCode(200)
                .body("data.find { it.name == 'Priya Sharma' }.city", equalTo("Chennai"));
    }

    @Test
    @DisplayName("bad query parameters return 400 with one detail per problem")
    void invalidQuery() {
        given().spec(authSpec)
                .queryParam("minAge", 15)
                .queryParam("gender", "robot")
        .when()
                .get("/api/profiles")
        .then()
                .statusCode(400)
                .body("error.details.size()", equalTo(2))
                .body("error.details.field", hasItems("minAge", "gender"));
    }
}
