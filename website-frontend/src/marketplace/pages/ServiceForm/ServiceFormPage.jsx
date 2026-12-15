import { useTranslations as useUiCopy } from 'next-intl';
import { useTranslations } from "next-intl";
import CatalogFaqEditor from './CatalogFaqEditor';
import React, { useState, useEffect } from 'react';
import { catalogApi, catalogErrorMessage, isNotProvider, isStoredCatalogMedia } from '../../api/catalogApi';
import { NOT_PROVIDER_MESSAGE } from '../../api/axiosClient';
import { pageItems, toPackages } from '../../api/adapters';
import { invalidateServiceListCache } from '../../hooks/useServiceList';
import { flattenCategoryTree } from '../../utils/categoryTree';
import { addonsToForm, applyMediaOp, attachGalleryIds, defaultPackages, mediasToForm, planAddonChanges, planMediaChanges, toAddonBody, toPackageBody, toServiceBody } from './serviceFormSync';
const TIER_KEYS = {
  BASIC: 'basic',
  STANDARD: 'standard',
  PREMIUM: 'premium'
};
import FormStepper from './components/FormStepper/FormStepper';
import Step1Info from './components/Step1Info/Step1Info';
import Step2Pricing from './components/Step2Pricing/Step2Pricing';
import Step3Media from './components/Step3Media/Step3Media';
import { ArrowLeft, Check, FilePlus2, PencilLine, Save } from 'lucide-react';
import ThemeToggle from '@/components/common/ThemeToggle';
import styles from './ServiceFormPage.module.css';
import { validateTitle, validateDescription, validatePackagePrices, validateAddons, isHttpUrl } from './formValidation';
import { ServiceSetupContent } from './ServiceSetupPage';
import PostingRequirements from '@/components/common/PostingRequirements';
import { usePostingEligibility } from '../../hooks/usePostingEligibility';
import { useAuthToken } from '../../hooks/useAuthToken';
import { decodeToken } from '../../utils/jwt';
import { mayCreatePost, mayPublishService } from '../../utils/postingEligibility';

export default function ServiceFormPage(props) {
  const token = useAuthToken();
  return <ServiceFormContent key={`${decodeToken(token)?.userId ?? 'guest'}:${props.serviceId ?? 'new'}`} {...props} />;
}

