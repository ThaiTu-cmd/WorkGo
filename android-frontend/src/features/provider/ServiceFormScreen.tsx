import { Image } from 'expo-image';
import { getDocumentAsync, type DocumentPickerAsset } from 'expo-document-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as React from 'react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Pressable, Text, View } from 'react-native';

import { catalogErrorMessage, errorMessage } from '@/api/errors';
import { pageItems, type Media } from '@/api/adapters';
import { catalogApi, type AddonBody } from '@/api/catalogApi';
import { qk } from '@/api/queryKeys';
import type { AddonDto } from '@/api/types';
import { LoginRequired } from '@/auth/LoginRequired';
import { useRequireAuth } from '@/auth/useRequireAuth';
import { useCategories, useServiceDetail } from '@/features/catalog/hooks';
import { CatalogFaqEditor } from '@/features/catalog/CatalogExtras';
import { pickImage } from '@/lib/image';
import { useSingleFlight } from '@/lib/useSingleFlight';
import { Button, Chip, ErrorState, font, makeStyles, radius, Screen, SkeletonList, spacing, TextField } from '@/ui';

import { newSaveProgress, useMyProviderProfile, useSaveService, type SaveProgress } from './hooks';
import { NotProviderNotice } from './NotProviderNotice';
import {
  MAX_SERVICE_IMAGES,
  packagesSchema,
  serviceInfoSchema,
  type PackageInput,
  type ServiceInfo,
} from './serviceFormSchema';
import { translate, useT } from '@/i18n';

type PackageDraft = { id?: string; name: string; description: string; price: string; deliveryDay: string; durationMinute: string; revisionLimit: string };
type AddonDraft = { name: string; description: string; price: string };

const EMPTY_PACKAGE: PackageDraft = { name: '', description: '', price: '', deliveryDay: '', durationMinute: '', revisionLimit: '' };
const stepLabels = () => [translate('serviceFormScreen.thong_tin'), translate('serviceFormScreen.goi_gia'), translate('serviceFormScreen.anh')];

const intOrUndefined = (s: string) => (s.trim() ? Number(s.replace(/\D/g, '')) : undefined);
const toPackageInput = (d: PackageDraft): PackageInput => ({
  id: d.id,
  name: d.name,
  description: d.description,
  price: Number(d.price.replace(/\D/g, '') || 0),
  deliveryDay: intOrUndefined(d.deliveryDay),
  durationMinute: intOrUndefined(d.durationMinute),
  revisionLimit: intOrUndefined(d.revisionLimit),
});

export function ServiceFormScreen() {
  const signedIn = useRequireAuth();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = useServiceDetail(id);
  const profile = useMyProviderProfile(signedIn && !id);

  if (!signedIn) return <LoginRequired edges={['bottom']} />;

  if (!id && profile.isPending) {
    return (
      <Screen edges={['bottom']}>
        <SkeletonList count={3} height={80} />
      </Screen>
    );
  }

  if (!id && (!profile.data || profile.data.verificationStatus !== 'VERIFIED')) {
    return (
      <Screen edges={['bottom']}>
        <NotProviderNotice onRefreshed={() => void profile.refetch()} />
      </Screen>
    );
  }

  if (id && existing.isPending) {
    return (
      <Screen edges={['bottom']}>
        <SkeletonList count={3} height={80} />
      </Screen>
    );
  }
  if (id && (existing.isError || !existing.data)) {
    return (
      <Screen edges={['bottom']}>
        <ErrorState message={errorMessage(existing.error)} onRetry={() => void existing.refetch()} />
      </Screen>
    );
  }
  const d = existing.data;
  return (
    <ServiceForm
      serviceId={id ?? null}
      currentSlug={d?.slug}
      initialInfo={{
        title: d?.title ?? '',
        categoryId: d?.categoryId ?? '',
        executionType: d?.executionType ?? 'DIGITAL',
        description: d?.description ?? '',
      }}
      initialPackages={
        d?.packages.length
          ? d.packages.map((p) => ({
              id: p.id,
              name: p.name,
              description: p.description ?? '',
              price: String(p.price),
              deliveryDay: p.deliveryDays?.toString() ?? '',
              durationMinute: p.durationMinute?.toString() ?? '',
              revisionLimit: p.revisionLimit ? String(p.revisionLimit) : '',
            }))
          : [EMPTY_PACKAGE]
      }
      existingImages={d?.mediaList ?? []}
    />
  );
}

