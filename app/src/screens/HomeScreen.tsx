import { useAuth, useUser } from '@clerk/expo';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import HomeDashboardHeader from '../components/home/HomeDashboardHeader';
import ExplicitCheckInBanner from '../components/home/ExplicitCheckInBanner';
import HomeHeroCard from '../components/home/HomeHeroCard';
import HomeRewardsSection from '../components/home/HomeRewardsSection';
import HomeVenueDailyWordChip from '../components/home/HomeVenueDailyWordChip';
import HomeVenueStrip from '../components/home/HomeVenueStrip';
import StaffAtVenueBanner from '../components/staff/StaffAtVenueBanner';
import type { FriendAtVenueRow, HomePublicOffer } from '../components/home/types';
import { apiGet, apiPost } from '../lib/api';
import { triggerFeedback } from '../lib/feedback';
import { emitPlatformQuestProgressChanged } from '../lib/platformQuestEvents';
import { displayedAutoXpMultiplier } from '../lib/staffRewardPolicy';
import { isLikelyNetworkFailure } from '../lib/isNetworkError';
import { useMeSummaryQuery, useStaffContext, useVenueOffersQuery, useVenueSession } from '../query';
import type { TabScreenProps } from '../navigation/screenProps';
import { tabScreenSafeAreaEdges, useIsTabRoot } from '../navigation/useIsTabRoot';
import { useAppTheme } from '../theme/ThemeContext';
import type { AppColors } from '../theme/colors';
import { spacing } from '../theme/tokens';

type Props = TabScreenProps<'HomeTab'>;

type VenueChallenge = {
    id: string;
    title: string;
    description: string | null;
    rewardVenueSpecific: boolean;
    locationRequired: boolean;
    targetCount: number;
    progressCount: number;
    isCompleted: boolean;
    resetsWeekly?: boolean;
    rewardPerkId: string | null;
    rewardTitle: string | null;
};

type VenuePublicOffer = HomePublicOffer & {
    ctaUrl?: string | null;
    validFrom?: string | null;
    validTo?: string | null;
};

type VenuePublicCard = {
    id: string;
    name: string;
    menuUrl: string | null;
    orderingUrl: string | null;
    offers: VenuePublicOffer[];
    featuredOffer: {
        id: string;
        title: string | null;
        body: string | null;
        endsAt: string | null;
    } | null;
    geofence?: {
        latitude: number;
        longitude: number;
        radiusMeters: number;
    };
    requiresExplicitCheckIn?: boolean;
};

type VenueDailyWordState = {
    solved: boolean;
    streak: number;
    attempts: number;
    maxAttempts: number;
};

