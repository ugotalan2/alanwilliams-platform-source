import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import OnboardingGate from "../../pages/account/OnboardingGate";
import type { Profile } from "../../pages/account/Profile";

const mocks = vi.hoisted(() => ({
    auth: {
        isLoaded: true,
        isSignedIn: true,
    },
    user: {
        id: "test-user",
        fullName: "Test Person",
        firstName: "Test",
        lastName: "Person",
        primaryEmailAddress: {
            emailAddress: "person@example.invalid",
        },
        reload: vi.fn(),
    },
    clerk: {
        openSignIn: vi.fn(),
        signOut: vi.fn(),
        session: {
            reload: vi.fn(),
        },
    },
    profile: {
        profile: null as Profile | null,
        loading: false,
        needsOnboarding: true,
        createProfile: vi.fn(),
    },
    theme: {
        preference: "dark",
    },
}));

vi.mock("@clerk/react", () => ({
    useAuth: () => mocks.auth,
    useUser: () => ({ user: mocks.user }),
    useClerk: () => mocks.clerk,
}));

vi.mock("@ugotalan2/ui", () => ({
    useTheme: () => mocks.theme,
}));

vi.mock("../../pages/account/useProfile", () => ({
    useProfile: () => mocks.profile,
}));

const testProfile: Profile = {
    id: 1,
    name: "Test Person",
    notificationEmail: "person@example.invalid",
    timeZone: "America/Chicago",
    appearanceMode: "DARK",
    status: "ACTIVE",
};

function deferred<T>() {
    let resolve!: (value: T) => void;

    const promise = new Promise<T>((resolvePromise) => {
        resolve = resolvePromise;
    });

    return { promise, resolve };
}

function renderGate() {
    return render(
        <OnboardingGate>
            <div>Application content</div>
        </OnboardingGate>,
    );
}

