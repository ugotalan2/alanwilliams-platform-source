import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

import ProfileProvider from "../../pages/account/ProfileProvider";
import { useProfile } from "../../pages/account/useProfile";
import type { Profile } from "../../pages/account/Profile";

const mocks = vi.hoisted(() => ({
    auth: {
        isLoaded: true,
        isSignedIn: true,
        getToken: vi.fn(),
    },
    setPreference: vi.fn(),
    fetch: vi.fn(),
}));

vi.mock("@clerk/react", () => ({
    useAuth: () => mocks.auth,
}));

vi.mock("@ugotalan2/ui", () => ({
    useTheme: () => ({
        setPreference: mocks.setPreference,
    }),
}));

const API_URL = "https://api.example.invalid/platform";

const testProfile: Profile = {
    id: 1,
    name: "Test Person",
    notificationEmail: "person@example.invalid",
    timeZone: "America/Chicago",
    appearanceMode: "DARK",
    status: "ACTIVE",
};

function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: {
            "Content-Type": "application/json",
        },
    });
}

function deferred<T>() {
    let resolve!: (value: T) => void;

    const promise = new Promise<T>((resolvePromise) => {
        resolve = resolvePromise;
    });

    return { promise, resolve };
}

function wrapper({ children }: { children: ReactNode }) {
    return <ProfileProvider>{children}</ProfileProvider>;
}

