package lab;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/** A plain Java object (POJO) that mirrors the profile JSON. Used in ContractApiTest to deserialize responses. */
@JsonIgnoreProperties(ignoreUnknown = true)
public class Profile {
    public int id;
    public String name;
    public int age;
    public String gender;
    public String maritalStatus;
    public String religion;
    public String city;
    public String education;
    public String profession;
    public Integer heightCm;   // optional in the API, so it can be null
    public String about;       // optional in the API, so it can be null
}