export default function HomeScreen({ navigation }: Props) {
    const isTabRoot = useIsTabRoot('HomeTab');
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const { t } = useTranslation();
    const { user } = useUser();
    const { isLoaded, getToken } = useAuth();
    const getTokenRef = useRef(getToken);
    getTokenRef.current = getToken;

    const displayName =
        [user?.firstName, user?.primaryEmailAddress?.emailAddress].find(
            (value) => typeof value === 'string' && value.trim().length > 0,
        )?.trim() ?? t('home.guestName');

    const session = useVenueSession();
    const staff = useStaffContext();
    const meQuery = useMeSummaryQuery();
    const meSummary = meQuery.data ?? null;
    const loadingSummary = meQuery.isLoading;
    const detectedVenue = session.detectedVenue;
    const access = session.access;
    const detectCoords = session.coords;
    const loadingVenue = session.isLoading;
    const venueError = session.detectError
        ? isLikelyNetworkFailure(session.detectError)
            ? t('home.venueErrorNetwork')
            : (session.detectError as Error).message || t('home.loadVenueError')
        : session.accessError
          ? (session.accessError as Error).message || t('home.loadVenueError')
          : null;

    const offersQuery = useVenueOffersQuery(detectedVenue?.id);
    const venueOffers = (offersQuery.data ?? []) as VenuePublicOffer[];

    const [venueChallenges, setVenueChallenges] = useState<VenueChallenge[]>([]);
    const [publicCard, setPublicCard] = useState<VenuePublicCard | null>(null);
    const [venueDailyWord, setVenueDailyWord] = useState<VenueDailyWordState | null>(null);
    const [friendsAtVenue, setFriendsAtVenue] = useState<FriendAtVenueRow[]>([]);
    const [claimingOfferId, setClaimingOfferId] = useState<string | null>(null);

    const venueLocked = session.venueLocked;
    const venueLockKey = session.venueLockKey;
    const canPlayVenueContext = session.canEnterVenueContext;
    const canDoVenueActions = session.canDoVenueActions;
    const venueScopedId = session.venueScopedId;
    const subscriptionActive = session.subscriptionActive;
    const gamesPlayable = canDoVenueActions;
    const playDisabledReason =
      venueLocked && !subscriptionActive && venueLockKey
        ? t(venueLockKey)
        : !gamesPlayable
          ? t('home.playLockedHint')
          : null;

    useEffect(() => {
        let cancelled = false;
        async function run() {
            if (!detectedVenue) {
                setPublicCard(null);
                return;
            }
            try {
                const card = await apiGet<VenuePublicCard>(
                    `/venues/${encodeURIComponent(detectedVenue.id)}/public-card`,
                );
                if (!cancelled) {
                    setPublicCard({
                        ...card,
                        offers: Array.isArray(card.offers) ? card.offers : [],
                    });
                }
            } catch {
                if (!cancelled) setPublicCard(null);
            }
        }
        void run();
        return () => {
            cancelled = true;
        };
    }, [detectedVenue?.id]);

    useEffect(() => {
        let cancelled = false;

        async function run() {
            if (!detectedVenue) {
                setVenueChallenges([]);
                return;
            }

            if (!isLoaded) return;

            try {
                const token = await getTokenRef.current();
                if (!token) throw new Error('Not authenticated');

                const list = await apiGet<VenueChallenge[]>(
                    `/venue-context/${encodeURIComponent(detectedVenue.id)}/challenges`,
                    token,
                );
                if (cancelled) return;
                setVenueChallenges(list);
            } catch {
                if (cancelled) return;
                setVenueChallenges([]);
            }
        }

        run();

        return () => {
            cancelled = true;
        };
    }, [detectedVenue?.id, isLoaded]);

    const loadRetention = useCallback(async () => {
        if (!detectedVenue?.id || !isLoaded) {
            setVenueDailyWord(null);
            setFriendsAtVenue([]);
            return;
        }

        try {
            const token = await getTokenRef.current();
            if (!token) return;

            const venueId = detectedVenue.id;
            const dailyQs = new URLSearchParams({
                scope: 'venue',
                venueId,
            });
            if (detectCoords) {
                dailyQs.set('lat', String(detectCoords.lat));
                dailyQs.set('lng', String(detectCoords.lng));
            }

            const [daily, friendsPayload] = await Promise.all([
                detectCoords
                    ? apiGet<VenueDailyWordState>(
                          `/words/daily?${dailyQs.toString()}`,
                          token,
                      ).catch(() => null)
                    : Promise.resolve(null),
                apiGet<{ friends: FriendAtVenueRow[] }>(
                    `/social/venues/${encodeURIComponent(venueId)}/friends-at-venue`,
                    token,
                ).catch(() => ({ friends: [] })),
            ]);

            setVenueDailyWord(
                daily
                    ? {
                          solved: daily.solved,
                          streak: daily.streak,
                          attempts: daily.attempts,
                          maxAttempts: daily.maxAttempts,
                      }
                    : null,
            );
            setFriendsAtVenue(
                Array.isArray(friendsPayload.friends)
                    ? friendsPayload.friends.filter((f) => f.hereNow)
                    : [],
            );
        } catch {
            setVenueDailyWord(null);
            setFriendsAtVenue([]);
        }
    }, [detectCoords, detectedVenue?.id, isLoaded]);

    useFocusEffect(
        useCallback(() => {
            void loadRetention();
        }, [loadRetention]),
    );

    useEffect(() => {
        void loadRetention();
    }, [loadRetention]);

    useEffect(() => {
        let cancelled = false;
        async function presence() {
            if (!isLoaded) return;
            try {
                const token = await getTokenRef.current();
                if (!token || cancelled) return;
                const venueId = detectedVenue?.id ?? null;
                await apiPost(
                    '/social/me/presence',
                    { venueId: venueId ?? null },
                    token,
                );
                if (venueId) {
                    emitPlatformQuestProgressChanged();
                }
            } catch {
                /* non-blocking */
            }
        }
        void presence();
        return () => {
            cancelled = true;
        };
    }, [detectedVenue?.id, isLoaded]);

    const handlePlay = () => {
        if (!gamesPlayable) return;
        if (venueScopedId) {
            const activeChallenge = venueChallenges.find((c) => !c.isCompleted) ?? venueChallenges[0];
            navigation.navigate('PlayTab', {
                venueId: venueScopedId,
                challengeId: activeChallenge?.id,
            });
            return;
        }
        if (subscriptionActive) {
            navigation.navigate('PlayTab', {});
        }
    };

    const openVenueHub = () => {
        if (!detectedVenue) return;
        navigation.navigate('VenueHub', {
            venueId: detectedVenue.id,
            venueName: detectedVenue.name,
        });
    };

    const streak = venueDailyWord?.streak ?? 0;
    const showCheckInBanner = session.showCheckIn;
    const openQrCheckIn = useCallback(() => {
        if (!detectedVenue) return;
        navigation.navigate('QrScan', { venueId: detectedVenue.id });
    }, [detectedVenue, navigation]);

    const rewardOffers = useMemo(
        () => venueOffers.filter((o) => !o.globallyExhausted || o.fulfillment === 'AUTO').slice(0, 8),
        [venueOffers],
    );

    const handleOfferPress = useCallback(
        async (offer: HomePublicOffer) => {
            if (!detectedVenue) return;

            if (offer.fulfillment === 'AUTO') {
                Alert.alert(
                    offer.title,
                    offer.body?.trim() ||
                        t('home.dashboard.offerAutoActive'),
                );
                return;
            }

            if (offer.claimStatus === 'FULFILLED' || offer.globallyExhausted) {
                return;
            }

            // Staff defense runs before the PENDING shortcut: own-venue staff
            // must never be routed to the member card, even for stale claims.
            // While staff state is unresolved the tap is ignored silently.
            if (!staff.canClaimGuestRewards) {
                if (staff.isStaffAtVenue) {
                    Alert.alert(t('common.error'), t('perk.staffGuestRewardsBlocked'));
                }
                return;
            }

            if (offer.claimStatus === 'PENDING') {
                navigation.navigate('MemberCard');
                return;
            }

            if (!canDoVenueActions) {
                Alert.alert(t('home.playLockedHint'));
                return;
            }

            setClaimingOfferId(offer.id);
            try {
                const token = await getTokenRef.current();
                if (!token) throw new Error(t('home.loadVenueError'));
                const coords = detectCoords;
                await apiPost(
                    `/venue-context/${encodeURIComponent(detectedVenue.id)}/offers/${encodeURIComponent(offer.id)}/redeem`,
                    { latitude: coords?.lat, longitude: coords?.lng },
                    token,
                );
                await offersQuery.refetch();
                triggerFeedback('uiSuccess');
                Alert.alert(
                    t('home.dashboard.offerClaimedTitle'),
                    t('home.dashboard.offerClaimedBody'),
                    [
                        {
                            text: t('home.dashboard.offerShowMemberCard'),
                            onPress: () => navigation.navigate('MemberCard'),
                        },
                        { text: t('common.ok') },
                    ],
                );
            } catch (e) {
                Alert.alert(t('home.loadVenueError'), (e as Error).message);
            } finally {
                setClaimingOfferId(null);
            }
        },
        [canDoVenueActions, detectedVenue, detectCoords, offersQuery, navigation, staff.canClaimGuestRewards, staff.isStaffAtVenue, t],
    );

    return (
        <SafeAreaView style={styles.safe} edges={tabScreenSafeAreaEdges(isTabRoot)}>
            <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                <HomeDashboardHeader
                    colors={colors}
                    displayName={displayName}
                    avatarUrl={user?.imageUrl}
                    xp={meSummary?.xp ?? null}
                    loadingXp={loadingSummary}
                    onSettings={() => navigation.navigate('Settings')}
                    onDiscover={() => navigation.navigate('DiscoverHub')}
                />

                <HomeVenueStrip
                    colors={colors}
                    loading={loadingVenue}
                    error={venueError}
                    venue={detectedVenue}
                    access={access}
                    menuUrl={publicCard?.menuUrl ?? null}
                    needsCheckIn={showCheckInBanner}
                    onVenuePress={openVenueHub}
                    onFindVenues={() => navigation.navigate('VenuesTab')}
                    onCheckIn={openQrCheckIn}
                />

                {showCheckInBanner ? (
                    <ExplicitCheckInBanner colors={colors} onScan={openQrCheckIn} />
                ) : null}

                {staff.canUseStaffTools && detectedVenue && staff.roleAtVenue ? (
                    <StaffAtVenueBanner
                        colors={colors}
                        venueName={detectedVenue.name}
                        role={staff.roleAtVenue}
                        canClaimGuestRewards={staff.canClaimGuestRewards}
                        onOpenStaffTools={() =>
                            navigation.navigate('StaffRedemptions', {
                                venueId: detectedVenue.id,
                                venueName: detectedVenue.name,
                            })
                        }
                        onOpenScan={() =>
                            navigation.navigate('StaffQrScan', {
                                venueId: detectedVenue.id,
                                venueName: detectedVenue.name,
                            })
                        }
                    />
                ) : null}

                {venueDailyWord && detectedVenue ? (
                    <HomeVenueDailyWordChip
                        colors={colors}
                        streak={venueDailyWord.streak}
                        solved={venueDailyWord.solved}
                        attempts={venueDailyWord.attempts}
                        maxAttempts={venueDailyWord.maxAttempts}
                        onPress={() => navigation.navigate('DailyWord')}
                    />
                ) : null}

                {access?.bannedFromVenue && detectedVenue ? (
                    <Pressable
                        onPress={() =>
                            navigation.navigate('BanAppeal', {
                                venueId: detectedVenue!.id,
                                venueName: detectedVenue!.name,
                            })
                        }
                        style={({ pressed }) => [styles.banBanner, pressed && styles.pressed]}
                        accessibilityRole="button"
                    >
                        <Text style={styles.banBannerText}>{t('home.banAppealCta')}</Text>
                    </Pressable>
                ) : null}

                {venueLocked && venueLockKey ? (
                    <View style={styles.lockBanner} accessibilityRole="text">
                        <Text style={styles.lockBannerText}>{t(venueLockKey)}</Text>
                    </View>
                ) : null}

                <HomeHeroCard
                    colors={colors}
                    displayName={displayName}
                    streak={streak}
                    friendsHere={friendsAtVenue}
                    disabled={loadingVenue || !gamesPlayable}
                    disabledReason={playDisabledReason}
                    activeXpMultiplier={
                      venueScopedId || canPlayVenueContext
                        ? displayedAutoXpMultiplier(rewardOffers, staff.canClaimGuestRewards)
                        : 1
                    }
                    onPlay={handlePlay}
                />

                <HomeRewardsSection
                    colors={colors}
                    lifetimeXp={meSummary?.xp ?? null}
                    offers={rewardOffers}
                    claimingOfferId={claimingOfferId}
                    guestClaimsEnabled={staff.canClaimGuestRewards}
                    claimsResolved={
                        staff.membershipsResolved ||
                        typeof access?.canClaimGuestRewards === 'boolean'
                    }
                    onSeeAll={() => {
                        if (detectedVenue) {
                            openVenueHub();
                        } else {
                            navigation.navigate('RewardsHub');
                        }
                    }}
                    onOfferPress={(offer) => void handleOfferPress(offer)}
                    onBrowseVenues={() => navigation.navigate('VenuesTab')}
                />
            </ScrollView>
        </SafeAreaView>
    );
}

function createStyles(colors: AppColors) {
    return StyleSheet.create({
        safe: { flex: 1, backgroundColor: colors.bg },
        scroll: { flex: 1 },
        scrollContent: {
            paddingHorizontal: spacing.xl,
            paddingTop: spacing.md,
            paddingBottom: spacing.xxl,
            gap: spacing.lg,
        },
        banBanner: {
            backgroundColor: colors.warningBg,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.warningBorder,
            borderRadius: 12,
            paddingVertical: spacing.md,
            paddingHorizontal: spacing.lg,
        },
        lockBanner: {
            backgroundColor: colors.errorMuted,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.error,
            borderRadius: 12,
            paddingVertical: spacing.md,
            paddingHorizontal: spacing.lg,
        },
        lockBannerText: {
            color: colors.error,
            fontSize: 14,
            fontWeight: '700',
            lineHeight: 20,
        },
        banBannerText: {
            color: colors.warning,
            fontSize: 13,
            fontWeight: '800',
            textAlign: 'center',
        },
        pressed: { opacity: 0.9 },
    });
}