describe("ProfileProvider", () => {
    beforeEach(() => {
        vi.resetAllMocks();

        mocks.auth.isLoaded = true;
        mocks.auth.isSignedIn = true;
        mocks.auth.getToken.mockResolvedValue("test-token");

        vi.stubGlobal("fetch", mocks.fetch);
        vi.stubEnv("VITE_API_URL", API_URL);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
    });

    it("waits for authentication to load", () => {
        mocks.auth.isLoaded = false;

        const { result } = renderHook(() => useProfile(), {
            wrapper,
        });

        expect(result.current.loading).toBe(true);
        expect(result.current.profile).toBeNull();
        expect(mocks.fetch).not.toHaveBeenCalled();
    });

    it("does not request a profile when signed out", () => {
        mocks.auth.isSignedIn = false;

        const { result } = renderHook(() => useProfile(), {
            wrapper,
        });

        expect(result.current.loading).toBe(false);
        expect(result.current.profile).toBeNull();
        expect(result.current.needsOnboarding).toBe(false);
        expect(result.current.error).toBeNull();
        expect(mocks.fetch).not.toHaveBeenCalled();
    });

    it("loads the authenticated person's profile", async () => {
        mocks.fetch.mockResolvedValue(jsonResponse(testProfile));

        const { result } = renderHook(() => useProfile(), {
            wrapper,
        });

        await waitFor(() => {
            expect(result.current.loading).toBe(false);
        });

        expect(mocks.fetch).toHaveBeenCalledWith(`${API_URL}/me`, {
            headers: {
                Authorization: "Bearer test-token",
            },
            signal: expect.any(AbortSignal),
        });

        expect(result.current.profile).toEqual(testProfile);
        expect(result.current.needsOnboarding).toBe(false);
        expect(result.current.error).toBeNull();
    });

    it.each([
        ["SYSTEM", "system"],
        ["LIGHT", "light"],
        ["DARK", "dark"],
    ] as const)(
        "synchronizes %s appearance mode to %s",
        async (appearanceMode, preference) => {
            mocks.fetch.mockResolvedValue(
                jsonResponse({
                    ...testProfile,
                    appearanceMode,
                }),
            );

            const { result } = renderHook(() => useProfile(), {
                wrapper,
            });

            await waitFor(() => {
                expect(result.current.loading).toBe(false);
            });

            expect(mocks.setPreference).toHaveBeenCalledWith(preference);
        },
    );

    it("requires onboarding when the person is not linked", async () => {
        mocks.fetch.mockResolvedValue(
            jsonResponse(
                {
                    code: "PERSON_NOT_LINKED",
                },
                404,
            ),
        );

        const { result } = renderHook(() => useProfile(), {
            wrapper,
        });

        await waitFor(() => {
            expect(result.current.loading).toBe(false);
        });

        expect(result.current.profile).toBeNull();
        expect(result.current.needsOnboarding).toBe(true);
        expect(result.current.error).toBeNull();
        expect(mocks.setPreference).not.toHaveBeenCalled();
    });

    it("handles an unsuccessful profile response", async () => {
        mocks.fetch.mockResolvedValue(
            jsonResponse(
                {
                    message: "Unable to retrieve profile",
                },
                500,
            ),
        );

        const { result } = renderHook(() => useProfile(), {
            wrapper,
        });

        await waitFor(() => {
            expect(result.current.loading).toBe(false);
        });

        expect(result.current.profile).toBeNull();
        expect(result.current.error).toBe("Unable to retrieve profile");
        expect(result.current.needsOnboarding).toBe(false);
    });

    it("handles a network failure", async () => {
        mocks.fetch.mockRejectedValue(new Error("Network unavailable"));

        const { result } = renderHook(() => useProfile(), {
            wrapper,
        });

        await waitFor(() => {
            expect(result.current.loading).toBe(false);
        });

        expect(result.current.profile).toBeNull();
        expect(result.current.error).toBe("Network unavailable");
    });

    it("creates a profile and completes onboarding", async () => {
        mocks.fetch
            .mockResolvedValueOnce(
                jsonResponse({ code: "PERSON_NOT_LINKED" }, 404),
            )
            .mockResolvedValueOnce(jsonResponse(testProfile, 201));

        const { result } = renderHook(() => useProfile(), {
            wrapper,
        });

        await waitFor(() => {
            expect(result.current.needsOnboarding).toBe(true);
            expect(result.current.loading).toBe(false);
        });

        const creates = {
            name: testProfile.name,
            notificationEmail: "person@example.invalid",
            timeZone: "America/Chicago",
            appearanceMode: "DARK" as const,
        };

        await act(async () => {
            const created = await result.current.createProfile(creates);

            expect(created).toEqual(testProfile);
        });

        expect(mocks.fetch).toHaveBeenLastCalledWith(
            `${API_URL}/onboarding/create`,
            {
                method: "POST",
                headers: {
                    Authorization: "Bearer test-token",
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(creates),
            },
        );

        expect(result.current.profile).toEqual(testProfile);
        expect(result.current.needsOnboarding).toBe(false);
    });

    it("updates the stored profile", async () => {
        const updatedProfile: Profile = {
            ...testProfile,
            name: "Updated Person",
        };

        mocks.fetch
            .mockResolvedValueOnce(jsonResponse(testProfile))
            .mockResolvedValueOnce(jsonResponse(updatedProfile));

        const { result } = renderHook(() => useProfile(), {
            wrapper,
        });

        await waitFor(() => {
            expect(result.current.loading).toBe(false);
        });

        const updates = {
            name: "Updated Person",
        };

        await act(async () => {
            const updated = await result.current.updateProfile(updates);

            expect(updated).toEqual(updatedProfile);
        });

        expect(mocks.fetch).toHaveBeenLastCalledWith(`${API_URL}/me`, {
            method: "PATCH",
            headers: {
                Authorization: "Bearer test-token",
                "Content-Type": "application/json",
            },
            body: JSON.stringify(updates),
        });

        expect(result.current.profile).toEqual(updatedProfile);
    });

    it("clears the existing profile when signing out", async () => {
        mocks.fetch.mockResolvedValue(jsonResponse(testProfile));

        const { result, rerender } = renderHook(() => useProfile(), {
            wrapper,
        });

        await waitFor(() => {
            expect(result.current.profile).toEqual(testProfile);
        });

        mocks.auth.isSignedIn = false;
        rerender();

        await waitFor(() => {
            expect(result.current.profile).toBeNull();
            expect(result.current.loading).toBe(false);
            expect(result.current.needsOnboarding).toBe(false);
            expect(result.current.error).toBeNull();
        });

        expect(mocks.fetch).toHaveBeenCalledTimes(1);
    });

    it("ignores a pending profile response after signing out", async () => {
        const pendingResponse = deferred<Response>();

        mocks.fetch.mockReturnValueOnce(pendingResponse.promise);

        const { result, rerender } = renderHook(() => useProfile(), {
            wrapper,
        });

        await waitFor(() => {
            expect(mocks.fetch).toHaveBeenCalledTimes(1);
        });

        expect(result.current.loading).toBe(true);

        mocks.auth.isSignedIn = false;
        rerender();

        await waitFor(() => {
            expect(result.current.loading).toBe(false);
            expect(result.current.profile).toBeNull();
            expect(result.current.needsOnboarding).toBe(false);
        });

        await act(async () => {
            pendingResponse.resolve(jsonResponse(testProfile));
            await pendingResponse.promise;
        });

        expect(result.current.profile).toBeNull();
        expect(result.current.loading).toBe(false);
        expect(result.current.needsOnboarding).toBe(false);
        expect(result.current.error).toBeNull();
        expect(mocks.setPreference).not.toHaveBeenCalled();
    });
});
