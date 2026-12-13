const request = require("supertest");
const app = require("../app");

describe("JobConnect Application Tests", () => {

    test("Home page should return HTTP 200", async () => {

        const response = await request(app).get("/");

        expect(response.statusCode).toBe(200);

    });

});