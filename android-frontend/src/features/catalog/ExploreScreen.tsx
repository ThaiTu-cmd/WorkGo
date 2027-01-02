import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as React from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { errorMessage } from '@/api/errors';
import { formatVnd } from '@/lib/format';
import {
  Chip,
  EmptyState,
  ErrorState,
  font,
  fonts,
  makeStyles,
  radius,
  SegmentedTabs,
  SkeletonList,
  spacing,
  useColors,
} from '@/ui';
import { useT } from '@/i18n';

import { filtersFromParams } from './exploreParams';
import { FilterSheet } from './FilterSheet';
import { type ServiceFilters } from './filterServices';
import { useCategories, useServiceSearch } from './hooks';
import { ServiceCardView } from './ServiceCardView';

export function ExploreScreen() {
  const t = useT();
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  // `t` is a nonce the home screen sends so the same link re-applies on a tab that is already open.
  const params = useLocalSearchParams<{ categoryId?: string; executionType?: string; focus?: string; t?: string }>();
  const [filters, setFilters] = React.useState<ServiceFilters>(() => filtersFromParams(params));
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [query, setQuery] = React.useState(filters.query);

  React.useEffect(() => {
    const timer = setTimeout(() => setQuery(filters.query), 250);
    return () => clearTimeout(timer);
  }, [filters.query]);

  const services = useServiceSearch({ ...filters, query });
  const categories = useCategories();
  const searchRef = React.useRef<TextInput>(null);

  // Coming from the home screen: adopt the new filters once per navigation.
  const paramKey = `${params.categoryId ?? ''}|${params.executionType ?? ''}|${params.t ?? ''}`;
  const [seenParamKey, setSeenParamKey] = React.useState(paramKey);
  if (paramKey !== seenParamKey) {
    setSeenParamKey(paramKey);
    setFilters(filtersFromParams(params));
  }

  // The home search box opens Explore ready to type.
  React.useEffect(() => {
    if (params.focus === '1') searchRef.current?.focus();
  }, [params.focus, params.t]);

  const results = services.data?.pages.flatMap((page) => page.services) ?? [];
  const totalElements = services.data?.pages[0]?.totalElements ?? results.length;
  const activeCategory = (categories.data?.all ?? []).find((c) => c.categoryId === filters.categoryId);

  const activeChips: { key: string; label: string; clear: () => void }[] = [];
  if (activeCategory) {
    activeChips.push({
      key: 'category',
      label: activeCategory.name,
      clear: () => setFilters((f) => ({ ...f, categoryId: undefined })),
    });
  }
  if (filters.executionType) {
    activeChips.push({
      key: 'type',
      label: filters.executionType === 'ONSITE' ? t('serviceCardView.tai_nha') : 'Online',
      clear: () => setFilters((f) => ({ ...f, executionType: undefined })),
    });
  }
  if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
    const label =
      filters.minPrice !== undefined && filters.maxPrice !== undefined
        ? `${formatVnd(filters.minPrice)} – ${formatVnd(filters.maxPrice)}`
        : filters.minPrice !== undefined
        ? `≥ ${formatVnd(filters.minPrice)}`
        : `≤ ${formatVnd(filters.maxPrice ?? 0)}`;
    activeChips.push({
      key: 'price',
      label,
      clear: () => setFilters((f) => ({ ...f, minPrice: undefined, maxPrice: undefined })),
    });
  }
  if (filters.minRating !== undefined) {
    activeChips.push({
      key: 'rating',
      label: `≥ ${filters.minRating} ★`,
      clear: () => setFilters((f) => ({ ...f, minRating: undefined })),
    });
  }
  if (filters.maxDeliveryDays !== undefined) {
    activeChips.push({
      key: 'days',
      label: `≤ ${filters.maxDeliveryDays}d`,
      clear: () => setFilters((f) => ({ ...f, maxDeliveryDays: undefined })),
    });
  }
  if (filters.verifiedOnly) {
    activeChips.push({
      key: 'verified',
      label: t('catalogExtras.verifiedOnly'),
      clear: () => setFilters((f) => ({ ...f, verifiedOnly: false })),
    });
  }

  const filterCount = [
    filters.executionType,
    filters.minPrice,
    filters.maxPrice,
    filters.minRating,
    filters.maxDeliveryDays,
    filters.verifiedOnly || undefined,
  ].filter((v) => v !== undefined).length;

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <View style={styles.topHeader}>
        <SegmentedTabs
          value="services"
          onChange={(next) => {
            if (next === 'jobs') router.push('/jobs');
          }}
          items={[
            { key: 'services', label: t('catalog.tabServices'), icon: 'grid-outline' },
            { key: 'jobs', label: t('catalog.tabJobs'), icon: 'briefcase-outline' },
          ]}
        />

        <Text style={styles.pageTitle}>{activeCategory?.name ?? t('catalog.allServices')}</Text>

        <View style={styles.searchRow}>
          <View style={styles.search}>
            <Ionicons name="search" size={18} color={colors.muted} />
            <TextInput
              ref={searchRef}
              accessibilityLabel={t('exploreScreen.tim_dich_vu')}
              placeholder={t('exploreScreen.tim_dich_vu_danh_muc')}
              placeholderTextColor={colors.muted}
              value={filters.query ?? ''}
              onChangeText={(q) => setFilters((f) => ({ ...f, query: q }))}
              style={styles.searchInput}
            />
            {filters.query ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                hitSlop={8}
                onPress={() => setFilters((f) => ({ ...f, query: '' }))}>
                <Ionicons name="close-circle" size={18} color={colors.muted} />
              </Pressable>
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('exploreScreen.bo_loc')}
            onPress={() => setSheetOpen(true)}
            style={[styles.filterBtn, filterCount > 0 && styles.filterBtnActive]}>
            <Ionicons name="options-outline" size={20} color={filterCount > 0 ? colors.primaryDark : colors.text} />
            {filterCount > 0 ? (
              <View style={styles.filterBadge}>
                <Text style={styles.filterBadgeText}>{filterCount}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.chipBar}>
        <Chip
          label={t('exploreScreen.tat_ca')}
          selected={!filters.categoryId}
          onPress={() => setFilters((f) => ({ ...f, categoryId: undefined }))}
        />
        {(categories.data?.all ?? []).map((c) => (
          <Chip
            key={c.categoryId}
            label={c.name}
            selected={filters.categoryId === c.categoryId}
            onPress={() => setFilters((f) => ({ ...f, categoryId: c.categoryId }))}
          />
        ))}
      </ScrollView>

      {activeChips.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.activeChips} style={styles.chipBar}>
          {activeChips.map((chip) => (
            <Pressable key={chip.key} accessibilityRole="button" onPress={chip.clear} style={styles.activeChip}>
              <Text style={styles.activeChipText}>{chip.label}</Text>
              <Ionicons name="close" size={13} color={colors.brand800} />
            </Pressable>
          ))}
          <Pressable
            accessibilityRole="button"
            onPress={() => setFilters({ query: filters.query })}
            style={styles.clearAllBtn}>
            <Text style={styles.clearAllText}>{t('catalog.clearAll')}</Text>
          </Pressable>
        </ScrollView>
      ) : null}

      {services.isPending ? (
        <View style={styles.pad}>
          <SkeletonList count={3} height={240} />
        </View>
      ) : services.isError ? (
        <ErrorState message={errorMessage(services.error)} onRetry={() => void services.refetch()} />
      ) : (
        <FlatList
          data={results}
          keyExtractor={(s) => s.serviceId}
          onEndReached={() => {
            if (services.hasNextPage && !services.isFetchingNextPage) void services.fetchNextPage();
          }}
          onEndReachedThreshold={0.5}
          ListHeaderComponent={
            <Text style={styles.countText}>{t('catalog.resultCount', { p0: String(totalElements) })}</Text>
          }
          ListFooterComponent={services.isFetchingNextPage ? <SkeletonList count={1} height={200} /> : null}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={services.isRefetching} onRefresh={() => void services.refetch()} tintColor={colors.primary} />
          }
          renderItem={({ item }) => (
            <ServiceCardView service={item} onPress={() => router.push(`/service/${item.serviceId}`)} />
          )}
          ListEmptyComponent={
            <EmptyState
              title={t('exploreScreen.khong_tim_thay_dich_vu')}
              hint={t('exploreScreen.thu_tu_khoa_khac_hoac')}
            />
          }
        />
      )}

      {sheetOpen ? (
        <FilterSheet
          visible
          value={filters}
          onClose={() => setSheetOpen(false)}
          onApply={(next) => {
            setFilters(next);
            setSheetOpen(false);
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

const useStyles = makeStyles((colors) => ({
  safe: { flex: 1, backgroundColor: colors.bg },
  topHeader: {
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    gap: spacing.md,
  },
  pageTitle: {
    fontFamily: fonts.bold,
    fontSize: font.hero - 1,
    letterSpacing: -0.4,
    color: colors.text,
  },
  searchRow: { flexDirection: 'row', gap: spacing.sm },
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
  },
  searchInput: {
    flex: 1,
    minHeight: 44,
    fontFamily: fonts.regular,
    fontSize: font.body,
    color: colors.text,
  },
  filterBtn: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    backgroundColor: colors.card,
  },
  filterBtnActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  filterBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  filterBadgeText: {
    color: colors.white,
    fontFamily: fonts.bold,
    fontSize: 10,
  },
  chipBar: { flexGrow: 0, flexShrink: 0 },
  chips: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
  },
  activeChips: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
    alignItems: 'center',
  },
  activeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryLight,
  },
  activeChipText: {
    fontFamily: fonts.semibold,
    fontSize: font.small,
    color: colors.brand800,
  },
  clearAllBtn: { paddingHorizontal: spacing.xs, paddingVertical: 6 },
  clearAllText: {
    fontFamily: fonts.semibold,
    fontSize: font.small + 1,
    color: colors.primaryDark,
    textDecorationLine: 'underline',
  },
  countText: {
    fontFamily: fonts.medium,
    fontSize: font.small + 1,
    color: colors.muted,
    marginBottom: spacing.xs,
  },
  list: { padding: spacing.lg, gap: spacing.lg },
  pad: { padding: spacing.lg },
}));
