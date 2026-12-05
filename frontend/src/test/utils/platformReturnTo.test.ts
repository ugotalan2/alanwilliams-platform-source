import { describe, expect, it } from "vitest";
import { getValidatedPlatformReturnTo } from "../../utils/platformReturnTo";

describe("getValidatedPlatformReturnTo", () => {
    describe("allowed destinations", () => {
        it.each([
            "http://localhost:5173",
            "http://localhost:5175",
            "http://localhost:5176",
            "http://localhost:5177",
            "http://192.168.1.100:5173",
            "http://192.168.1.100:5175",
            "http://192.168.1.100:5176",
            "http://192.168.1.100:5177",
            "https://agenda-test.alanwilliams.app",
            "https://budget-test.alanwilliams.app",
            "https://chores-test.alanwilliams.app",
            "https://fitness-test.alanwilliams.app",
            "https://agenda.alanwilliams.app",
            "https://budget.alanwilliams.app",
            "https://chores.alanwilliams.app",
            "https://fitness.alanwilliams.app",
        ])("allows %s", (origin) => {
            const url = `${origin}/`;

            expect(getValidatedPlatformReturnTo(url)).toBe(url);
        });

        it("preserves paths, query parameters and fragments", () => {
            const url =
                "https://agenda.alanwilliams.app/invitations/accept?token=test-token#details";

            expect(getValidatedPlatformReturnTo(url)).toBe(url);
        });

        it("normalizes a valid origin", () => {
            expect(
                getValidatedPlatformReturnTo("https://agenda.alanwilliams.app"),
            ).toBe("https://agenda.alanwilliams.app/");
        });
    });

    describe("missing or malformed destinations", () => {
        it.each([
            null,
            "",
            " ",
            "not-a-url",
            "/agenda",
            "//agenda.alanwilliams.app",
        ])("rejects %s", (url) => {
            expect(getValidatedPlatformReturnTo(url)).toBeNull();
        });
    });

    describe("unauthorized destinations", () => {
        it.each([
            "https://example.com",
            "https://unknown.alanwilliams.app",
            "https://agenda.alanwilliams.app.example.com",
            "https://fake-agenda.alanwilliams.app",
            "https://agenda.alanwilliams.app@example.com",
            "http://agenda.alanwilliams.app",
            "https://agenda.alanwilliams.app:8443",
            "http://localhost:9999",
            "http://127.0.0.1:5173",
            "http://10.0.0.32:5173",
            "javascript:alert(1)",
            "data:text/html,test",
            "file:///etc/passwd",
        ])("rejects %s", (url) => {
            expect(getValidatedPlatformReturnTo(url)).toBeNull();
        });
    });
});