describe("OnboardingGate", () => {
    beforeEach(() => {
        vi.resetAllMocks();

        window.history.replaceState(null, "", "/");

        mocks.auth.isLoaded = true;
        mocks.auth.isSignedIn = true;

        mocks.user = {
            id: "test-user",
            fullName: "Test Person",
            firstName: "Test",
            lastName: "Person",
            primaryEmailAddress: {
                emailAddress: "person@example.invalid",
            },
            reload: vi.fn().mockResolvedValue(undefined),
        };

        mocks.clerk.signOut.mockResolvedValue(undefined);
        mocks.clerk.session.reload.mockResolvedValue(undefined);

        mocks.profile.profile = null;
        mocks.profile.loading = false;
        mocks.profile.needsOnboarding = true;
        mocks.profile.createProfile.mockResolvedValue(testProfile);

        mocks.theme.preference = "dark";
    });

    it("renders children while authentication is loading", () => {
        mocks.auth.isLoaded = false;

        renderGate();

        expect(screen.getByText("Application content")).toBeInTheDocument();

        expect(
            screen.queryByRole("button", {
                name: "Create Profile",
            }),
        ).not.toBeInTheDocument();
    });

    it("renders children while the profile is loading", () => {
        mocks.profile.loading = true;

        renderGate();

        expect(screen.getByText("Application content")).toBeInTheDocument();
    });

    it("renders children when signed out", () => {
        mocks.auth.isSignedIn = false;

        renderGate();

        expect(screen.getByText("Application content")).toBeInTheDocument();

        expect(mocks.clerk.openSignIn).not.toHaveBeenCalled();
    });

    it("renders children when onboarding is not required", () => {
        mocks.profile.profile = testProfile;
        mocks.profile.needsOnboarding = false;

        renderGate();

        expect(screen.getByText("Application content")).toBeInTheDocument();
    });

    it("prefills the onboarding form from Clerk", () => {
        renderGate();

        expect(screen.getByLabelText("Name")).toHaveValue("Test Person");

        expect(screen.getByLabelText("Notification email")).toHaveValue(
            "person@example.invalid",
        );

        expect(
            screen.queryByText("Application content"),
        ).not.toBeInTheDocument();
    });

    it("allows editing the prefilled information", async () => {
        const user = userEvent.setup();

        renderGate();

        const name = screen.getByLabelText("Name");
        const email = screen.getByLabelText("Notification email");

        await user.clear(name);
        await user.type(name, "Updated Person");

        await user.clear(email);
        await user.type(email, "updated@example.invalid");

        expect(name).toHaveValue("Updated Person");
        expect(email).toHaveValue("updated@example.invalid");
    });

    it("disables submission when the name is blank", async () => {
        const user = userEvent.setup();

        renderGate();

        await user.clear(screen.getByLabelText("Name"));
        await user.type(screen.getByLabelText("Name"), "   ");

        expect(
            screen.getByRole("button", {
                name: "Create Profile",
            }),
        ).toBeDisabled();
    });

    it("submits the edited profile and reloads the Clerk session", async () => {
        const user = userEvent.setup();

        renderGate();

        const name = screen.getByLabelText("Name");
        const email = screen.getByLabelText("Notification email");

        await user.clear(name);
        await user.type(name, "  Updated Person  ");

        await user.clear(email);
        await user.type(email, "updated@example.invalid");

        await user.click(
            screen.getByRole("button", {
                name: "Create Profile",
            }),
        );

        expect(mocks.profile.createProfile).toHaveBeenCalledWith({
            name: "Updated Person",
            notificationEmail: "updated@example.invalid",
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            appearanceMode: "DARK",
        });

        await waitFor(() => {
            expect(mocks.user.reload).toHaveBeenCalledTimes(1);
            expect(mocks.clerk.session.reload).toHaveBeenCalledTimes(1);
        });
    });

    it("allows an empty notification email", async () => {
        const user = userEvent.setup();

        renderGate();

        await user.clear(screen.getByLabelText("Notification email"));

        await user.click(
            screen.getByRole("button", {
                name: "Create Profile",
            }),
        );

        expect(mocks.profile.createProfile).toHaveBeenCalledWith(
            expect.objectContaining({
                notificationEmail: undefined,
            }),
        );
    });

    it("displays a profile creation error and allows retrying", async () => {
        const user = userEvent.setup();

        mocks.profile.createProfile.mockRejectedValueOnce(
            new Error("Unable to create test profile"),
        );

        renderGate();

        await user.click(
            screen.getByRole("button", {
                name: "Create Profile",
            }),
        );

        expect(await screen.findByRole("alert")).toHaveTextContent(
            "Unable to create test profile",
        );

        expect(
            screen.getByRole("button", {
                name: "Create Profile",
            }),
        ).toBeEnabled();

        expect(screen.getByLabelText("Name")).toHaveValue("Test Person");

        expect(mocks.user.reload).not.toHaveBeenCalled();
    });

    it("disables form controls while profile creation is pending", async () => {
        const user = userEvent.setup();
        const pending = deferred<Profile>();

        mocks.profile.createProfile.mockReturnValueOnce(pending.promise);

        renderGate();

        await user.click(
            screen.getByRole("button", {
                name: "Create Profile",
            }),
        );

        const submitButton = screen.getByRole("button", {
            name: "Creating Profile...",
        });

        expect(submitButton).toBeDisabled();
        expect(screen.getByLabelText("Name")).toBeDisabled();

        expect(screen.getByLabelText("Notification email")).toBeDisabled();

        expect(screen.getByRole("button", { name: "Sign out" })).toBeDisabled();

        await user.click(submitButton);

        expect(mocks.profile.createProfile).toHaveBeenCalledTimes(1);

        await act(async () => {
            pending.resolve(testProfile);
            await pending.promise;
        });

        expect(
            screen.getByRole("button", {
                name: "Create Profile",
            }),
        ).toBeEnabled();
    });

    it("opens Clerk sign-in for signed-out explicit onboarding", () => {
        mocks.auth.isSignedIn = false;

        window.history.replaceState(null, "", "/onboarding");

        renderGate();

        expect(mocks.clerk.openSignIn).toHaveBeenCalledWith({
            forceRedirectUrl: window.location.href,
        });
    });

    it("displays the account mismatch message for an existing profile", () => {
        mocks.profile.profile = testProfile;
        mocks.profile.needsOnboarding = false;

        window.history.replaceState(null, "", "/onboarding");

        renderGate();

        expect(
            screen.getByRole("heading", {
                name: "You're already signed in",
            }),
        ).toBeInTheDocument();

        expect(
            screen.getByRole("button", {
                name: "Sign In as Someone Else",
            }),
        ).toBeInTheDocument();

        expect(
            screen.queryByText("Application content"),
        ).not.toBeInTheDocument();
    });

    it("preserves the onboarding URL when switching accounts", async () => {
        const user = userEvent.setup();

        mocks.profile.profile = testProfile;
        mocks.profile.needsOnboarding = false;

        window.history.replaceState(null, "", "/onboarding");

        renderGate();

        await user.click(
            screen.getByRole("button", {
                name: "Sign In as Someone Else",
            }),
        );

        expect(mocks.clerk.signOut).toHaveBeenCalledWith({
            redirectUrl: window.location.href,
        });
    });

    it("allows signing out during normal onboarding", async () => {
        const user = userEvent.setup();

        renderGate();

        await user.click(screen.getByRole("button", { name: "Sign out" }));

        expect(mocks.clerk.signOut).toHaveBeenCalledWith();
    });

    it("preserves edited profile information when Clerk refreshes the same user", async () => {
        const user = userEvent.setup();

        const { rerender } = renderGate();

        await user.clear(screen.getByLabelText("Name"));
        await user.type(screen.getByLabelText("Name"), "Updated Person");

        await user.clear(screen.getByLabelText("Notification email"));
        await user.type(
            screen.getByLabelText("Notification email"),
            "updated@example.invalid",
        );

        // Simulate Clerk refreshing the same account.
        mocks.user = {
            ...mocks.user,
        };

        rerender(
            <OnboardingGate>
                <div>Application content</div>
            </OnboardingGate>,
        );

        expect(screen.getByLabelText("Name")).toHaveValue("Updated Person");

        expect(screen.getByLabelText("Notification email")).toHaveValue(
            "updated@example.invalid",
        );
    });

    it("resets edited profile information when the Clerk account changes", async () => {
        const user = userEvent.setup();

        const { rerender } = renderGate();

        await user.clear(screen.getByLabelText("Name"));
        await user.type(screen.getByLabelText("Name"), "Edited First Person");

        await user.clear(screen.getByLabelText("Notification email"));
        await user.type(
            screen.getByLabelText("Notification email"),
            "edited@example.invalid",
        );

        mocks.user = {
            ...mocks.user,
            id: "different-test-user",
            fullName: "Second Person",
            firstName: "Second",
            lastName: "Person",
            primaryEmailAddress: {
                emailAddress: "second@example.invalid",
            },
        };

        rerender(
            <OnboardingGate>
                <div>Application content</div>
            </OnboardingGate>,
        );

        expect(screen.getByLabelText("Name")).toHaveValue("Second Person");

        expect(screen.getByLabelText("Notification email")).toHaveValue(
            "second@example.invalid",
        );
    });
});
