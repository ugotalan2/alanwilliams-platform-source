import { type ReactNode, useEffect, useState } from "react";
import { useAuth } from "@clerk/react";
import { ProfileContext } from "./ProfileContext";
import type { AppearanceMode, Profile } from "./Profile";
import { useTheme } from "@ugotalan2/ui";

type ProfileProviderProps = {
    children: ReactNode;
};

type ProfileCreates = {
    name: string;
    notificationEmail?: string;
    timeZone?: string;
    appearanceMode?: AppearanceMode;
};

type ProfileUpdates = Partial<{
    name: string;
    notificationEmail: string;
    timeZone: string;
    appearanceMode: AppearanceMode;
}>;

function toThemePreference(
    appearanceMode: AppearanceMode,
): "system" | "light" | "dark" {
    switch (appearanceMode) {
        case "LIGHT":
            return "light";
        case "DARK":
            return "dark";
        case "SYSTEM":
        default:
            return "system";
    }
}

function ProfileProvider({ children }: ProfileProviderProps) {
    const { isLoaded, isSignedIn, getToken } = useAuth();
    const { setPreference } = useTheme();
    const [profile, setProfile] = useState<Profile | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [needsOnboarding, setNeedsOnboarding] = useState(false);

    useEffect(() => {
        if (!isLoaded) {
            return;
        }

        let cancelled = false;
        const controller = new AbortController();

        async function loadProfile() {
            if (cancelled) {
                return;
            }

            if (!isSignedIn) {
                setProfile(null);
                setNeedsOnboarding(false);
                setLoading(false);
                setError(null);
                return;
            }

            try {
                setLoading(true);
                setError(null);

                const token = await getToken();

                if (cancelled) {
                    return;
                }

                const response = await fetch(
                    `${import.meta.env.VITE_API_URL}/me`,
                    {
                        headers: {
                            Authorization: `Bearer ${token}`,
                        },
                        signal: controller.signal,
                    },
                );

                if (cancelled) {
                    return;
                }

                if (!response.ok) {
                    const body = await response.json().catch(() => null);

                    if (cancelled) {
                        return;
                    }

                    if (
                        response.status === 404 &&
                        body?.code === "PERSON_NOT_LINKED"
                    ) {
                        setProfile(null);
                        setNeedsOnboarding(true);
                        return;
                    }

                    throw new Error(
                        body?.message ??
                            `Unable to load profile (${response.status})`,
                    );
                }

                const loadedProfile: Profile = await response.json();

                if (cancelled) {
                    return;
                }

                setProfile(loadedProfile);
                setNeedsOnboarding(false);

                setPreference(toThemePreference(loadedProfile.appearanceMode));
            } catch (err) {
                if (cancelled) {
                    return;
                }

                setProfile(null);
                setError(
                    err instanceof Error
                        ? err.message
                        : "Unable to load profile",
                );
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        }

        queueMicrotask(() => {
            void loadProfile();
        });

        return () => {
            cancelled = true;
            controller.abort();
        };
    }, [getToken, isLoaded, isSignedIn, setPreference]);

    async function createProfile(creates: ProfileCreates): Promise<Profile> {
        const token = await getToken();

        const response = await fetch(
            `${import.meta.env.VITE_API_URL}/onboarding/create`,
            {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(creates),
            },
        );

        if (!response.ok) {
            const body = await response.json().catch(() => null);

            throw new Error(
                body?.message ??
                    `Unable to create profile (${response.status})`,
            );
        }

        const createdProfile: Profile = await response.json();

        setProfile(createdProfile);
        setNeedsOnboarding(false);

        return createdProfile;
    }

    async function updateProfile(updates: ProfileUpdates): Promise<Profile> {
        const token = await getToken();

        const response = await fetch(`${import.meta.env.VITE_API_URL}/me`, {
            method: "PATCH",
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify(updates),
        });

        if (!response.ok) {
            const body = await response.json().catch(() => null);

            if (response.status === 404 && body?.code === "PERSON_NOT_LINKED") {
                setProfile(null);
                setNeedsOnboarding(true);

                throw new Error(
                    "Your Platform profile is no longer linked to this account.",
                );
            }

            throw new Error(
                body?.message ??
                    `Unable to update profile (${response.status})`,
            );
        }

        const updatedProfile: Profile = await response.json();

        setProfile(updatedProfile);

        return updatedProfile;
    }

    return (
        <ProfileContext.Provider
            value={{
                profile: isLoaded && isSignedIn ? profile : null,
                loading: !isLoaded || (isSignedIn && loading),
                error: isLoaded && isSignedIn ? error : null,
                needsOnboarding: isLoaded && isSignedIn && needsOnboarding,
                createProfile,
                updateProfile,
            }}
        >
            {children}
        </ProfileContext.Provider>
    );
}

export default ProfileProvider;