function ServiceFormContent({
  mode = 'create',
  serviceId = null,
  onCancel,
  onSaveSuccess,
  onShowToast
}) {
  const uiCopy = useUiCopy('ui');

  const tr = useTranslations("misc");
  const validationTr=useTranslations("serviceValidation");
  const walletTr = useTranslations("orderWallet");
  const postingTr = useTranslations('posting');
  const posting = usePostingEligibility(true);
  const [saveError, setSaveError] = useState('');
  const isEdit = mode === 'edit' && serviceId;
  const canWork = isEdit
    ? posting.status === 'ready' && posting.data?.personal?.profileComplete === true && Boolean(posting.data?.provider)
    : posting.canCreate;
  const defaultFormData = {
    title: '',
    categoryId: '',
    categorySlug: '',
    categoryName: '',
    executionType: 'DIGITAL',
    description: '',
    tags: [],
    packages: defaultPackages(tr),
    // Add-ons: { id (server addOnId, absent until saved), name, desc, price }.
    addons: [],
    coverImage: '',
    coverStored: false,
    // Extra images: { id (server serviceMediaId, absent until saved), url }.
    gallery: [],
    videoUrl: '',
    videoStored: false
  };
  const [formData, setFormData] = useState(defaultFormData);
  const [currentStep, setCurrentStep] = useState(1);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  // PackageResponse ids by tier, so an edit updates the existing packages.
  const [packageIds, setPackageIds] = useState({});
  // catalog ServiceStatus of the service being edited (kept on save).
  // What the server had when editing started, so a save can create/update/delete
  // only the add-ons and media that changed.
  const [originalAddonIds, setOriginalAddonIds] = useState([]);
  const [originalMedia, setOriginalMedia] = useState(null);
  const [pendingMediaDelete, setPendingMediaDelete] = useState(null);
  // Create mode: id of the service a save already created. If a later step of
  // that save failed, the next save continues on this service instead of
  // creating a second one.
  const [createdServiceId, setCreatedServiceId] = useState(null);
  useEffect(() => {
    if (!isEdit) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const [serviceRes, packagesRes, mediasRes, addonsRes, rootsRes] = await Promise.all([catalogApi.getService(serviceId), catalogApi.getPackages(serviceId).catch(() => null), catalogApi.getMedias(serviceId, 0, 50).catch(() => null), catalogApi.getAddons(serviceId, 0, 50).catch(() => null), catalogApi.getRootCategories().catch(() => null)]);
        const existing = serviceRes?.result;
        if (cancelled || !existing) return;
        const categories = flattenCategoryTree(pageItems(rootsRes));
        let matchedCategory = categories.find(c => c.categoryId === existing.categoryId) || null;
        if (!matchedCategory && existing.categoryId) {
          const catRes = await catalogApi.getCategoryById(existing.categoryId).catch(() => null);
          if (cancelled) return;
          matchedCategory = catRes?.result || null;
        }
        const pkgs = toPackages(pageItems(packagesRes));
        const byTier = Object.fromEntries(pkgs.map(p => [TIER_KEYS[p.tier], p]));
        const media = mediasToForm(pageItems(mediasRes));
        const addons = addonsToForm(pageItems(addonsRes));
        const fromPkg = key => {
          const p = byTier[key];
          if (!p) return defaultFormData.packages[key];
          return {
            title: p.name,
            desc: p.description,
            days: p.deliveryDays || defaultFormData.packages[key].days,
            minutes: p.durationMinute || defaultFormData.packages[key].minutes,
            rev: p.revisionLimit ? uiCopy('c470b0ed095', { p0: (p.revisionLimit) }) : tr("m1045"),
            price: p.price
          };
        };
        setPackageIds(Object.fromEntries(Object.entries(byTier).map(([k, p]) => [k, p.id])));
        setOriginalAddonIds(addons.map(a => a.id));
        setOriginalMedia(media);
        setFormData({
          ...defaultFormData,
          title: existing.title || '',
          categoryId: existing.categoryId || '',
          categorySlug: matchedCategory?.slug || '',
          categoryName: matchedCategory?.displayName || matchedCategory?.name || '',
          executionType: existing.executionType || 'DIGITAL',
          description: existing.description || '',
          packages: {
            basic: fromPkg('basic'),
            standard: fromPkg('standard'),
            premium: fromPkg('premium')
          },
          addons,
          coverImage: media.cover?.url || '',
          coverStored: Boolean(media.cover?.stored),
          gallery: media.gallery,
          videoUrl: media.video?.url || '',
          videoStored: Boolean(media.video?.stored)
        });
      } catch (err) {
        if (!cancelled && onShowToast) onShowToast(tr("m1117", {
          p0: err?.message || tr("m1558")
        }));
      }
    })();
    return () => {
      cancelled = true;
    };
    // defaultFormData is rebuilt every render; only the target service matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, serviceId, uiCopy]);
  const handleFieldChange = (field, value) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
    if (errors[field]) {
      setErrors(prev => ({
        ...prev,
        [field]: null
      }));
    }
  };

  // F1: boundary checks via pure helpers (sanitize-then-measure, per-field VI messages).
  const validateStep = step => {
    const errs = {};
    if (step === 1) {
      const titleErr = validateTitle(formData.title,validationTr);
      if (titleErr) errs.title = titleErr;
      const descErr = validateDescription(formData.description,validationTr);
      if (descErr) errs.description = descErr;
      if (!formData.categoryId) errs.categoryId = tr("m1118");
    }
    if (step === 2) {
      const priceErr = validatePackagePrices(formData.packages,validationTr);
      if (priceErr) errs.price = priceErr;
      const addonErr = validateAddons(formData.addons,validationTr);
      if (addonErr) errs.addons = addonErr;
    }
    if (step === 3) {
      if (!formData.coverFile && !formData.coverImage?.trim()) {
        errs.coverImage = tr("m1119");
      } else if (!formData.coverFile && !isHttpUrl(formData.coverImage) && !isStoredCatalogMedia(formData.coverImage)) {
        errs.coverImage = tr("m1120");
      }
      if (!formData.videoFile && formData.videoUrl?.trim() && !isHttpUrl(formData.videoUrl) && !isStoredCatalogMedia(formData.videoUrl)) {
        errs.videoUrl = tr("m1121");
      }
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };
  const handleNext = () => {
    if (validateStep(currentStep)) {
      setCurrentStep(prev => Math.min(prev + 1, 3));
      window.scrollTo({
        top: 0,
        behavior: 'smooth'
      });
    } else {
      if (onShowToast) onShowToast(tr("m1122"));
    }
  };
  const handlePrev = () => {
    setCurrentStep(prev => Math.max(prev - 1, 1));
    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });
  };

  // targetStatus: 'DRAFT' | 'PUBLISHED' when creating; on edit the current status
  // is kept. New services are always created as DRAFT, so publishing is a
  // follow-up status update. Only PUBLISHED services can be ordered.
  const handleSave = async (targetStatus = 'PUBLISHED') => {
    if (saving) return;
    if (!canWork) return;
    if (!validateStep(1) || !validateStep(currentStep)) {
      if (onShowToast) onShowToast(tr("m1123"));
      return;
    }

    // F1: save sanitized values only (slug from the sanitized title).
    const serviceBody = toServiceBody(formData);
    setSaving(true);
    setSaveError('');

    // What the server holds as this save advances. On failure it is written
    // back to state, so the next save updates what was already created instead
    // of creating the service, packages, add-ons or media a second time.
    let id = isEdit ? serviceId : createdServiceId;
    const pkgIds = {
      ...packageIds
    };
    let addons = formData.addons;
    let addonIdsOnServer = id ? originalAddonIds : [];
    let media = id ? originalMedia : null;
    let mediaForm = formData;
    let mediaToDelete = pendingMediaDelete;
    let publishing = false;
    try {
      const eligibility = await posting.reload();
      if (isEdit ? !(eligibility?.personal?.profileComplete && eligibility?.provider) : !mayCreatePost(eligibility, true)) {
        setSaveError(postingTr(eligibility?.personal?.profileComplete ? 'restricted' : 'incomplete'));
        return;
      }
      if (!isEdit && targetStatus === 'PUBLISHED' && !mayPublishService(eligibility)) {
        setSaveError(postingTr('restricted'));
        return;
      }
      if (id) {
        await catalogApi.updateService(id, serviceBody);
      } else {
        const res = await catalogApi.createService(serviceBody);
        id = res?.result?.serviceId;
        if (!id) throw new Error(tr("m1124"));
        setCreatedServiceId(id);
      }
      for (const key of ['basic', 'standard', 'premium']) {
        const body = toPackageBody(formData.packages[key], formData.executionType, key);
        if (pkgIds[key]) {
          await catalogApi.updatePackage(pkgIds[key], body);
        } else {
          const res = await catalogApi.createPackage(id, body);
          pkgIds[key] = res?.result?.packageId;
        }
      }
      const removedAddonIds = planAddonChanges(addonIdsOnServer, addons).remove;
      for (const [i, row] of addons.entries()) {
        if (row.id) {
          await catalogApi.updateAddon(row.id, toAddonBody(row));
        } else {
          const res = await catalogApi.createAddon(id, toAddonBody(row));
          const newId = res?.result?.addOnId;
          if (newId) {
            addons = addons.map((a, j) => j === i ? {
              ...a,
              id: newId
            } : a);
            addonIdsOnServer = [...addonIdsOnServer, newId];
          }
        }
      }
      for (const addonId of removedAddonIds) {
        await catalogApi.deleteAddon(addonId);
        addonIdsOnServer = addonIdsOnServer.filter(x => x !== addonId);
      }
      if (mediaToDelete) {
        await catalogApi.deleteMedia(mediaToDelete);
        mediaToDelete = null;
      }
      for (const step of planMediaChanges(media, mediaForm)) {
        if (step.op === 'upload' || step.op === 'create') {
          const res = step.op === 'upload'
            ? await catalogApi.uploadMedia(id, step.file, step.body.cover)
            : await catalogApi.createMedia(id, step.body);
          const saved = res?.result;
          if (!saved?.serviceMediaId || !saved.url) throw new Error(tr("m1124"));
          const isUploaded = step.op === 'upload' || Boolean(saved.sha256 || saved.sizeBytes);
          media = applyMediaOp(media, { op: 'create', stored: isUploaded, body: { ...step.body, url: saved.url } }, saved.serviceMediaId);
          if (step.body.cover) mediaForm = { ...mediaForm, coverImage: saved.url, coverStored: isUploaded, coverFile: null };
          else if (step.body.mediaType === 'VIDEO') mediaForm = { ...mediaForm, videoUrl: saved.url, videoStored: isUploaded, videoFile: null };
          else if (step.file) mediaForm = { ...mediaForm, gallery: mediaForm.gallery.map(item => item.file === step.file ? { id: saved.serviceMediaId, url: saved.url, ...(isUploaded ? { stored: true } : {}) } : item) };
          mediaToDelete = step.replaceId;
          if (mediaToDelete) {
            await catalogApi.deleteMedia(mediaToDelete);
            mediaToDelete = null;
          }
        } else {
          if (step.op === 'update') await catalogApi.updateMedia(step.id, step.body);
          else await catalogApi.deleteMedia(step.id);
          media = applyMediaOp(media, step);
        }
      }
      if (!isEdit && targetStatus === 'PUBLISHED') {
        publishing = true;
        await catalogApi.setServiceStatus(id, 'PUBLISHED');
      }
      invalidateServiceListCache();
      if (onSaveSuccess) onSaveSuccess({
        serviceId: id,
        title: serviceBody.title
      }, isEdit);
    } catch (err) {
      if ([2901, 2902, 2903, 1058].includes(Number(err?.code))) posting.reload().catch(() => {});
      if (id) {
        setPackageIds(pkgIds);
        setOriginalAddonIds(addonIdsOnServer);
        setOriginalMedia(media);
        setPendingMediaDelete(mediaToDelete);
        // Only add the new server ids: keep whatever was typed while saving.
        setFormData(prev => ({
          ...prev,
          addons: prev.addons.map((a, i) => a.id || !addons[i]?.id ? a : {
            ...a,
            id: addons[i].id
          }),
          coverImage: mediaForm.coverImage,
          coverStored: Boolean(mediaForm.coverStored),
          coverFile: mediaForm.coverFile,
          videoUrl: mediaForm.videoUrl,
          videoStored: Boolean(mediaForm.videoStored),
          videoFile: mediaForm.videoFile,
          gallery: attachGalleryIds(mediaForm.gallery, media)
        }));
      }
      if (onShowToast) {
        if (isNotProvider(err)) onShowToast(NOT_PROVIDER_MESSAGE());else {
          const reason = Number(err?.code) === 1058 ? walletTr("publishRestricted") : catalogErrorMessage(err);
          if (publishing && id) {
            const message = postingTr('draftPublishFailed', { reason });
            setSaveError(message);
            onShowToast(message);
          } else {
            onShowToast(tr("m1459", { p0: reason }));
            if (!isEdit && id) onShowToast(tr("m1570"));
          }
        }
      }
    } finally {
      setSaving(false);
    }
  };
  if (!isEdit && !posting.canCreate) return <ServiceSetupContent posting={posting} onBack={onCancel} message={saveError} />;

  return <div className={styles.pageContainer}>
      {/* Top Header Bar */}
      <div className={styles.topBar}>
        <div className={styles.topBarContainer}>
          <div className={styles.topBarLeft}>
            <button type="button" className={styles.backBtn} onClick={onCancel} title={tr("m465")}>
              <ArrowLeft size={16} />{tr("m465")}</button>
            <h1 className={styles.topBarTitle}>
              {isEdit ? <PencilLine size={20} className={styles.titleIcon} aria-hidden="true" /> : <FilePlus2 size={20} className={styles.titleIcon} aria-hidden="true" />}
              {isEdit ? tr("m1126") : tr("m1127")}
            </h1>
          </div>
          <div className={styles.topBarActions}>
            <div className={styles.modeBadge}>
              {isEdit ? tr("m1128", {
              p0: serviceId
            }) : tr("m1129")}
            </div>
            <ThemeToggle />
          </div>
        </div>
      </div>

      {/* Stepper Indicator */}
      <FormStepper currentStep={currentStep} onSelectStep={s => {
      if (!canWork) return;
      if (s < currentStep || validateStep(currentStep)) {
        setCurrentStep(s);
      }
    }} />

      {/* Main Step Panels */}
      <main className={styles.contentContainer}>
        {isEdit && <CatalogFaqEditor key={serviceId} serviceId={serviceId} />}
        <PostingRequirements key={posting.data?.personal?.userId ?? 'loading'} posting={posting} asProvider />
        {saveError && <p role="alert">{saveError}</p>}
        {canWork && currentStep === 1 && <Step1Info formData={formData} onChange={handleFieldChange} errors={errors} />}

        {canWork && currentStep === 2 && <Step2Pricing formData={formData} onChange={handleFieldChange} errors={errors} />}

        {canWork && currentStep === 3 && <Step3Media formData={formData} onChange={handleFieldChange} errors={errors} />}
      </main>

      {/* Sticky Bottom Action Bar */}
      <footer className={styles.stickyBottomBar}>
        <div className={styles.actionBarContainer}>
          <div>
            <button type="button" className={styles.btnPrev} onClick={handlePrev} disabled={currentStep === 1}>{tr("m1136")}</button>
          </div>

          <div className={styles.actionRight}>
            {!isEdit && <button type="button" className={styles.btnSaveDraft} onClick={() => handleSave('DRAFT')} disabled={saving || !canWork}>
                <Save size={16} />{tr("m1137")}</button>}

            {currentStep < 3 ? <button type="button" className={styles.btnNext} onClick={handleNext} disabled={!canWork}>{tr("m1138")}</button> : <button type="button" className={styles.btnPublish} onClick={() => handleSave('PUBLISHED')} disabled={saving || !canWork || (!isEdit && !posting.canPublish)}>
                <Check size={18} strokeWidth={2.5} />
                {saving ? tr("m1130") : isEdit ? tr("m1131") : tr("m1132")}
              </button>}
          </div>
        </div>
      </footer>
    </div>;
}
