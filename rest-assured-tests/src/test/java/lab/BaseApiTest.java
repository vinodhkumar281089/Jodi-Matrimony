package lab;

import io.restassured.RestAssured;
import io.restassured.config.HttpClientConfig;
import io.restassured.config.RestAssuredConfig;
import io.restassured.builder.RequestSpecBuilder;
import io.restassured.http.ContentType;
import io.restassured.specification.RequestSpecification;
import org.junit.jupiter.api.BeforeAll;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

import static io.restassured.RestAssured.given;

/**
 * Shared setup for every test class.
 *
 * Run against the hosted server:  mvn test -DbaseUrl=https://YOUR-APP.onrender.com
 * Run against another machine:   mvn test -DbaseUrl=http://192.168.1.20:3000
 * Watch your calls in slow motion: mvn test -DslowMs=800
 * Reset the server first (ONLY when you are alone on the server): mvn test -DresetData=true
 */
public abstract class BaseApiTest {

    protected static final String PASSWORD = "Secret123";

    /** Reusable "given" part: base URL, JSON in, JSON out. Start every test with given().spec(spec). */
    protected static RequestSpecification spec;

    /**
     * Same as spec, plus "Authorization: Bearer <token>". Profile reads need a token while the teacher's
     * token mode is on (the default), so most GET tests use given().spec(authSpec).
     */
    protected static RequestSpecification authSpec;

    @BeforeAll
    static void configure() {
        String baseUrl = System.getProperty("baseUrl", "http://localhost:3000");
        RestAssured.baseURI = baseUrl;

        // Free hosts put the server to sleep when idle; the first request can take up to a minute.
        RestAssured.config = RestAssuredConfig.config().httpClient(HttpClientConfig.httpClientConfig()
                .setParam("http.connection.timeout", 90_000)
                .setParam("http.socket.timeout", 90_000));

        // Print the full request and response, but only when an assertion fails.
        RestAssured.enableLoggingOfRequestAndResponseIfValidationFails();

        RequestSpecBuilder builder = new RequestSpecBuilder()
                .setBaseUri(baseUrl)
                .setContentType(ContentType.JSON)
                .setAccept(ContentType.JSON);

        // Optional: ask the server to pause between its steps so the Inspector animates your call.
        String slowMs = System.getProperty("slowMs");
        if (slowMs != null) {
            builder.addHeader("X-Slow-Mode", slowMs);
        }
        spec = builder.build();

        // Wake the server up (harmless when it is already awake).
        given().when().get("/api/health").then().statusCode(200);

        if (Boolean.getBoolean("resetData")) {
            String adminKey = System.getProperty("adminKey", "");
            given().header("X-Admin-Key", adminKey).when().post("/api/admin/reset").then().statusCode(200);
        }

        // Every test class gets its own throw-away user and token (valid 10 minutes by default).
        String readerToken = registerAndLogin(uniqueEmail());
        authSpec = new RequestSpecBuilder().addRequestSpecification(spec)
                .addHeader("Authorization", "Bearer " + readerToken)
                .build();
    }

    // ---------- helpers used by several test classes ----------

    protected static String uniqueEmail() {
        return "student-" + UUID.randomUUID().toString().substring(0, 8) + "@example.com";
    }

    /** Registers a brand new user, logs in and returns the bearer token. */
    protected static String registerAndLogin(String email) {
        given().spec(spec)
                .body(Map.of("name", "Test Student", "email", email, "password", PASSWORD))
        .when()
                .post("/api/auth/register")
        .then()
                .statusCode(201);

        return given().spec(spec)
                .body(Map.of("email", email, "password", PASSWORD))
        .when()
                .post("/api/auth/login")
        .then()
                .statusCode(200)
                .extract().path("data.token");
    }

    protected static Map<String, Object> sampleProfile(String name, String gender) {
        Map<String, Object> p = new LinkedHashMap<>();
        p.put("name", name);
        p.put("age", 27);
        p.put("gender", gender);
        p.put("maritalStatus", "Never Married");
        p.put("religion", "Hindu");
        p.put("city", "Chennai");
        p.put("education", "B.Tech");
        p.put("profession", "QA Engineer");
        return p;
    }

    protected static int createProfile(String token, Map<String, Object> body) {
        return given().spec(spec)
                .header("Authorization", "Bearer " + token)
                .body(body)
        .when()
                .post("/api/profiles")
        .then()
                .statusCode(201)
                .extract().path("data.id");
    }
}