function ServiceForm({
  serviceId,
  currentSlug,
  initialInfo,
  initialPackages,
  existingImages,
}: {
  serviceId: string | null;
  currentSlug?: string;
  initialInfo: ServiceInfo;
  initialPackages: PackageDraft[];
  existingImages: Media[];
}) {
  const t = useT();
  const styles = useStyles();
  const router = useRouter();
  const categories = useCategories();
  const save = useSaveService();
  const queryClient = useQueryClient();
  const once = useSingleFlight();
  // Survives a failed save so "Đăng dịch vụ" again continues where it stopped.
  const progress = React.useRef<SaveProgress>(newSaveProgress());
  const [step, setStep] = React.useState(0);
  const [info, setInfo] = React.useState<ServiceInfo>(initialInfo);
  const [packages, setPackages] = React.useState<PackageDraft[]>(initialPackages);
  const [addons, setAddons] = React.useState<AddonDraft[]>([]);
  const [publish, setPublish] = React.useState(true);
  const [images, setImages] = React.useState<string[]>([]);
  const [video, setVideo] = React.useState<DocumentPickerAsset | null>(null);
  const [savedImages, setSavedImages] = React.useState(existingImages);
  const [deletingPackageId, setDeletingPackageId] = React.useState<string | null>(null);
  const [deletingMediaId, setDeletingMediaId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const removePackage = useMutation({
    mutationFn: (id: string) => catalogApi.deletePackage(id),
    onSuccess: (_, id) => { setPackages((list) => list.filter((p) => p.id !== id)); setDeletingPackageId(null); if (serviceId) void queryClient.invalidateQueries({ queryKey: qk.service(serviceId) }); },
    onError: (err) => setError(catalogErrorMessage(err)),
  });
  const removeMedia = useMutation({
    mutationFn: (id: string) => catalogApi.deleteMedia(id),
    onSuccess: (_, id) => { setSavedImages((list) => list.filter((m) => m.id !== id)); setDeletingMediaId(null); if (serviceId) void queryClient.invalidateQueries({ queryKey: qk.service(serviceId) }); },
    onError: (err) => setError(catalogErrorMessage(err)),
  });

  const firstIssue = (r: { success: boolean; error?: { issues: { message: string }[] } }) => r.error?.issues[0]?.message ?? null;

  const next = () => {
    setError(null);
    if (step === 0) {
      const issue = firstIssue(serviceInfoSchema.safeParse(info));
      if (issue) return setError(issue);
    }
    if (step === 1) {
      const issue = firstIssue(packagesSchema.safeParse({ packages: packages.map(toPackageInput) }));
      if (issue) return setError(issue);
      if (addons.some((addon) => !addon.name.trim() || !/^\d+$/.test(addon.price.trim()) || Number(addon.price) <= 0)) {
        return setError(t('serviceFormScreen.addon_invalid'));
      }
    }
    setStep((s) => s + 1);
  };

  const addImage = async (source: 'camera' | 'library') => {
    setError(null);
    try {
      const picked = await pickImage(source);
      if (picked) setImages((list) => [...list, picked.uri]);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const pickVideo = async () => {
    setError(null);
    try {
      const picked = await getDocumentAsync({ type: 'video/mp4', copyToCacheDirectory: true });
      if (picked.canceled) return;
      const file = picked.assets[0];
      if (!file?.size || file.size > 50 * 1024 * 1024 || !/\.mp4$/i.test(file.name)
        || (file.mimeType && file.mimeType !== 'video/mp4')) {
        setError(t('serviceFormScreen.video_limit'));
        return;
      }
      setVideo(file);
    } catch (err) { setError(errorMessage(err)); }
  };

  const submit = () => {
    setError(null);
    void once(() =>
      save
        .mutateAsync({
          input: {
            serviceId,
            currentSlug,
            info,
            packages: packages.map(toPackageInput),
            addons: addons.map((addon) => ({ name: addon.name.trim(), description: addon.description.trim(), price: Number(addon.price) })),
            publish,
            images,
            video: video ? { uri: video.uri, name: video.name } : null,
            hasCover: savedImages.some(media => media.mediaType === 'IMAGE'),
          },
          progress: progress.current,
        })
        .then(
          () => router.back(),
          (err) => setError(catalogErrorMessage(err))
        )
    );
  };

  const setPkg = (i: number, patch: Partial<PackageDraft>) =>
    setPackages((list) => list.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  return (
    <Screen edges={['bottom']}>
      <View style={styles.stepper}>
        {stepLabels().map((label, i) => (
          <View key={label} style={[styles.step, i <= step && styles.stepActive]}>
            <Text style={[styles.stepText, i <= step && styles.stepTextActive]}>
              {i + 1}. {label}
            </Text>
          </View>
        ))}
      </View>

      {step === 0 ? (
        <>
          <TextField label={t('serviceFormScreen.tieu_de')} value={info.title} onChangeText={(title) => setInfo({ ...info, title })} />
          <Text style={styles.label}>{t('serviceFormScreen.danh_muc')}</Text>
          <View style={styles.wrap}>
            {(categories.data?.all ?? []).map((c) => (
              <Chip key={c.categoryId} label={c.name} selected={info.categoryId === c.categoryId} onPress={() => setInfo({ ...info, categoryId: c.categoryId })} />
            ))}
          </View>
          <Text style={styles.label}>{t('serviceFormScreen.hinh_thuc')}</Text>
          <View style={styles.wrap}>
            <Chip label="Online" selected={info.executionType === 'DIGITAL'} onPress={() => setInfo({ ...info, executionType: 'DIGITAL' })} />
            <Chip label={t('serviceFormScreen.tai_nha')} selected={info.executionType === 'ONSITE'} onPress={() => setInfo({ ...info, executionType: 'ONSITE' })} />
          </View>
          <TextField
            label={t('serviceFormScreen.mo_ta')}
            multiline
            style={styles.multiline}
            value={info.description}
            onChangeText={(description) => setInfo({ ...info, description })}
          />
        </>
      ) : null}

      {step === 1 ? (
        <>
          {packages.map((p, i) => (
            <View key={p.id ?? `new-${i}`} style={styles.pkg}>
              <Text style={styles.label}>{t('serviceFormScreen.goi', { p0: i + 1 })}</Text>
              <TextField label={t('serviceFormScreen.ten_goi')} value={p.name} onChangeText={(name) => setPkg(i, { name })} />
              <TextField label={t('serviceFormScreen.package_description')} value={p.description} onChangeText={(description) => setPkg(i, { description })} />
              <TextField label={t('serviceFormScreen.gia')} keyboardType="number-pad" value={p.price} onChangeText={(price) => setPkg(i, { price })} />
              <View style={styles.row}>
                <View style={styles.flex}>
                  <TextField label={t('serviceFormScreen.so_ngay_giao')} keyboardType="number-pad" value={p.deliveryDay} onChangeText={(deliveryDay) => setPkg(i, { deliveryDay })} />
                </View>
                <View style={styles.flex}>
                  <TextField label={t('serviceFormScreen.thoi_luong_phut')} keyboardType="number-pad" value={p.durationMinute} onChangeText={(durationMinute) => setPkg(i, { durationMinute })} />
                </View>
              </View>
              <TextField label={t('serviceFormScreen.so_lan_chinh_sua')} keyboardType="number-pad" value={p.revisionLimit} onChangeText={(revisionLimit) => setPkg(i, { revisionLimit })} />
              {packages.length > 1 ? p.id ? <>
                <Button title={t('serviceFormScreen.delete_package', { p0: p.name })} variant="secondary" onPress={() => setDeletingPackageId(p.id!)} />
                {deletingPackageId === p.id ? <Button title={t('serviceFormScreen.confirm_delete_package', { p0: p.name })} loading={removePackage.isPending} onPress={() => void removePackage.mutateAsync(p.id!).catch(() => undefined)} /> : null}
              </> : <Button title={t('serviceFormScreen.bo_goi_nay')} variant="secondary" onPress={() => setPackages((list) => list.filter((_, j) => j !== i))} /> : null}
            </View>
          ))}
          {packages.length < 3 ? <Button title={t('serviceFormScreen.them_goi')} variant="secondary" onPress={() => setPackages((l) => [...l, EMPTY_PACKAGE])} /> : null}
          {serviceId ? <><ServiceAddonEditor serviceId={serviceId} /><CatalogFaqEditor key={serviceId} id={serviceId} /></> : <>
            <Text style={styles.label}>{t('serviceFormScreen.addons')}</Text>
            {addons.map((addon, i) => <View key={i} style={styles.pkg}>
              <TextField label={t('serviceFormScreen.addon_name')} value={addon.name} onChangeText={(name) => setAddons((items) => items.map((item, j) => j === i ? { ...item, name } : item))} />
              <TextField label={t('serviceFormScreen.addon_price')} keyboardType="number-pad" value={addon.price} onChangeText={(price) => setAddons((items) => items.map((item, j) => j === i ? { ...item, price } : item))} />
              <TextField label={t('serviceFormScreen.addon_description')} value={addon.description} onChangeText={(description) => setAddons((items) => items.map((item, j) => j === i ? { ...item, description } : item))} />
              <Button title={t('serviceFormScreen.remove_addon')} variant="secondary" onPress={() => setAddons((items) => items.filter((_, j) => j !== i))} />
            </View>)}
            <Button title={t('serviceFormScreen.add_addon')} variant="secondary" onPress={() => setAddons((items) => [...items, { name: '', description: '', price: '' }])} />
          </>}
        </>
      ) : null}

      {step === 2 ? (
        <>
          <Text style={styles.muted}>{t('serviceFormScreen.toi_da_anh_moi_anh', { p0: MAX_SERVICE_IMAGES })}</Text>
          <View style={styles.wrap}>
            {savedImages.map((media) => <View key={media.id} style={styles.imageCell}>
              {media.mediaType === 'VIDEO' ? <Text>{t('serviceFormScreen.video')}</Text> : <Image source={{ uri: media.url }} style={styles.thumb} contentFit="cover" />}
              <Button title={t(media.mediaType === 'VIDEO' ? 'serviceFormScreen.delete_video' : 'serviceFormScreen.delete_image')} variant="secondary" onPress={() => setDeletingMediaId(media.id)} />
              {deletingMediaId === media.id ? <Button title={t('serviceFormScreen.confirm_delete_image')} loading={removeMedia.isPending} onPress={() => void removeMedia.mutateAsync(media.id).catch(() => undefined)} /> : null}
            </View>)}
            {images.map((uri, i) => <Pressable key={`${i}-${uri.length}`} accessibilityLabel={t('serviceFormScreen.bo_anh_nay')} onPress={() => setImages((list) => list.filter((_, j) => j !== i))}>
              <Image source={{ uri }} style={styles.thumb} contentFit="cover" />
            </Pressable>)}
          </View>
          {savedImages.filter(media => media.mediaType === 'IMAGE').length + images.length < MAX_SERVICE_IMAGES ? (
            <View style={styles.row}>
              <Button title={t('serviceFormScreen.chup_anh')} variant="secondary" style={styles.flex} onPress={() => void addImage('camera')} />
              <Button title={t('serviceFormScreen.chon_anh')} variant="secondary" style={styles.flex} onPress={() => void addImage('library')} />
            </View>
          ) : null}
          <Button title={video?.name ?? t('serviceFormScreen.pick_video')} variant="secondary" onPress={() => void pickVideo()} />
          {video ? <Button title={t('serviceFormScreen.remove_video')} variant="secondary" onPress={() => setVideo(null)} /> : null}
        </>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!serviceId && step === 2 ? <View style={styles.wrap}>
        <Chip label={t('serviceFormScreen.publish_now')} selected={publish} onPress={() => setPublish(true)} />
        <Chip label={t('serviceFormScreen.save_draft')} selected={!publish} onPress={() => setPublish(false)} />
      </View> : null}
      <View style={styles.row}>
        {step > 0 ? <Button title={t('serviceFormScreen.quay_lai')} variant="secondary" style={styles.flex} onPress={() => setStep((s) => s - 1)} /> : null}
        {step < stepLabels().length - 1 ? (
          <Button title={t('serviceFormScreen.tiep')} style={styles.flex} onPress={next} />
        ) : (
          <Button title={serviceId ? t('serviceFormScreen.luu_thay_doi') : t(publish ? 'serviceFormScreen.dang_dich_vu' : 'serviceFormScreen.save_draft')} style={styles.flex} loading={save.isPending} onPress={submit} />
        )}
      </View>
    </Screen>
  );
}

function ServiceAddonEditor({ serviceId }: { serviceId: string }) {
  const t = useT();
  const styles = useStyles();
  const client = useQueryClient();
  const key = ['serviceAddons', serviceId];
  const addons = useInfiniteQuery({
    queryKey: key,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => catalogApi.getAddons(serviceId, pageParam, 20),
    getNextPageParam: (last, pages) => {
      const total = last.result?.totalPages;
      return total !== undefined
        ? (pages.length < total ? pages.length : undefined)
        : (pageItems<AddonDto>(last).length === 20 ? pages.length : undefined);
    },
  });
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [name, setName] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [price, setPrice] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const invalidate = () => {
    void client.invalidateQueries({ queryKey: key });
    void client.invalidateQueries({ queryKey: qk.service(serviceId) });
    void client.invalidateQueries({ queryKey: qk.services() });
  };
  const reset = () => { setEditingId(null); setName(''); setDescription(''); setPrice(''); setError(null); };
  const save = useMutation({
    mutationFn: (body: AddonBody) => editingId ? catalogApi.updateAddon(editingId, body) : catalogApi.createAddon(serviceId, body),
    onSuccess: () => { reset(); invalidate(); },
    onError: (err) => setError(catalogErrorMessage(err)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => catalogApi.deleteAddon(id),
    onSuccess: () => { setDeletingId(null); reset(); invalidate(); },
    onError: (err) => setError(catalogErrorMessage(err)),
  });
  const amount = Number(price.trim());
  const valid = name.trim().length > 0 && /^\d+$/.test(price.trim()) && Number.isSafeInteger(amount) && amount > 0;
  return <View style={styles.pkg}>
    <Text style={styles.label}>{t('serviceFormScreen.addons')}</Text>
    {addons.isError ? <ErrorState message={catalogErrorMessage(addons.error)} onRetry={() => void addons.refetch()} /> : null}
    {(addons.data?.pages.flatMap((page) => pageItems<AddonDto>(page)) ?? []).map((addon) => <View key={addon.addOnId ?? addon.name} style={styles.pkg}>
      <Text>{addon.name} · {addon.price} VND</Text>
      {addon.addOnId ? <View style={styles.row}>
        <Button title={t('serviceFormScreen.edit_addon', { p0: addon.name })} variant="secondary" onPress={() => { setEditingId(addon.addOnId); setName(addon.name); setDescription(addon.description ?? ''); setPrice(String(addon.price)); setError(null); }} />
        <Button title={t('serviceFormScreen.delete_addon', { p0: addon.name })} variant="secondary" onPress={() => setDeletingId(addon.addOnId)} />
      </View> : null}
      {deletingId === addon.addOnId && addon.addOnId ? <Button title={t('serviceFormScreen.confirm_delete_addon', { p0: addon.name })} loading={remove.isPending} onPress={() => void remove.mutateAsync(addon.addOnId!).catch(() => undefined)} /> : null}
    </View>)}
    {addons.hasNextPage ? <Button title={t('serviceFormScreen.load_more_addons')} variant="secondary" loading={addons.isFetchingNextPage} onPress={() => void addons.fetchNextPage()} /> : null}
    <TextField label={t('serviceFormScreen.addon_name')} value={name} onChangeText={setName} />
    <TextField label={t('serviceFormScreen.addon_price')} keyboardType="number-pad" value={price} onChangeText={setPrice} />
    <TextField label={t('serviceFormScreen.addon_description')} value={description} onChangeText={setDescription} />
    <Button title={t(editingId ? 'serviceFormScreen.save_addon' : 'serviceFormScreen.add_addon')} disabled={!valid} loading={save.isPending} onPress={() => void save.mutateAsync({ name: name.trim(), description: description.trim(), price: amount, currency: 'VND' }).catch(() => undefined)} />
    {error ? <Text style={styles.error}>{error}</Text> : null}
  </View>;
}

const useStyles = makeStyles((colors) => ({
  stepper: { flexDirection: 'row', gap: spacing.xs },
  step: { flex: 1, paddingVertical: spacing.sm, borderRadius: radius.sm, backgroundColor: colors.border, alignItems: 'center' },
  stepActive: { backgroundColor: colors.primary },
  stepText: { fontSize: font.small, color: colors.muted, fontWeight: '600' },
  stepTextActive: { color: colors.white },
  label: { fontSize: font.small, fontWeight: '600', color: colors.text },
  muted: { fontSize: font.body, color: colors.muted },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  multiline: { minHeight: 120, textAlignVertical: 'top', paddingTop: spacing.sm },
  pkg: { gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.card },
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  thumb: { width: 96, height: 96, borderRadius: radius.md, backgroundColor: colors.border },
  imageCell: { gap: spacing.xs },
  error: { fontSize: font.body, color: colors.danger },
}));
